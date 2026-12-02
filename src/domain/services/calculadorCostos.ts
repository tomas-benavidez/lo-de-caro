import { RecetaIngredienteItem, EstadoMargen } from '../models/producto.ts';
import { UnidadMedida } from '../models/materiaPrima.ts';

const FACTORES_CONVERSION: Partial<Record<UnidadMedida, Partial<Record<UnidadMedida, number>>>> = {
  kg: { kg: 1, g: 1000 },
  g: { g: 1, kg: 0.001 },
  l: { l: 1, ml: 1000 },
  ml: { ml: 1, l: 0.001 },
  u: { u: 1 },
};

/**
 * Retorna el factor multiplicador para convertir una cantidad desde `origen` hacia `destino`,
 * o `null` si las unidades pertenecen a familias incompatibles.
 */
export function obtenerFactorConversion(
  origen: UnidadMedida,
  destino: UnidadMedida
): number | null {
  return FACTORES_CONVERSION[origen]?.[destino] ?? null;
}

/**
 * Indica si dos unidades de medida son convertibles entre sí (ej: kg <-> g, l <-> ml).
 */
export function sonUnidadesCompatibles(a: UnidadMedida, b: UnidadMedida): boolean {
  return obtenerFactorConversion(a, b) !== null;
}

/**
 * Calcula el costo total de elaboración de 1 unidad de venta sumando sus ingredientes
 * y el gasto fijo configurable por porción.
 */
export function calcularCostoReceta(
  ingredientes: RecetaIngredienteItem[],
  gastoFijoPorcion: number = 0
): number {
  if (!ingredientes || ingredientes.length === 0) {
    return 0;
  }
  const totalIngredientes = ingredientes.reduce((acumulado, item) => {
    return acumulado + item.cantidad * item.costoUnitario;
  }, 0);
  const total = totalIngredientes + Math.max(0, gastoFijoPorcion);
  return Math.round(total * 100) / 100;
}

/**
 * Calcula el margen de ganancia en pesos y en porcentaje sobre el precio de lista.
 */
export function calcularMargenGanancia(
  precioLista: number,
  costoProduccion: number
): { margenPesos: number; margenPorcentaje: number } {
  const margenPesos = precioLista - costoProduccion;
  const margenPorcentaje = precioLista > 0 ? (margenPesos / precioLista) * 100 : 0;

  return {
    margenPesos: Math.round(margenPesos * 100) / 100,
    margenPorcentaje: Math.round(margenPorcentaje * 10) / 10,
  };
}

/**
 * Clasifica el margen de ganancia en base al porcentaje, monto en pesos y contexto de receta:
 * - NEUTRO: cuando el producto no tiene costo ni precio definido (pantalla inicial)
 * - SIN_RECETA: cuando tiene precio de lista pero costo 0 por no tener ingredientes cargados
 * - PERDIDA: cuando el costo de producción supera o iguala al precio de lista
 * - ADVERTENCIA: cuando el margen es positivo pero menor al 30%
 * - SALUDABLE: cuando el margen es mayor o igual al 30%
 *
 * Permite además evaluar opcionalmente el impacto de un gastoFijoPorcion si no fue incorporado previamente.
 */
export function clasificarMargen(
  margenPorcentaje: number,
  margenPesos: number,
  costoProduccion?: number,
  precioLista?: number,
  gastoFijoPorcion: number = 0
): EstadoMargen {
  // Si el costo es 0 pero tiene precio de venta, la receta no está costeda aún
  if (costoProduccion === 0 && precioLista !== undefined && precioLista > 0) {
    return 'SIN_RECETA';
  }

  // Estado neutro cuando ambos valores son 0 (formulario vacío o receta en blanco)
  if (
    (costoProduccion === 0 && (precioLista === 0 || precioLista === undefined)) ||
    (margenPesos === 0 && margenPorcentaje === 0 && (precioLista === 0 || precioLista === undefined))
  ) {
    return 'NEUTRO';
  }

  // Si se pasa gastoFijoPorcion adicional y contamos con precioLista y costoProduccion
  let pesosEfectivos = margenPesos;
  let porcentajeEfectivo = margenPorcentaje;

  if (
    gastoFijoPorcion > 0 &&
    precioLista !== undefined &&
    precioLista > 0 &&
    costoProduccion !== undefined
  ) {
    pesosEfectivos = precioLista - (costoProduccion + gastoFijoPorcion);
    porcentajeEfectivo = (pesosEfectivos / precioLista) * 100;
  }

  if (pesosEfectivos <= 0 || porcentajeEfectivo <= 0) {
    return 'PERDIDA';
  }
  if (porcentajeEfectivo < 30) {
    return 'ADVERTENCIA';
  }
  return 'SALUDABLE';
}

/**
 * Evalúa si el stock actual requiere reposición según el umbral mínimo.
 */
export function evaluarEstadoStock(
  stockActual: number,
  stockMinimo: number
): 'OK' | 'REPONER' {
  return stockActual <= stockMinimo ? 'REPONER' : 'OK';
}

