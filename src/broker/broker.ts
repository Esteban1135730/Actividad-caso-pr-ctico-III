import { TrackingRequest, TrackingResult, Provider } from "../domain/entities";

export interface IMessage {
  id: string;
  type: "TRACKING_REQUEST";
  payload: TrackingRequest;
  createdAt: Date;
}

export interface IBroker {
  /**
   * Recibe una solicitud y devuelve un resultado inmediato (PENDING) con correlationId.
   * El procesamiento real ocurre en segundo plano para no bloquear al cliente.
   */
  dispatchTracking(request: TrackingRequest): TrackingResult;
  getTrackingResult(correlationId: string): TrackingResult | undefined;
}

export interface ITargetSystem {
  /**
   * Adaptador/bridge hacia un sistema externo (Empresa A/B/C/D).
   * El Broker solo conoce este contrato, no detalles de SOAP/REST/FTP, etc.
   */
  provider: Provider;
  handleTracking(request: TrackingRequest): Promise<TrackingResult>;
}

export class InMemoryBroker implements IBroker {
  /**
   * Store in-memory de resultados por correlationId.
   * Para taller es suficiente; en un sistema real sería BD/cache/cola externa.
   */
  private results = new Map<string, TrackingResult>();

  constructor(private targets: ITargetSystem[]) {}

  dispatchTracking(request: TrackingRequest): TrackingResult {
    const correlationId = `corr-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const initial: TrackingResult = {
      correlationId,
      status: "PENDING",
      provider: request.provider,
      trackingId: request.trackingId,
    };
    this.results.set(correlationId, initial);

    const target = this.targets.find((t) => t.provider === request.provider);
    if (!target) {
      const errorResult: TrackingResult = {
        ...initial,
        status: "ERROR",
        error: `No hay sistema registrado para el proveedor ${request.provider}`,
      };
      this.results.set(correlationId, errorResult);
      return errorResult;
    }

    // Procesar de forma asíncrona para no bloquear al cliente (reto: Empresa A tarda ~2s).
    setTimeout(async () => {
      this.results.set(correlationId, { ...initial, status: "PROCESSING" });
      try {
        const finalResult = await target.handleTracking(request);
        this.results.set(correlationId, { ...finalResult, correlationId });
      } catch (err) {
        this.results.set(correlationId, {
          ...initial,
          status: "ERROR",
          error: (err as Error).message ?? "Error inesperado en el sistema destino",
        });
      }
    }, 0);

    return initial;
  }

  getTrackingResult(correlationId: string): TrackingResult | undefined {
    return this.results.get(correlationId);
  }
}

