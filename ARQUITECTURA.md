# Omni-Logistics Connect – Arquitectura del Prototipo

Documento para compartir con el equipo: visión general, diagramas y cómo se refleja todo en el código del prototipo.

---

## 1. Contexto del Reto

Una multinacional de logística compró 3 empresas con sistemas heredados distintos:

- **Empresa A**: SOAP (lenta, tarda ~2s en responder).
- **Empresa B**: REST.
- **Empresa C**: archivos CSV vía FTP.
- Además, el reto exige poder agregar fácilmente una **Empresa D (nuevo sistema)** sin cambiar el código del cliente.

Objetivos de arquitectura:

- **Broker**: desacoplar el *Portal de Clientes* de los múltiples sistemas legacy y manejar la asincronía.
- **Mediator**: evitar “código espagueti” en el módulo de **Despacho Inteligente**, haciendo que las entidades no se conozcan entre sí.

En este prototipo todo está concentrado en un solo archivo de código:

- `src/omni-logistics-architecture.ts`

---

## 2. Arquitectura de Componentes – Broker

### 2.1 Roles del patrón Broker

- **Client**: `Portal Clientes` (o API Gateway) que recibe las peticiones de los usuarios.
- **Broker**: `BrokerAPI` + `MessageBus` (middleware que enruta y maneja la asincronía).
- **Bridge / Servers lógicos**: Adapters hacia cada sistema:
  - `EmpresaAAdapter` (SOAP).
  - `EmpresaBAdapter` (REST).
  - `EmpresaCAdapter` (CSV/FTP).
  - `EmpresaDAdapter` (Nuevo sistema).
- **Servers reales**: sistemas legacy internos (simulados en el código).

### 2.2 Diagrama de componentes (Broker)

```mermaid
flowchart LR
    subgraph ClientSide[Portal Clientes]
        UI[Web / API Gateway]
    end

    subgraph Middleware[Broker / Middleware]
        BrokerAPI[Broker API]
        MessageBus[(Message Bus)]
    end

    subgraph Adapters[Shipping Adapters]
        AAdapter[EmpresaAAdapter (SOAP Bridge)]
        BAdapter[EmpresaBAdapter (REST Bridge)]
        CAdapter[EmpresaCAdapter (CSV/FTP Bridge)]
        DAdapter[EmpresaDAdapter (Nuevo Sistema)]
    end

    subgraph Legacy[Legacy Systems]
        SOAP[Empresa A - SOAP]
        REST[Empresa B - REST]
        CSVFTP[Empresa C - CSV/FTP]
        NEW[Empresa D - Nuevo Sistema]
    end

    UI --> BrokerAPI
    BrokerAPI --> MessageBus

    MessageBus --> AAdapter
    MessageBus --> BAdapter
    MessageBus --> CAdapter
    MessageBus --> DAdapter

    AAdapter --> SOAP
    BAdapter --> REST
    CAdapter --> CSVFTP
    DAdapter --> NEW

    AAdapter --> MessageBus
    BAdapter --> MessageBus
    CAdapter --> MessageBus
    DAdapter --> MessageBus
```

### 2.3 Flujo de una consulta de tracking

1. El cliente llama al portal: `GET /tracking/{id}` (simulado por la llamada a `BrokerAPI.requestTracking()`).
2. El `BrokerAPI` **no** llama directamente a SOAP/REST/FTP. En su lugar:
   - Genera un `correlationId`.
   - Publica un mensaje `ShippingRequest` en el `MessageBus` (`topic: "shipping.requests"`).
   - Devuelve de inmediato al cliente un estado `PENDING` + `correlationId` (no se bloquea).
3. Los `Shipping Adapters` están suscritos al topic `shipping.requests` mediante `ShippingBrokerServer`:
   - Cada adapter revisa si el `provider` del mensaje le corresponde.
   - Si le corresponde, llama a su sistema (simulado) y publica un `ShippingResponse` en `shipping.responses`.
4. El `BrokerAPI` está suscrito a `shipping.responses`:
   - Guarda las respuestas en un mapa `pendingResponses` usando el `correlationId`.
