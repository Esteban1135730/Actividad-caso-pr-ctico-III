## Guion (punto a punto) para explicar el taller

### 1) Problema

- Omni‑Logistics compró varias empresas.
- Cada empresa tiene su propio sistema de envíos (distintos protocolos/formatos y tiempos).
- Además, el módulo de **Despacho Inteligente** mezcla reglas: inventario + flota + seguros.

### 2) Solución con patrones

- **Broker**: desacopla el Portal de Cliente de los sistemas externos (Empresas A/B/C/D).
- **Mediator**: desacopla internamente las entidades (`Camion`, `Almacen`, `Seguros`) y centraliza la coordinación en un `CoordinadorDespacho`.

---

## Arquitectura (qué es cada cosa)

### Broker (integración externa)

- **Client**: UI React (Portal).
- **Broker**: `InMemoryBroker` (backend).
- **Bridges/Adapters**: `EmpresaASystem/BSystem/CSystem/DSystem` (implementan `ITargetSystem`).
- **Servers**: “sistemas externos” simulados por esas clases.

**Mensaje clave**: “El portal solo conoce al Broker. El Broker conoce a los sistemas”.

### Mediator (coordinación interna)

- **IMediator**: contrato único de coordinación.
- **CoordinadorDespacho**: implementa `IMediator` y aplica reglas.
- **Entidades**: `Camion`, `Almacen`, `Seguros` (no se llaman entre sí).

**Mensaje clave**: “Las entidades no se hablan directo, todo pasa por el Mediator”.

---

## Demo en vivo (exactamente qué hacer y qué decir)

### A) Demo Broker (asincronía Empresa A)

1. En la UI, en “Broker – Seguimiento de envíos”.
2. Selecciona **Empresa A** y pulsa “Consultar tracking”.
3. Di esto:
   - “El Broker devuelve **PENDING** con un `correlationId` inmediatamente.”
   - “Empresa A es lenta (~2s), pero el portal no se bloquea.”
4. Señala en la UI:
   - En Logs: `Broker respondió ... PENDING ... correlationId`.
   - Luego: `Resultado final ... COMPLETED ...`.

### B) Demo Broker (Nuevo Sistema de Envío)

1. En el select, elige **Empresa D (Nuevo sistema)**.
2. Pulsa “Consultar tracking”.
3. Di esto:
   - “Empresa D se agregó como un nuevo `EmpresaDSystem` y se registró en el Broker.”
   - “El cliente **no cambió su lógica**: sigue llamando `/api/broker/track` y `/api/broker/result`.”

### C) Demo Mediator (camiones verdes/rojos)

1. En “Mediator – Despacho inteligente”, mira la flota:
   - Verde = disponible
   - Rojo = ocupado
2. Pulsa “Simular despacho” 4 veces.
3. Di esto:
   - “Cada click asigna el **primer camión disponible** y lo marca `OCUPADO`.”
   - “En el 5to intento sale ‘No hay camiones disponibles’.”
4. Mensaje final:
   - “La lógica está en el Mediator, no en `Camion/Almacen/Seguros`.”

---

## Por qué esto cumple los criterios

- **Broker → escalabilidad**: agregar nuevas empresas no obliga a reescribir el portal; solo agregas/adaptas un `ITargetSystem` y lo registras en el Broker.
- **Mediator → mantenibilidad**: reglas complejas en un solo lugar (`CoordinadorDespacho`) y entidades sin dependencias cruzadas.

