import { IncomingMessage, ServerResponse } from "http";
import { URL } from "url";
import { InMemoryBroker } from "../broker/broker";
import {
  EmpresaASystem,
  EmpresaBSystem,
  EmpresaCSystem,
  EmpresaDSystem,
} from "../broker/targetSystems";
import { TrackingRequest, PedidoDespacho, Camion, Almacen, Seguros, Provider } from "../domain/entities";
import { CoordinadorDespacho } from "../mediator/mediator";

function readJsonBody<T>(req: IncomingMessage): Promise<T> {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => (body += chunk));
    req.on("end", () => {
      try {
        resolve((body ? JSON.parse(body) : undefined) as T);
      } catch (e) {
        reject(e);
      }
    });
    req.on("error", reject);
  });
}

const broker = new InMemoryBroker([
  new EmpresaASystem(),
  new EmpresaBSystem(),
  new EmpresaCSystem(),
  new EmpresaDSystem(),
]);

// Estado del demo (persistente mientras el backend esté corriendo).
const almacenDemo = new Almacen(
  "ALM-01",
  "CDMX",
  new Map([
    ["CAJA_STD", 10],
    ["CONTENEDOR_FRIO", 0],
  ])
);

const segurosDemo = new Seguros(50000);

// Flota persistente: 4 camiones que se van ocupando con cada despacho
const camionesDemo: Camion[] = [
  new Camion("TRUCK-01", 200, "CDMX", "DISPONIBLE"),
  new Camion("TRUCK-02", 200, "GDL", "DISPONIBLE"),
  new Camion("TRUCK-03", 200, "MTY", "DISPONIBLE"),
  new Camion("TRUCK-04", 200, "QRO", "DISPONIBLE"),
];

function serializeCamion(c: Camion) {
  return {
    id: c.id,
    capacidadKg: c.capacidadKg,
    ubicacion: c.ubicacion,
    estado: c.estado,
  };
}

interface PendingOrder {
  id: string;
  provider: Provider;
  pesoKg: number;
  createdAt: number;
}

// Cola persistente de pedidos pendientes (demo)
const pendingOrders: PendingOrder[] = [];

function serializePending(o: PendingOrder) {
  return { ...o };
}

function currentLoadKg(truckId: string, assignments: Record<string, PendingOrder[]>): number {
  return (assignments[truckId] ?? []).reduce((sum, o) => sum + o.pesoKg, 0);
}

/**
 * Asignación simple "óptima" para demo: First-Fit Decreasing (FFD).
 * - Ordena pedidos por peso (desc).
 * - Los va metiendo en el primer camión disponible donde quepan.
 */
function assignOrdersFFD(orders: PendingOrder[], trucks: Camion[]) {
  const available = trucks.filter((t) => t.estado === "DISPONIBLE");
  const assignments: Record<string, PendingOrder[]> = {};
  for (const t of available) assignments[t.id] = [];

  const sorted = [...orders].sort((a, b) => b.pesoKg - a.pesoKg);

  const unassigned: PendingOrder[] = [];
  for (const order of sorted) {
    let placed = false;
    for (const t of available) {
      const load = currentLoadKg(t.id, assignments);
      if (load + order.pesoKg <= t.capacidadKg) {
        assignments[t.id].push(order);
        placed = true;
        break;
      }
    }
    if (!placed) unassigned.push(order);
  }

  return { assignments, unassigned };
}