5. El cliente puede luego consultar el resultado por `correlationId` (simulado con `BrokerAPI.getTrackingResult()`).

### 2.4 Beneficios del Broker

- **Desacoplamiento**: el portal no sabe si el backend es SOAP, REST, CSV/FTP o algo nuevo.
- **Escalabilidad y extensibilidad**:
  - Agregar un nuevo sistema = **crear un nuevo Adapter** y registrarlo en el `ShippingBrokerServer`.
  - No se toca el código del cliente ni del `BrokerAPI`.
- **Manejo de asincronía**:
  - Empresa A tarda 2s → el portal responde enseguida y el resultado se consulta más tarde por `correlationId`.

---

## 3. Arquitectura Interna – Mediator (Despacho Inteligente)

### 3.1 Objetivo del Mediator

Regla del reto: **Ninguna clase de entidad puede conocer a otra. Todas deben comunicarse a través de una interfaz `IMediator`.**

Entidades del módulo de despacho:

- `TruckService` (Camión / flota).
- `Warehouse` (Almacén / inventario).
- `InsuranceService` (Seguros).
- `DispatchCoordinator` (Coordinador de Despacho que implementa `IMediator`).
- `Order` (Pedido / envío).

### 3.2 Diagrama de clases (Mediator)

```mermaid
classDiagram
    class IMediator {
      +notify(sender, event, payload)
      +requestDispatch(orderId)
    }

    class DispatchCoordinator {
      -TruckService truckService
      -Warehouse warehouse
      -InsuranceService insuranceService
      +notify(sender, event, payload)
      +requestDispatch(orderId)
    }

    IMediator <|.. DispatchCoordinator

    class Colleague {
      -mediator: IMediator
      +setMediator(mediator: IMediator)
    }

    class TruckService {
      +assignTruck(order)
    }

    class Warehouse {
      +reserveInventory(order)
    }

    class InsuranceService {
      +validatePolicy(order)
    }

    Colleague <|-- TruckService
    Colleague <|-- Warehouse
    Colleague <|-- InsuranceService

    TruckService --> IMediator
    Warehouse --> IMediator
    InsuranceService --> IMediator
    DispatchCoordinator --> TruckService
    DispatchCoordinator --> Warehouse
    DispatchCoordinator --> InsuranceService
```

### 3.3 Flujo de despacho

Ejemplo de flujo implementado en el prototipo (ver `DispatchCoordinator.requestDispatch()`):

1. El cliente (controlador o servicio) llama a `IMediator.requestDispatch("ORDER-123")`.
2. El `DispatchCoordinator` crea una `Order` y **pide al almacén** reservar inventario:
   - `warehouse.reserveInventory(order)`
   - El almacén **no habla** con Seguros ni con Camiones.
3. `Warehouse` notifica al mediator:
   - `mediator.notify(this, "INVENTORY_RESERVED", { order })`
4. El `DispatchCoordinator`, al recibir `"INVENTORY_RESERVED"`, decide el siguiente paso:
   - Llama a `insurance.validatePolicy(order)`.
5. `InsuranceService` valida la póliza y notifica al mediator:
   - Para éxito: `mediator.notify(this, "INSURANCE_VALID", { order })`
   - Si no se requiere seguro: `"INSURANCE_NOT_REQUIRED"`.
6. El `DispatchCoordinator`, al recibir `"INSURANCE_VALID"` o `"INSURANCE_NOT_REQUIRED"`, **asigna camión**:
   - `truckService.assignTruck(order)`.
7. `TruckService` notifica al mediator que el camión fue asignado:
   - `mediator.notify(this, "TRUCK_ASSIGNED", { order })`.
8. El `DispatchCoordinator` registra que el despacho está completado.

### 3.4 Beneficios del Mediator

- **Mantenibilidad**:
  - Las reglas de negocio del flujo de despacho se centralizan en `DispatchCoordinator`.
  - Cambiar el flujo (por ejemplo, agregar validación aduanera) afecta principalmente al Mediator y a la nueva entidad, no a todas.
- **Bajo acoplamiento**:
  - `TruckService`, `Warehouse` y `InsuranceService` **no se conocen entre sí**.
  - Cada entidad solo sabe que existe un `IMediator` al que debe notificar.
