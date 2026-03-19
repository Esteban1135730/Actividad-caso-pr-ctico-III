/*** 
 * Omni-Logistics Connect - Arquitectura en un archivo
 * Patrones: Broker + Mediator
 */

// ================================
// 1. MODELOS COMUNES
// ================================

interface ShippingRequest {
  correlationId: string;
  provider: "EMPRESA_A" | "EMPRESA_B" | "EMPRESA_C" | "EMPRESA_D";
  trackingId: string;
  operation: "GET_TRACKING";
}

interface ShippingResponse {
  correlationId: string;
  status: "PENDING" | "COMPLETED" | "ERROR";
  data?: any;
  error?: string;
}

// ================================
// 2. MESSAGE BUS (BROKER CORE)
// ================================

type MessageHandler<T> = (message: T) => Promise<void> | void;

class MessageBus {
  private subscribers: Record<string, MessageHandler<any>[]> = {};

  subscribe<T>(topic: string, handler: MessageHandler<T>): void {
    if (!this.subscribers[topic]) {
      this.subscribers[topic] = [];
    }
    this.subscribers[topic].push(handler as MessageHandler<any>);
  }

  async publish<T>(topic: string, message: T): Promise<void> {
    const handlers = this.subscribers[topic] || [];
    await Promise.all(handlers.map((h) => Promise.resolve(h(message))));
  }
}

// ================================
// 3. BROKER API (FACHADA)
// ================================

interface BrokerClientResult {
  status: "PENDING" | "COMPLETED" | "ERROR";
  correlationId?: string;
  data?: any;
  error?: string;
}

class BrokerAPI {
  private pendingResponses: Map<string, ShippingResponse> = new Map();

  constructor(private bus: MessageBus) {
    this.bus.subscribe<ShippingResponse>("shipping.responses", (resp) => {
      this.pendingResponses.set(resp.correlationId, resp);
    });
  }

  async requestTracking(
    provider: ShippingRequest["provider"],
    trackingId: string
  ): Promise<BrokerClientResult> {
    const correlationId = `corr-${Date.now()}-${Math.random().toString(16).slice(2)}`;

    const request: ShippingRequest = {
      correlationId,
      provider,
      trackingId,
      operation: "GET_TRACKING",
    };

    await this.bus.publish<ShippingRequest>("shipping.requests", request);

    return {
      status: "PENDING",
      correlationId,
    };
  }

  async getTrackingResult(correlationId: string): Promise<BrokerClientResult> {
    const result = this.pendingResponses.get(correlationId);
    if (!result) {
      return { status: "PENDING" };
    }
    if (result.status === "ERROR") {
      return { status: "ERROR", error: result.error };
    }
    return { status: "COMPLETED", data: result.data };
  }
}

// ================================
// 4. ADAPTERS / BRIDGES
// ================================

interface IShippingAdapter {
  handleRequest(request: ShippingRequest): Promise<void>;
}

class EmpresaAAdapter implements IShippingAdapter {
  constructor(private bus: MessageBus) {}

  async handleRequest(request: ShippingRequest): Promise<void> {
    if (request.provider !== "EMPRESA_A") return;

    await new Promise((res) => setTimeout(res, 2000));

    const response: ShippingResponse = {
      correlationId: request.correlationId,
      status: "COMPLETED",
      data: {
        provider: "EMPRESA_A",
        trackingId: request.trackingId,
        estado: "EN RUTA (SOAP)",
      },
    };

    await this.bus.publish<ShippingResponse>("shipping.responses", response);
  }
}

class EmpresaBAdapter implements IShippingAdapter {
  constructor(private bus: MessageBus) {}

  async handleRequest(request: ShippingRequest): Promise<void> {
    if (request.provider !== "EMPRESA_B") return;

    const response: ShippingResponse = {
      correlationId: request.correlationId,
      status: "COMPLETED",
      data: {
        provider: "EMPRESA_B",
        trackingId: request.trackingId,
        estado: "ENTREGADO (REST)",
      },
    };

    await this.bus.publish<ShippingResponse>("shipping.responses", response);
  }
}

class EmpresaCAdapter implements IShippingAdapter {
  constructor(private bus: MessageBus) {}

  async handleRequest(request: ShippingRequest): Promise<void> {
    if (request.provider !== "EMPRESA_C") return;

    const response: ShippingResponse = {
      correlationId: request.correlationId,
      status: "COMPLETED",
      data: {
        provider: "EMPRESA_C",
        trackingId: request.trackingId,
        estado: "PENDIENTE DE RECOGIDA (CSV/FTP)",
      },
    };

    await this.bus.publish<ShippingResponse>("shipping.responses", response);
  }
}

class EmpresaDAdapter implements IShippingAdapter {
  constructor(private bus: MessageBus) {}

  async handleRequest(request: ShippingRequest): Promise<void> {
    if (request.provider !== "EMPRESA_D") return;

    const response: ShippingResponse = {
      correlationId: request.correlationId,
      status: "COMPLETED",
      data: {
        provider: "EMPRESA_D",
        trackingId: request.trackingId,
        estado: "EN ADUANA (NUEVO SISTEMA)",
      },
    };

    await this.bus.publish<ShippingResponse>("shipping.responses", response);
  }
}

class ShippingBrokerServer {
  private adapters: IShippingAdapter[] = [];

  constructor(private bus: MessageBus) {
    this.bus.subscribe<ShippingRequest>("shipping.requests", (req) =>
      this.handleIncomingRequest(req)
    );
  }

  registerAdapter(adapter: IShippingAdapter): void {
    this.adapters.push(adapter);
  }

