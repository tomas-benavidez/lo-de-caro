import { SupabaseClient } from '@supabase/supabase-js';
import { supabase as clientePorDefecto } from '../supabase/cliente.ts';
import {
  Producto,
  CategoriaProducto,
  UnidadVenta,
  RecetaIngredienteItem,
  AjusteStockProductoInput,
} from '../../domain/models/producto.ts';
import { UnidadMedida } from '../../domain/models/materiaPrima.ts';
import { validarDatosAjusteStock } from '../../domain/services/produccionServicio.ts';

export interface RecetaIngredienteFilaConMateriaPrima {
  id: string;
  producto_id: string;
  materia_prima_id: string;
  cantidad: number | string;
  created_at?: string;
  materias_primas?: {
    id: string;
    nombre: string;
    unidad_medida: string;
    costo_unitario: number | string;
    stock_actual?: number | string;
    stock_minimo?: number | string;
  } | null;
}

export interface ProductoFila {
  id: string;
  nombre: string;
  categoria: string;
  unidad_venta: string;
  precio_lista: number | string;
  stock_actual: number | string;
  stock_minimo: number | string;
  activo: boolean;
  created_at?: string;
  updated_at?: string;
  receta_ingredientes?: RecetaIngredienteFilaConMateriaPrima[];
}

export interface NuevoProductoInput {
  nombre: string;
  categoria: CategoriaProducto;
  unidadVenta: UnidadVenta;
  precioLista: number;
  stockActual?: number;
  stockMinimo?: number;
  activo?: boolean;
}

export interface NuevoIngredienteRecetaInput {
  materiaPrimaId: string;
  cantidad: number;
}

/**
 * Consolida la lista de ingredientes sumando cantidades duplicadas del mismo insumo (RF-05)
 * y filtrando cantidades no válidas con precisión de 4 decimales.
 */
export function consolidarIngredientes(
  ingredientes: NuevoIngredienteRecetaInput[]
): NuevoIngredienteRecetaInput[] {
  const mapa = new Map<string, number>();
  for (const item of ingredientes) {
    const cant = Number(item.cantidad);
    if (cant > 0 && item.materiaPrimaId) {
      const actual = mapa.get(item.materiaPrimaId) || 0;
      mapa.set(item.materiaPrimaId, actual + cant);
    }
  }

  return Array.from(mapa.entries()).map(([materiaPrimaId, cantidad]) => ({
    materiaPrimaId,
    cantidad: Math.round(cantidad * 10000) / 10000,
  }));
}

/**
 * Convierte un registro relacional de productos y recetas de Postgres a la entidad de dominio.
 */
export function mapearFilaAProducto(fila: ProductoFila): Producto {
  const ingredientes: RecetaIngredienteItem[] = (fila.receta_ingredientes || []).map((ri) => ({
    id: ri.id,
    materiaPrimaId: ri.materia_prima_id,
    nombreMateriaPrima: ri.materias_primas?.nombre || 'Insumo desconocido',
    cantidad: Number(ri.cantidad),
    unidadMedida: (ri.materias_primas?.unidad_medida as UnidadMedida) || 'u',
    costoUnitario: Number(ri.materias_primas?.costo_unitario || 0),
  }));

  return {
    id: fila.id,
    nombre: fila.nombre,
    categoria: fila.categoria as CategoriaProducto,
    unidadVenta: fila.unidad_venta as UnidadVenta,
    precioLista: Number(fila.precio_lista),
    stockActual: Number(fila.stock_actual),
    stockMinimo: Number(fila.stock_minimo),
    activo: fila.activo ?? true,
    ingredientes,
    fechaCreacion: fila.created_at,
    fechaActualizacion: fila.updated_at,
  };
}

/**
 * Convierte un input del dominio de producto a formato snake_case de Postgres.
 */
export function mapearProductoAFila(
  producto: NuevoProductoInput
): Omit<ProductoFila, 'id' | 'created_at' | 'updated_at' | 'receta_ingredientes'> {
  return {
    nombre: producto.nombre.trim(),
    categoria: producto.categoria.trim(),
    unidad_venta: producto.unidadVenta,
    precio_lista: producto.precioLista,
    stock_actual: producto.stockActual ?? 0,
    stock_minimo: producto.stockMinimo ?? 5,
    activo: producto.activo ?? true,
  };
}

/**
 * Repositorio de infraestructura para productos y recetas sobre Supabase.
 */
export class ProductoRepositorio {
  constructor(private cliente: SupabaseClient = clientePorDefecto) {}

  /**
   * Obtiene todos los productos activos con sus recetas completas (ingredientes y materias primas).
   */
  async listar(): Promise<Producto[]> {
    const { data, error } = await this.cliente
      .from('productos')
      .select('*, receta_ingredientes(*, materias_primas(*))')
      .eq('activo', true)
      .order('nombre', { ascending: true });

    if (error) {
      throw new Error(`Error al listar productos y recetas: ${error.message}`);
    }

    return ((data || []) as ProductoFila[]).map(mapearFilaAProducto);
  }

  /**
   * Obtiene un producto por su id con su receta completa.
   */
  async obtenerPorId(id: string): Promise<Producto | null> {
    const { data, error } = await this.cliente
      .from('productos')
      .select('*, receta_ingredientes(*, materias_primas(*))')
      .eq('id', id)
      .single();

    if (error) {
      if (error.code === 'PGRST116') {
        return null;
      }
      throw new Error(`Error al obtener producto: ${error.message}`);
    }

    return mapearFilaAProducto(data as ProductoFila);
  }