- **Testabilidad**:
  - Puedes probar cada entidad por separado (mockeando el mediator).
  - Puedes probar el flujo completo simulando eventos sobre el `DispatchCoordinator`.

---

## 4. Mapeo directo a clases y código

Todo está implementado en `src/omni-logistics-architecture.ts`.

### 4.1 Broker

- **Modelos**:
  - `ShippingRequest`, `ShippingResponse`.
- **Core Broker / Bus**:
  - `MessageBus` → simula un broker de mensajes (RabbitMQ/Kafka/Redis).
- **Broker API (cliente habla con esto)**:
  - `BrokerAPI` → interfaz que usa el portal:
    - `requestTracking(provider, trackingId)`.
    - `getTrackingResult(correlationId)`.
- **Server del Broker**:
  - `ShippingBrokerServer`:
    - Se suscribe a `shipping.requests`.
    - Llama a todos los `IShippingAdapter` registrados.
- **Adapters / Bridges**:
  - `EmpresaAAdapter` → SOAP (lento, 2s).
  - `EmpresaBAdapter` → REST.
  - `EmpresaCAdapter` → CSV/FTP.
  - `EmpresaDAdapter` → Nuevo sistema de envío.

### 4.2 Mediator

- **Interfaz principal**:
  - `IMediator` → contrato que usan todas las entidades.
- **Clase base para entidades**:
  - `Colleague` → tiene referencia a `IMediator`.
- **Entidades**:
  - `TruckService`.
  - `Warehouse`.
  - `InsuranceService`.
- **Coordinador**:
  - `DispatchCoordinator` (implementa `IMediator`):
    - Gestiona el flujo de despacho (`requestDispatch` + `notify`).

### 4.3 Demos incluidas en el archivo

- `demoBrokerYAdapters()`:
  - Inicializa `MessageBus`, `BrokerAPI`, `ShippingBrokerServer`.
  - Registra los adapters A, B, C, D.
  - Simula peticiones de tracking a EMPRESA_A y EMPRESA_D.
- `demoMediator()`:
  - Crea `TruckService`, `Warehouse`, `InsuranceService`.
  - Crea `DispatchCoordinator` que actúa como mediator.
  - Llama a `coordinator.requestDispatch("ORDER-123")`.

---

## 5. Cómo demostrar el “Nuevo Sistema de Envío” en la presentación

1. Mostrar el diagrama de componentes del Broker (sección 2.2).
2. En el código, señalar la clase `EmpresaDAdapter`:
   - Tiene la misma interfaz `IShippingAdapter`.
   - Se registra en `ShippingBrokerServer.registerAdapter(new EmpresaDAdapter(bus))`.
3. Resaltar que:
   - El código del `Portal` (simulado por `BrokerAPI` y quien lo llama) **no cambia**.
   - El contrato de mensajes (`ShippingRequest` / `ShippingResponse`) **no cambia**.
   - Solo se añade un nuevo **Adapter** (nuevo “Server”) que se conecta al Broker.
4. Con esto se evidencia que el patrón **Broker** facilita la **escalabilidad y extensibilidad** del sistema.

---

## 6. Cómo explicar los beneficios al profesor

- **Broker → Escalabilidad**:
  - Permite agregar nuevos sistemas de envío sin modificar el portal ni el contrato principal.
  - Soporta diferentes tecnologías (SOAP, REST, CSV/FTP, gRPC, etc.) a través de Adapters.
  - Maneja asincronía y tiempos de respuesta variables (Empresa A lenta).
- **Mediator → Mantenibilidad**:
  - Evita dependencias directas entre entidades del dominio (Camión, Almacén, Seguros).
  - Centraliza la lógica de coordinación en `DispatchCoordinator`.
  - Facilita cambios futuros en el flujo de negocio sin romper muchas clases.

Con este archivo (`ARQUITECTURA.md`) y el código de `src/omni-logistics-architecture.ts`, tu equipo tiene todo lo necesario para entender, presentar y defender la solución del reto.*** End Patch```} -->
]});
