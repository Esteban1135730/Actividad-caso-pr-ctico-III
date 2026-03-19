## Omni‑Logistics Connect – README técnico (arquitectura + ejecución)

### Arquitectura (componentes)

```mermaid
flowchart LR
  subgraph frontend [Frontend_React_Vite]
    ui[UI_PortalCliente]
  end

  subgraph backend [Backend_Node_TS]
    api[HTTP_API]
    broker[InMemoryBroker]
    targetA[EmpresaASystem_2s]
    targetB[EmpresaBSystem]
    targetC[EmpresaCSystem]
    targetD[EmpresaDSystem]

    mediator[CoordinadorDespacho_IMediator]
    camion[Camion]
    almacen[Almacen]
    seguros[Seguros]
  end

  ui -->|HTTP| api

  api --> broker
  broker --> targetA
  broker --> targetB
  broker --> targetC
  broker --> targetD

  api --> mediator
  mediator --> camion
  mediator --> almacen
  mediator --> seguros
```

---

## Estructura de carpetas (backend)

- `src/server.ts`: servidor HTTP + CORS.
- `src/api/routes.ts`: rutas `/api/...` para Broker y Mediator.
- `src/broker/broker.ts`: `IBroker`, `ITargetSystem`, `InMemoryBroker`.
- `src/broker/targetSystems.ts`: Empresa A/B/C/D (simuladas).
- `src/mediator/mediator.ts`: `IMediator`, `CoordinadorDespacho`.
- `src/domain/entities.ts`: entidades (`Camion`, `Almacen`, `Seguros`, tipos).

## Estructura de carpetas (frontend)

- `frontend/src/App.tsx`: UI (Broker + Mediator + Logs + Flota).
- `frontend/src/App.css`: estilos.

---

## Endpoints (API)

### Broker

- `POST /api/broker/track`
  - Body JSON:
    - `{"provider":"EMPRESA_A","trackingId":"TRACK-001"}`
  - Respuesta inmediata:
    - `status: "PENDING"`
    - `correlationId: "corr-..."`
- `GET /api/broker/result?correlationId=...`
  - Devuelve `PENDING | PROCESSING | COMPLETED | ERROR`.

### Mediator (Despacho)

- `POST /api/dispatch`
  - Opcional body (si no envías, usa defaults):
    - `{"id":"ORDER-123","origen":"CDMX","destino":"MTY","carga":"CAJA_STD","valorDeclarado":25000}`
  - Devuelve:
    - `message` (texto del motivo)
    - `resultado` (estado + motivo + camionAsignado)
    - `trucks` (estado actualizado de la flota)
- `GET /api/dispatch/trucks`
  - Devuelve la flota con `estado` (`DISPONIBLE`/`OCUPADO`).

---

## Ejecución (Windows)

### 1) Instalar dependencias

```bash
cd omni-logistics-connect
npm install

cd frontend
npm install
cd ..
```

### 2) Levantar backend

```bash
cd omni-logistics-connect
npm run dev
```

### 3) Levantar frontend

```bash
cd omni-logistics-connect/frontend
npm run dev
```

Abre la URL de Vite (normalmente `http://localhost:5173`).

---

## Pruebas rápidas con curl (Git Bash)

### Broker

```bash
curl -X POST "http://localhost:3000/api/broker/track" \
  -H "Content-Type: application/json" \
  -d '{"provider":"EMPRESA_A","trackingId":"TRACK-001"}'
```

Con el `correlationId` devuelto:

```bash
curl "http://localhost:3000/api/broker/result?correlationId=TU_CORRELATION_ID"
```

### Mediator

```bash
curl -X POST "http://localhost:3000/api/dispatch" \
  -H "Content-Type: application/json" \
  -d '{"id":"ORDER-123","origen":"CDMX","destino":"MTY","carga":"CAJA_STD","valorDeclarado":25000}'
```

Ver flota:

```bash
curl "http://localhost:3000/api/dispatch/trucks"
```

