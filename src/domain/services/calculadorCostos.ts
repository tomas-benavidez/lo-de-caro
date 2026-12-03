import {
  RecetaIngredienteItem,
  EstadoMargen,
  ModoRendimientoTanda,
  IngredienteTandaInput,
  ResultadoIngredienteProrrateado,
} from '../models/producto.ts';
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
 * Retorna la lista de unidades de medida compatibles con la unidad base indicada.
 */
export function obtenerUnidadesCompatibles(unidadBase: UnidadMedida): UnidadMedida[] {
  if (unidadBase === 'kg' || unidadBase === 'g') {
    return ['kg', 'g'];
  }
  if (unidadBase === 'l' || unidadBase === 'ml') {
    return ['l', 'ml'];
  }
  return ['u'];
}

/**
 * Convierte una cantidad positiva desde `origen` hacia `destino` redondeando a 4 decimales,
 * o retorna `null` si la cantidad es inválida o las unidades son incompatibles.
 */
export function convertirCantidadUnidad(
  cantidad: number,
  origen: UnidadMedida,
  destino: UnidadMedida
): number | null {
  if (!Number.isFinite(cantidad) || cantidad <= 0) {
    return null;
  }
  const factor = obtenerFactorConversion(origen, destino);
  if (factor === null) {
    return null;
  }
  return Math.round(cantidad * factor * 10000) / 10000;
}

/**
 * Calcula el rendimiento efectivo en unidades de venta para una tanda de producción.
 */
export function calcularRendimientoEfectivo(
  modo: ModoRendimientoTanda,
  cantidadRendida: number,
  piezasPorUnidadVenta?: number
): number | null {
  if (!Number.isFinite(cantidadRendida) || cantidadRendida <= 0) {
    return null;
  }
  if (modo === 'directo') {
    return cantidadRendida;
  }
  if (
    modo === 'porPiezas' &&
    piezasPorUnidadVenta !== undefined &&
    Number.isFinite(piezasPorUnidadVenta) &&
    piezasPorUnidadVenta > 0
  ) {
    return cantidadRendida / piezasPorUnidadVenta;
  }
  return null;
}

/**
 * Consolida ingredientes usados en una tanda (en su unidad base, respetando orden de aparición)
 * y prorratea cada total por el rendimiento efectivo en unidades de venta.
 */
export function prorratearIngredientesPorTanda(
  ingredientesTanda: IngredienteTandaInput[],
  rendimientoEfectivo: number
): ResultadoIngredienteProrrateado[] {
  if (!Number.isFinite(rendimientoEfectivo) || rendimientoEfectivo <= 0) {
    return [];
  }

  const acumulados = new Map<string, { totalBase: number; unidadBase: UnidadMedida }>();

  for (const item of ingredientesTanda) {
    if (!item.materiaPrimaId || !Number.isFinite(item.cantidadUsada) || item.cantidadUsada <= 0) {
      continue;
    }

    const existente = acumulados.get(item.materiaPrimaId);
    const unidadObjetivo = existente ? existente.unidadBase : item.unidadBase;
    const factor = obtenerFactorConversion(item.unidadCaptura, unidadObjetivo);
    if (factor === null) {
      continue;
    }

    const cantidadEnBase = item.cantidadUsada * factor;
    if (existente) {
      existente.totalBase += cantidadEnBase;
    } else {
      acumulados.set(item.materiaPrimaId, {
        totalBase: cantidadEnBase,
        unidadBase: unidadObjetivo,
      });
    }
  }

  return Array.from(acumulados.entries()).map(([materiaPrimaId, { totalBase, unidadBase }]) => {
    const cantidadExacta = totalBase / rendimientoEfectivo;
    const cantidadPorUnidad = Math.round(cantidadExacta * 10000) / 10000;
    return {
      materiaPrimaId,
      cantidadPorUnidad,
      cantidadExacta,
      unidadBase,
      subPrecision: cantidadExacta > 0 && cantidadPorUnidad === 0,
    };
  });
}

/**
 * Escala las cantidades de una lista de ingredientes por un factor multiplicador,
 * redondeando a 4 decimales. Si el factor es inválido, retorna una copia superficial intacta.
 */
export function escalarIngredientes<T extends { cantidad: number }>(
  ingredientes: T[],
  factor: number
): T[] {
  if (!Number.isFinite(factor) || factor <= 0) {
    return ingredientes.map((item) => ({ ...item }));
  }
  return ingredientes.map((item) => ({
    ...item,
    cantidad: Math.round(item.cantidad * factor * 10000) / 10000,
  }));
}

function formatearDecimalSinCeros(valor: number, maxDecimales: number): string {
  return Number(valor.toFixed(maxDecimales)).toString();
}

/**
 * Formatea una cantidad en su unidad base recortando ceros innecesarios (hasta 4 decimales)
 * y agregando equivalencia en gramos o mililitros cuando es menor a 1 kg o 1 l.
 */
export function formatearCantidadLegible(
  cantidad: number,
  unidadBase: UnidadMedida
): string {
  if (!Number.isFinite(cantidad)) {
    return `0 ${unidadBase}`;
  }
  const redondeada = Math.round(cantidad * 10000) / 10000 || 0;
  const num = formatearDecimalSinCeros(redondeada, 4);

  if (unidadBase === 'kg' && redondeada > 0 && redondeada < 1) {
    const gramos = formatearDecimalSinCeros(Math.round(redondeada * 10000) / 10, 1);
    return `${num} kg (${gramos} g)`;
  }
  if (unidadBase === 'l' && redondeada > 0 && redondeada < 1) {
    const ml = formatearDecimalSinCeros(Math.round(redondeada * 10000) / 10, 1);
    return `${num} l (${ml} ml)`;
  }
  return `${num} ${unidadBase}`;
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

