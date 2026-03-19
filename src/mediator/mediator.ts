import {
  Almacen,
  Camion,
  PedidoDespacho,
  Seguros,
  EstadoCamion,
} from "../domain/entities";

export interface IMediator {
  /**
   * Punto único de coordinación para el "Despacho Inteligente".
   * Regla del taller: las entidades NO se conocen entre sí, solo hablan vía IMediator.
   */
  solicitarDespacho(pedido: PedidoDespacho): DespachoResultado;
}

export type EstadoDespacho = "APROBADO" | "RECHAZADO";

export interface DespachoResultado {
  id: string;
  estado: EstadoDespacho;
  motivo: string;
  camionAsignado?: string;
}

export class CoordinadorDespacho implements IMediator {
  constructor(
    private readonly camiones: Camion[],
    private readonly almacen: Almacen,
    private readonly seguros: Seguros
  ) {}

  solicitarDespacho(pedido: PedidoDespacho): DespachoResultado {
    // Orden de validaciones: stock -> riesgo -> disponibilidad de flota.
    if (!this.almacen.tieneStock(pedido.carga)) {
      return {
        id: pedido.id,
        estado: "RECHAZADO",
        motivo: "Rechazado por falta de stock en almacén.",
      };
    }

    if (!this.seguros.esRiesgoAceptable(pedido.valorDeclarado)) {
      return {
        id: pedido.id,
        estado: "RECHAZADO",
        motivo: "Rechazado por límite de seguros superado.",
      };
    }

    const camionDisponible = this.camiones.find(
      (c) => c.estado === "DISPONIBLE"
    );

    if (!camionDisponible) {
      return {
        id: pedido.id,
        estado: "RECHAZADO",
        motivo: "No hay camiones disponibles.",
      };
    }

    camionDisponible.estado = "OCUPADO" as EstadoCamion;

    return {
      id: pedido.id,
      estado: "APROBADO",
      motivo: `Despacho aprobado y asignado al camión ${camionDisponible.id}.`,
      camionAsignado: camionDisponible.id,
    };
  }
}

