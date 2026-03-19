import { TrackingRequest, TrackingResult, Provider } from "../domain/entities";
import { ITargetSystem } from "./broker";

function simulateDelay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

abstract class BaseTargetSystem implements ITargetSystem {
  abstract provider: Provider;

  async handleTracking(request: TrackingRequest): Promise<TrackingResult> {
    const base: Omit<TrackingResult, "status" | "data"> = {
      correlationId: "",
      provider: request.provider,
      trackingId: request.trackingId,
      error: undefined,
    };

    const data = await this.performCall(request);
    return {
      ...base,
      status: "COMPLETED",
      data,
    };
  }

  protected abstract performCall(request: TrackingRequest): Promise<unknown>;
}

export class EmpresaASystem extends BaseTargetSystem {
  provider: Provider = "EMPRESA_A";

  protected async performCall(request: TrackingRequest): Promise<unknown> {
    await simulateDelay(2000);
    return {
      sistema: "Empresa A (SOAP)",
      trackingId: request.trackingId,
      estado: "EN_TRANSITO",
      detalles: "Respuesta lenta simulada (~2s)",
    };
  }
}

export class EmpresaBSystem extends BaseTargetSystem {
  provider: Provider = "EMPRESA_B";

  protected async performCall(request: TrackingRequest): Promise<unknown> {
    await simulateDelay(300);
    return {
      sistema: "Empresa B (REST)",
      trackingId: request.trackingId,
      estado: "ENTREGADO",
    };
  }
}

export class EmpresaCSystem extends BaseTargetSystem {
  provider: Provider = "EMPRESA_C";

  protected async performCall(request: TrackingRequest): Promise<unknown> {
    await simulateDelay(500);
    return {
      sistema: "Empresa C (CSV/FTP)",
      trackingId: request.trackingId,
      estado: "PENDIENTE_DE_PROCESO_NOCTURNO",
    };
  }
}

export class EmpresaDSystem extends BaseTargetSystem {
  provider: Provider = "EMPRESA_D";

  protected async performCall(request: TrackingRequest): Promise<unknown> {
    await simulateDelay(400);
    return {
      sistema: "Empresa D (Nuevo sistema)",
      trackingId: request.trackingId,
      estado: "REGISTRADO",
    };
  }
}