  /**
   * Crea un nuevo producto y sus ingredientes de forma atómica mediante `guardar_receta`.
   */
  async crear(
    producto: NuevoProductoInput,
    ingredientes: NuevoIngredienteRecetaInput[] = []
  ): Promise<Producto> {
    const ingredientesConsolidados = consolidarIngredientes(ingredientes);

    const { data: productoId, error } = await this.cliente.rpc('guardar_receta', {
      p_producto_id: null,
      p_nombre: producto.nombre.trim(),
      p_categoria: producto.categoria.trim(),
      p_unidad_venta: producto.unidadVenta,
      p_precio_lista: producto.precioLista,
      p_stock_minimo: producto.stockMinimo ?? 5,
      p_stock_actual: producto.stockActual ?? 0,
      p_activo: producto.activo ?? true,
      p_ingredientes: ingredientesConsolidados.map((item) => ({
        materia_prima_id: item.materiaPrimaId,
        cantidad: item.cantidad,
      })),
    });

    if (error || !productoId) {
      throw new Error(`Error al crear producto: ${error?.message || 'Error desconocido'}`);
    }

    const productoCompleto = await this.obtenerPorId(String(productoId));
    if (!productoCompleto) {
      throw new Error('No se pudo recuperar el producto recién creado.');
    }

    return productoCompleto;
  }

  /**
   * Actualiza un producto y su receta mediante `guardar_receta`, pasando `p_stock_actual: null`
   * para preservar el stock concurrente en freezer.
   */
  async actualizar(
    id: string,
    producto: Partial<NuevoProductoInput>,
    ingredientes?: NuevoIngredienteRecetaInput[]
  ): Promise<Producto> {
    const requiereLecturaPrevia =
      producto.nombre === undefined ||
      producto.categoria === undefined ||
      producto.unidadVenta === undefined ||
      producto.precioLista === undefined ||
      producto.stockMinimo === undefined ||
      ingredientes === undefined;

    let actual: Producto | null = null;
    if (requiereLecturaPrevia) {
      actual = await this.obtenerPorId(id);
      if (!actual) {
        throw new Error('El producto a editar no existe.');
      }
    }

    const ingredientesEfectivos =
      ingredientes !== undefined
        ? consolidarIngredientes(ingredientes)
        : consolidarIngredientes(
            (actual?.ingredientes || []).map((i) => ({
              materiaPrimaId: i.materiaPrimaId,
              cantidad: i.cantidad,
            }))
          );

    const { data: productoId, error } = await this.cliente.rpc('guardar_receta', {
      p_producto_id: id,
      p_nombre: (producto.nombre ?? actual!.nombre).trim(),
      p_categoria: (producto.categoria ?? actual!.categoria).trim(),
      p_unidad_venta: producto.unidadVenta ?? actual!.unidadVenta,
      p_precio_lista: producto.precioLista ?? actual!.precioLista,
      p_stock_minimo: producto.stockMinimo ?? actual!.stockMinimo,
      p_stock_actual: null,
      p_activo: producto.activo ?? actual?.activo ?? true,
      p_ingredientes: ingredientesEfectivos.map((item) => ({
        materia_prima_id: item.materiaPrimaId,
        cantidad: item.cantidad,
      })),
    });

    if (error || !productoId) {
      throw new Error(`Error al actualizar producto: ${error?.message || 'Error desconocido'}`);
    }

    const productoCompleto = await this.obtenerPorId(String(productoId));
    if (!productoCompleto) {
      throw new Error('No se pudo recuperar el producto actualizado.');
    }

    return productoCompleto;
  }

  /**
   * Realiza un ajuste manual del stock físico del producto en freezer (SPEC-003.1).
   * No modifica materias primas ya que los insumos fueron consumidos al cocinarse el lote.
   */
  async ajustarStock(id: string, input: AjusteStockProductoInput): Promise<Producto> {
    if (!id || typeof id !== 'string' || id.trim() === '') {
      throw new Error('Debe especificar un producto válido.');
    }

    if (!input || typeof input !== 'object') {
      throw new Error('Debe especificar los datos del ajuste.');
    }

    const validacion = validarDatosAjusteStock(input.nuevoStock, input.motivo);
    if (!validacion.valido || validacion.nuevoStockNormalizado === undefined) {
      throw new Error(validacion.error || 'Datos de ajuste inválidos.');
    }

    const nuevoStock = validacion.nuevoStockNormalizado;

    const { error: errorUpdate } = await this.cliente
      .from('productos')
      .update({
        stock_actual: nuevoStock,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id);

    if (errorUpdate) {
      throw new Error(`Error al ajustar stock del producto: ${errorUpdate.message}`);
    }

    const productoCompleto = await this.obtenerPorId(id);
    if (!productoCompleto) {
      throw new Error('No se pudo recuperar el producto tras el ajuste.');
    }

    return productoCompleto;
  }

  /**
   * Elimina un producto por su id. Sus ingredientes se eliminan en cascada.
   */
  async eliminar(id: string): Promise<void> {
    const { error } = await this.cliente
      .from('productos')
      .delete()
      .eq('id', id);

    if (error) {
      if (error.code === '23503' || (typeof error.message === 'string' && error.message.includes('23503'))) {
        throw new Error('No se puede eliminar el producto porque tiene ventas o lotes de producción asociados.');
      }
      throw new Error(`Error al eliminar producto: ${error.message}`);
    }
  }
}

export const productoRepositorio = new ProductoRepositorio();