  private async handleIncomingRequest(request: ShippingRequest): Promise<void> {
    await Promise.all(this.adapters.map((a) => a.handleRequest(request)));
  }
}

// ================================
// 5. MEDIATOR (DESPACHO)
// ================================

interface IMediator {
  notify(sender: object, event: string, payload?: any): Promise<void>;
  requestDispatch(orderId: string): Promise<void>;
}

abstract class Colleague {
  protected mediator: IMediator;

  constructor(mediator: IMediator) {
    this.mediator = mediator;
  }

  setMediator(mediator: IMediator) {
    this.mediator = mediator;
  }
}

interface Order {
  id: string;
  items: string[];
  requiresInsurance: boolean;
}

class TruckService extends Colleague {
  async assignTruck(order: Order): Promise<void> {
    console.log(`[TruckService] Asignando camión a orden ${order.id}`);
    await this.mediator.notify(this, "TRUCK_ASSIGNED", { order });
  }
}

class Warehouse extends Colleague {
  async reserveInventory(order: Order): Promise<void> {
    console.log(`[Warehouse] Reservando inventario para orden ${order.id}`);
    await this.mediator.notify(this, "INVENTORY_RESERVED", { order });
  }
}

class InsuranceService extends Colleague {
  async validatePolicy(order: Order): Promise<void> {
    if (!order.requiresInsurance) {
      console.log(`[InsuranceService] Orden ${order.id} no requiere seguro.`);
      await this.mediator.notify(this, "INSURANCE_NOT_REQUIRED", { order });
      return;
    }

    console.log(`[InsuranceService] Validando póliza para orden ${order.id}`);
    await this.mediator.notify(this, "INSURANCE_VALID", { order });
  }
}

class DispatchCoordinator implements IMediator {
  constructor(
    private truckService: TruckService,
    private warehouse: Warehouse,
    private insurance: InsuranceService
  ) {
    this.truckService.setMediator(this);
    this.warehouse.setMediator(this);
    this.insurance.setMediator(this);
  }

  async requestDispatch(orderId: string): Promise<void> {
    const order: Order = {
      id: orderId,
      items: ["caja1", "caja2"],
      requiresInsurance: true,
    };

    console.log(`\n[DispatchCoordinator] Iniciando despacho para orden ${order.id}`);
    await this.warehouse.reserveInventory(order);
  }

  async notify(sender: object, event: string, payload?: any): Promise<void> {
    const order: Order | undefined = payload?.order;

    switch (event) {
      case "INVENTORY_RESERVED": {
        console.log("[DispatchCoordinator] Inventario reservado, validando seguro...");
        await this.insurance.validatePolicy(order!);
        break;
      }
      case "INSURANCE_VALID": {
        console.log("[DispatchCoordinator] Seguro válido, asignando camión...");
        await this.truckService.assignTruck(order!);
        break;
      }
      case "INSURANCE_NOT_REQUIRED": {
        console.log("[DispatchCoordinator] Seguro no requerido, asignando camión...");
        await this.truckService.assignTruck(order!);
        break;
      }
      case "TRUCK_ASSIGNED": {
        console.log(
          `[DispatchCoordinator] Camión asignado, despacho completado para orden ${order?.id}\n`
        );
        break;
      }
      default:
        console.log(`[DispatchCoordinator] Evento no manejado: ${event}`);
    }
  }
}

// ================================
// 6. DEMOS (MAIN SIMULADO)
// ================================

async function demoBrokerYAdapters() {
  console.log("=== DEMO BROKER (Tracking Asíncrono) ===");

  const bus = new MessageBus();
  const brokerAPI = new BrokerAPI(bus);
  const brokerServer = new ShippingBrokerServer(bus);

  brokerServer.registerAdapter(new EmpresaAAdapter(bus));
  brokerServer.registerAdapter(new EmpresaBAdapter(bus));
  brokerServer.registerAdapter(new EmpresaCAdapter(bus));
  brokerServer.registerAdapter(new EmpresaDAdapter(bus));

  const clientRespA = await brokerAPI.requestTracking("EMPRESA_A", "TRACK-001");
  console.log("Portal recibe respuesta inmediata (EMPRESA_A):", clientRespA);

  const clientRespD = await brokerAPI.requestTracking("EMPRESA_D", "TRACK-999");
  console.log("Portal recibe respuesta inmediata (EMPRESA_D):", clientRespD);

  if (clientRespA.correlationId) {
    setTimeout(async () => {
      const result = await brokerAPI.getTrackingResult(clientRespA.correlationId!);
      console.log("Resultado EMPRESA_A:", result);
    }, 2200);
  }

  if (clientRespD.correlationId) {
    setTimeout(async () => {
      const result = await brokerAPI.getTrackingResult(clientRespD.correlationId!);
      console.log("Resultado EMPRESA_D (nuevo sistema):", result);
    }, 200);
  }
}

async function demoMediator() {
  console.log("\n=== DEMO MEDIATOR (Despacho Inteligente) ===");

  const placeholderMediator: IMediator = {
    notify: async () => {},
    requestDispatch: async () => {},
  };

  const truckService = new TruckService(placeholderMediator);
  const warehouse = new Warehouse(placeholderMediator);
  const insurance = new InsuranceService(placeholderMediator);

  const coordinator = new DispatchCoordinator(truckService, warehouse, insurance);

  await coordinator.requestDispatch("ORDER-123");
}

(async () => {
  await demoBrokerYAdapters();
  await demoMediator();

  setTimeout(() => {
    console.log("\nFin de la demo.");
  }, 3000);
})();

