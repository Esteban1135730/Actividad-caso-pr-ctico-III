# Omni‑Logistics Connect – Taller Broker + Mediator

Prototipo educativo para el reto **"Omni‑Logistics Connect"** utilizando los patrones **Broker** y **Mediator**, con backend Node.js/TypeScript y una interfaz web en React.

---

## Objetivo del prototipo

- Visualizar y ejecutar **escenarios de Broker** entre un portal de clientes y sistemas de empresas adquiridas.
- Visualizar y ejecutar **escenarios de Mediator** en el módulo de *Despacho Inteligente* (camiones, almacén, seguros) evitando acoplamiento directo.
- Operar todo desde una **interfaz web práctica** que sirva como *panel del taller*.

---

## Estructura del proyecto

- **Backend (raíz)**
  - `package.json`, `tsconfig.json`: configuración Node/TypeScript.
  - `src/server.ts`: servidor HTTP (puerto 3000) y CORS.
  - `src/domain/entities.ts`: modelos de dominio (`Camion`, `Almacen`, `Seguros`, tipos de tracking, etc.).
  - `src/broker/`:
    - `broker.ts`: interfaces `IMessage`, `IBroker`, `ITargetSystem` e implementación `InMemoryBroker`.
    - `targetSystems.ts`: simulación de sistemas `EmpresaA/B/C/D` (Empresa A responde en ~2s).
  - `src/mediator/`:
    - `mediator.ts`: interfaz `IMediator` y clase `CoordinadorDespacho`.
  - `src/api/routes.ts`: endpoints HTTP que exponen el Broker y el Mediator.

- **Frontend React** (`frontend/`)
  - Vite + React + TypeScript.
  - `src/App.tsx`: interfaz única con:
    - Sección **Broker – Seguimiento de envíos**.
    - Sección **Mediator – Despacho inteligente**.
    - Panel de **logs** para visualizar las interacciones.

---

## Requisitos previos

- Node.js (versión 18 o superior recomendada).

---

## Instalación

```bash
cd omni-logistics-connect
npm install

cd frontend
npm install
cd ..
```

---

## Ejecución del prototipo (con interfaz web)

### 1. Backend (API Omni‑Logistics)

En una terminal:

```bash
cd omni-logistics-connect
npm run dev
```

Verás algo como:

```text
Servidor HTTP de Omni-Logistics escuchando en http://localhost:3000
```

### 2. Frontend (React + Vite)

En otra terminal:

```bash
cd omni-logistics-connect/frontend
npm run dev
```

Vite mostrará una URL similar a:

```text
Local:   http://localhost:5173/
```

Abre esa URL en el navegador.  
La app React llamará a la API en `http://localhost:3000/api/...`.

---

## Patrón Broker en el prototipo

**Componentes clave (backend):**

- **Client**: la SPA React (portal de clientes) que hace `POST /api/broker/track`.
- **Broker**: `InMemoryBroker` en `src/broker/broker.ts`.
- **Target Systems / Bridges**: `EmpresaASystem`, `EmpresaBSystem`, `EmpresaCSystem`, `EmpresaDSystem` en `src/broker/targetSystems.ts`.

**Flujo de tracking:**

1. El frontend envía:
   - `POST /api/broker/track` con `{ provider, trackingId }`.
2. El Broker:
   - Genera un `correlationId`.
   - Devuelve **inmediatamente** un objeto `{ status: "PENDING", correlationId, ... }`.
   - Procesa en segundo plano la llamada al sistema correspondiente (Empresa A/B/C/D).
3. Empresa A simula un sistema lento (~2 segundos), mientras que las otras responden más rápido.
4. El cliente puede consultar el resultado final con:
   - `GET /api/broker/result?correlationId=...`.

**Idea para la exposición:**

- El portal **no queda bloqueado** esperando a Empresa A.
- El Broker centraliza la integración con múltiples sistemas heterogéneos y maneja la asincronía.

---

## Patrón Mediator (Despacho Inteligente)

**Entidades de dominio (no se conocen entre sí):**

- `Camion`: capacidad, ubicación, estado.
- `Almacen`: inventario y stock disponible.
- `Seguros`: reglas de riesgo y límite por envío.

Todas dependen solo de la interfaz `IMediator` (`src/mediator/mediator.ts`), implementada por `CoordinadorDespacho`.

**Flujo típico de despacho:**

1. El frontend realiza `POST /api/dispatch` con los datos del pedido (o usa valor por defecto).
2. El `CoordinadorDespacho`:
   - Verifica stock en `Almacen`.
   - Verifica el límite de riesgo en `Seguros`.
   - Busca un `Camion` disponible y lo asigna.
