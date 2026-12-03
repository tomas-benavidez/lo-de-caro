import { UnidadMedida } from './materiaPrima.ts';

export const CATEGORIAS_PRODUCTO_BASE = [
  'Pastas Rellenas',
  'Pastas Lisas',
  'Empanadas',
  'Tartas',
  'Salsas',
  'Especiales / Eventos',
] as const;

export type CategoriaProducto = string;

export const UNIDADES_VENTA = [
  'Porcion',
  'Docena',
  'Media Docena',
  'Kilo',
  'Unidad',
  'Bandeja',
  'Caja',
] as const;

export type UnidadVenta = (typeof UNIDADES_VENTA)[number];

export function formatearUnidadVenta(unidad: UnidadVenta): string {
  return unidad === 'Porcion' ? 'Porción' : unidad;
}

export type ModoRendimientoTanda = 'directo' | 'porPiezas';

export interface IngredienteTandaInput {
  materiaPrimaId: string;
  cantidadUsada: number;
  unidadCaptura: UnidadMedida;
  unidadBase: UnidadMedida;
}

export interface ResultadoIngredienteProrrateado {
  materiaPrimaId: string;
  cantidadPorUnidad: number;
  cantidadExacta: number;
  unidadBase: UnidadMedida;
  subPrecision: boolean;
}

export type EstadoMargen =
  | 'SALUDABLE'
  | 'ADVERTENCIA'
  | 'PERDIDA'
  | 'SIN_RECETA'
  | 'NEUTRO';

export interface RecetaIngredienteItem {
  id?: string;
  materiaPrimaId: string;
  nombreMateriaPrima: string;
  cantidad: number; // Cantidad requerida para 1 unidad de venta
  unidadMedida: UnidadMedida;
  costoUnitario: number;
}

export interface Producto {
  id: string;
  nombre: string;
  categoria: CategoriaProducto;
  unidadVenta: UnidadVenta;
  precioLista: number;
  stockActual: number; // Unidades terminadas listas en freezer
  stockMinimo: number;
  ingredientes: RecetaIngredienteItem[];
  activo: boolean;
  fechaCreacion?: string;
  fechaActualizacion?: string;
}

export type MotivoAjusteStock =
  | 'Consumo personal'
  | 'Regalo / Degustación'
  | 'Merma / Rotura'
  | 'Ajuste de inventario';

export interface AjusteStockProductoInput {
  nuevoStock: number;
  motivo: MotivoAjusteStock;
  observaciones?: string;
}

