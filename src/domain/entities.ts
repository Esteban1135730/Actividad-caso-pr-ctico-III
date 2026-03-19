export type Provider = "EMPRESA_A" | "EMPRESA_B" | "EMPRESA_C" | "EMPRESA_D";

export interface TrackingRequest {
  provider: Provider;
  trackingId: string;
  pesoKg?: number;
}

export type TrackingStatus = "PENDING" | "PROCESSING" | "COMPLETED" | "ERROR";

export interface TrackingResult {
  correlationId: string;
  status: TrackingStatus;
  provider: Provider;
  trackingId: string;
  data?: unknown;
  error?: string;
}

export interface PedidoDespacho {
  id: string;
  provider: Provider;
  origen: string;
  destino: string;
  carga: string;
  pesoKg: number;
  valorDeclarado: number;
}

export type EstadoCamion = "DISPONIBLE" | "OCUPADO" | "FUERA_DE_SERVICIO";

export class Camion {
  constructor(
    public readonly id: string,
    public capacidadKg: number,
    public ubicacion: string,
    public estado: EstadoCamion
  ) {}
}

export class Almacen {
  constructor(
    public readonly id: string,
    public ubicacion: string,
    private stockPorProducto: Map<string, number>
  ) {}

  tieneStock(carga: string): boolean {
    const actual = this.stockPorProducto.get(carga) ?? 0;
    return actual > 0;
  }
}

export class Seguros {
  constructor(public limitePorEnvio: number) {}

  esRiesgoAceptable(valorDeclarado: number): boolean {
    return valorDeclarado <= this.limitePorEnvio;
  }
}