3. El endpoint devuelve un mensaje con:
   - Estado del despacho (aprobado o rechazado).
   - Motivo textual (falta de stock, riesgo, falta de camiones, o aprobado con camión asignado).

**Flota visible en la UI (para demo):**

- La API expone `GET /api/dispatch/trucks` para ver el estado de la flota.
- La UI muestra **4 camiones**:
  - Verde = `DISPONIBLE`
  - Rojo = `OCUPADO`
- Cada vez que presionas “Simular despacho”, el Mediator asigna el **primer camión disponible** y lo marca como `OCUPADO`.
- Después de 4 despachos, ya no hay camiones disponibles y verás el mensaje **“No hay camiones disponibles.”**

**Idea para la exposición:**

- Ninguna entidad de negocio (`Camion`, `Almacen`, `Seguros`) tiene referencias directas a las otras.
- Toda la coordinación se concentra en el **Mediator** (más mantenible, menos “código espagueti”).

---

## Guion sugerido para la exposición

### 1. Introducción

- Problema de Omni‑Logistics: integrar varias empresas con sistemas diferentes y coordinar despachos complejos.
- Objetivo del prototipo: mostrar cómo **Broker** y **Mediator** ayudan a manejar esa complejidad.

### 2. Demo de Broker

1. En la UI, ir a la sección *Broker – Seguimiento de envíos*.
2. Seleccionar **Empresa A (lenta ~2s)**, poner un `Tracking ID` y pulsar **“Consultar tracking”**.
3. Explicar:
   - Respuesta inmediata con `status: "PENDING"` y `correlationId`.
   - Resultado final que llega después (visible en los logs/estado).
   - Cómo se podrían añadir nuevas empresas sin tocar el código del portal.

### 3. Demo de Mediator

1. En la UI, ir a la sección *Mediator – Despacho inteligente*.
2. Pulsar el botón para simular un despacho.
3. Explicar:
   - Validación de stock (`Almacen`), riesgo (`Seguros`) y disponibilidad de camiones (`Camion`).
   - Mensaje devuelto explicando el motivo de aprobación/rechazo.
   - Cómo el Mediator evita que cada servicio se comunique directamente con los demás.

### 4. Cierre

- **Broker** = integración externa, asincronía, múltiples sistemas.
- **Mediator** = coordinación interna, reglas de negocio claras, sin acoplamientos cruzados.

---

## Ideas de actividades para el taller

- **Ejercicio Broker**: agregar una nueva empresa `EMPRESA_E` con un comportamiento distinto (por ejemplo, que falle el 30% de las veces) y mostrar que el portal no cambia.
- **Ejercicio Mediator**: cambiar las reglas de seguros (nuevo límite) o disponibilidad de camiones y observar cómo cambian las decisiones de despacho.
- **Ejercicio Frontend**: añadir una pequeña tabla que liste las últimas solicitudes de tracking y sus estados usando los endpoints existentes.

---

## Checklist de criterios de entrega

- **Diagrama de clases y componentes**
  - Broker:
    - Componentes: Portal cliente (frontend), `InMemoryBroker`, `ITargetSystem`, `EmpresaASystem/BSystem/CSystem/DSystem`.
    - Justificación de escalabilidad: el portal solo conoce la API del Broker; para integrar un nuevo sistema de envío se agrega una nueva clase `*System` y se registra en el Broker, sin cambiar el cliente.
  - Mediator:
    - Clases: `IMediator`, `CoordinadorDespacho`, `Camion`, `Almacen`, `Seguros`.
    - Justificación de mantenibilidad: las entidades no se conocen entre sí, solo al Mediator; toda la lógica de despacho se concentra en `CoordinadorDespacho`, evitando código espagueti.

- **Código fuente + README**
  - Este repositorio contiene:
    - Backend Node/TypeScript con Broker y Mediator en carpetas separadas (`src/broker`, `src/mediator`, `src/api`, `src/domain`).
    - Frontend React/Vite en `frontend/` con una interfaz única para Broker y Mediator.
    - Este `README` con:
      - Cómo ejecutar el proyecto.
      - Explicación de Broker y Mediator.
      - Guion de demo en vivo.

- **Demo en vivo – Nuevo Sistema de Envío**
  - El cuarto sistema `EmpresaDSystem` ya está implementado en `src/broker/targetSystems.ts` y registrado en el `InMemoryBroker`.
  - El frontend solo agrega una opción más en el `<select>` de proveedores (`EMPRESA_D`), pero la lógica de tracking es la misma.
  - En la demo:
    - Muestra primero tracking con Empresa A/B/C.
    - Luego selecciona Empresa D y muestra que el flujo es igual (mismas rutas `/api/broker/track` y `/api/broker/result`), destacando que no se modificó la lógica del cliente para soportar el nuevo sistema.