export async function handleRequest(
  req: IncomingMessage,
  res: ServerResponse,
  port: number
): Promise<void> {
  if (!req.url) {
    res.statusCode = 400;
    res.end("Bad Request");
    return;
  }

  const url = new URL(req.url, `http://localhost:${port}`);

  if (req.method === "POST" && url.pathname === "/api/broker/track") {
    // Broker real: responde PENDING + correlationId inmediatamente.
    try {
      const parsed = await readJsonBody<TrackingRequest | undefined>(req);
      if (!parsed || !parsed.provider || !parsed.trackingId) {
        res.statusCode = 400;
        res.end("Invalid tracking request");
        return;
      }

      // Conexión Broker -> Mediator (taller):
      // cada solicitud de tracking representa un envío/pedido que entra a la cola interna
      // para ser asignado a camiones por el módulo de despacho.
      const pesoKg = Number(parsed.pesoKg ?? 0);
      if (Number.isFinite(pesoKg) && pesoKg > 0) {
        pendingOrders.push({
          id: parsed.trackingId,
          provider: parsed.provider,
          pesoKg,
          createdAt: Date.now(),
        });
      }
      const result = broker.dispatchTracking(parsed);
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ ...result, pending: pendingOrders.map(serializePending) }));
    } catch {
      res.statusCode = 400;
      res.end("Invalid JSON");
    }
    return;
  }

  if (req.method === "GET" && url.pathname === "/api/broker/result") {
    // Consulta del resultado final por correlationId.
    const correlationId = url.searchParams.get("correlationId");
    if (!correlationId) {
      res.statusCode = 400;
      res.end("Missing correlationId");
      return;
    }
    const result = broker.getTrackingResult(correlationId);
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify(result ?? { status: "PENDING", correlationId }));
    return;
  }

  if (req.method === "GET" && url.pathname === "/api/dispatch/trucks") {
    // Endpoint de apoyo a la UI: visualizar flota + carga por camión (según asignaciones actuales)
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ trucks: camionesDemo.map(serializeCamion), pending: pendingOrders.map(serializePending) }));
    return;
  }

  if (req.method === "POST" && url.pathname === "/api/dispatch/enqueue") {
    try {
      const parsed = await readJsonBody<Partial<PendingOrder> | undefined>(req);
      const order: PendingOrder = {
        id: parsed?.id ?? `ORDER-${Date.now()}`,
        provider: (parsed?.provider as Provider) ?? "EMPRESA_A",
        pesoKg: Number(parsed?.pesoKg ?? 50),
        createdAt: Date.now(),
      };

      if (!order.id || !order.provider || !Number.isFinite(order.pesoKg) || order.pesoKg <= 0) {
        res.statusCode = 400;
        res.end("Invalid order");
        return;
      }

      pendingOrders.push(order);
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ ok: true, pending: pendingOrders.map(serializePending) }));
    } catch {
      res.statusCode = 400;
      res.end("Invalid JSON");
    }
    return;
  }

  if (req.method === "POST" && url.pathname === "/api/dispatch/assign-and-send") {
    // Asignar pedidos pendientes a camiones (bin packing demo) y "enviar" camiones ocupándolos.
    const { assignments, unassigned } = assignOrdersFFD(pendingOrders, camionesDemo);

    // Ocupar camiones que recibieron pedidos y remover pedidos asignados de la cola.
    const assignedIds = new Set<string>();
    for (const [truckId, orders] of Object.entries(assignments)) {
      if (orders.length > 0) {
        const truck = camionesDemo.find((t) => t.id === truckId);
        if (truck) truck.estado = "OCUPADO";
        for (const o of orders) assignedIds.add(o.id);
      }
    }

    for (let i = pendingOrders.length - 1; i >= 0; i--) {
      if (assignedIds.has(pendingOrders[i]!.id)) pendingOrders.splice(i, 1);
    }

    res.setHeader("Content-Type", "application/json");
    res.end(
      JSON.stringify({
        ok: true,
        assignments,
        unassigned,
        trucks: camionesDemo.map(serializeCamion),
        pending: pendingOrders.map(serializePending),
      })
    );
    return;
  }

  if (req.method === "POST" && url.pathname === "/api/dispatch/reset") {
    // Reset de demo: camiones disponibles y cola vacía.
    for (const t of camionesDemo) t.estado = "DISPONIBLE";
    pendingOrders.splice(0, pendingOrders.length);
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ ok: true, trucks: camionesDemo.map(serializeCamion), pending: [] }));
    return;
  }

  if (req.method === "POST" && url.pathname === "/api/dispatch") {
    // Back-compat: mantiene el endpoint anterior, ahora encola y asigna un despacho sencillo.
    try {
      const parsed = await readJsonBody<Partial<PedidoDespacho> | undefined>(req);
      const pedido: PedidoDespacho = {
        id: parsed?.id ?? "ORDER-123",
        provider: (parsed?.provider as Provider) ?? "EMPRESA_A",
        origen: parsed?.origen ?? "CDMX",
        destino: parsed?.destino ?? "MTY",
        carga: parsed?.carga ?? "CAJA_STD",
        pesoKg: Number(parsed?.pesoKg ?? 50),
        valorDeclarado: parsed?.valorDeclarado ?? 25000,
      };

      // El Mediator coordina con la flota persistente
      const coordinador = new CoordinadorDespacho(camionesDemo, almacenDemo, segurosDemo);

      const resultado = coordinador.solicitarDespacho(pedido);
      res.setHeader("Content-Type", "application/json");
      res.end(
        JSON.stringify({
          message: resultado.motivo,
          resultado,
          trucks: camionesDemo.map(serializeCamion),
        })
      );
    } catch {
      res.statusCode = 400;
      res.end("Invalid JSON");
    }
    return;
  }
}

