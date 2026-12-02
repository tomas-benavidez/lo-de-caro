import { SupabaseClient } from '@supabase/supabase-js';
import { supabase as clientePorDefecto } from '../supabase/cliente.ts';
import {
  LoteProduccion,
  ConsumoSnapshotItem,
  EditarLoteProduccionInput,
} from '../../domain/models/loteProduccion.ts';
import { RecetaIngredienteItem } from '../../domain/models/producto.ts';
import { obtenerFechaHoyLocal } from '../../domain/utils/fechas.ts';

export interface ConsumoSnapshotFila {
  materia_prima_id: string;
  cantidad_por_unidad: number | string;
  cantidad_total: number | string;
}

export interface LoteProduccionFila {
  id: string;
  fecha: string;
  producto_id: string;
  cantidad_elaborada: number | string;
  observaciones: string | null;
  consumos_snapshot?: ConsumoSnapshotFila[] | null;
  created_at?: string;
  productos?: {
    id: string;
    nombre: string;
    categoria: string;
    unidad_venta: string;
  } | null;
}

export interface NuevoLoteProduccionInput {
  productoId: string;
  cantidadElaborada: number;
  fecha?: string; // YYYY-MM-DD
  observaciones?: string;
}

function mapearSnapshot(
  snapshot?: ConsumoSnapshotFila[] | null
): ConsumoSnapshotItem[] | null | undefined {
  if (snapshot === undefined) return undefined;
  if (snapshot === null || !Array.isArray(snapshot)) return null;

  return snapshot.map((item) => ({
    materiaPrimaId: item.materia_prima_id,
    cantidadPorUnidad: Number(item.cantidad_por_unidad || 0),
    cantidadTotal: Number(item.cantidad_total || 0),
  }));
}

/**
 * Convierte un registro de lotes de producción de Postgres al modelo del dominio.
 */
export function mapearFilaALoteProduccion(fila: LoteProduccionFila): LoteProduccion {
  return {
    id: fila.id,
    fecha: fila.fecha,
    productoId: fila.producto_id,
    nombreProducto: fila.productos?.nombre || 'Producto eliminado',
    categoria: fila.productos?.categoria,
    unidadVenta: fila.productos?.unidad_venta || 'u',
    cantidadElaborada: Number(fila.cantidad_elaborada),
    observaciones: fila.observaciones || undefined,
    consumosSnapshot: mapearSnapshot(fila.consumos_snapshot),
    fechaCreacion: fila.created_at,
  };
}

/**
 * Repositorio de infraestructura para la gestión de lotes de producción mediante RPCs atómicas en Supabase.
 */
export class LoteProduccionRepositorio {
  constructor(private cliente: SupabaseClient = clientePorDefecto) {}

  /**
   * Obtiene la lista histórica de lotes elaborados con el detalle del producto asociado.
   */
  async listarLotes(): Promise<LoteProduccion[]> {
    const { data, error } = await this.cliente
      .from('lotes_produccion')
      .select('*, productos(id, nombre, categoria, unidad_venta)')
      .order('fecha', { ascending: false })
      .order('created_at', { ascending: false });

    if (error) {
      throw new Error(`Error al listar lotes de producción: ${error.message}`);
    }

    return ((data || []) as LoteProduccionFila[]).map(mapearFilaALoteProduccion);
  }

  /**
   * Obtiene un lote por su id con la información del producto asociado.
   */
  async obtenerLotePorId(id: string): Promise<LoteProduccion | null> {
    const { data, error } = await this.cliente
      .from('lotes_produccion')
      .select('*, productos(id, nombre, categoria, unidad_venta)')
      .eq('id', id)
      .single();

    if (error) {
      if (error.code === 'PGRST116') {
        return null;
      }
      throw new Error(`Error al obtener lote de producción: ${error.message}`);
    }

    return mapearFilaALoteProduccion(data as LoteProduccionFila);
  }

  /**
   * Registra una tanda de cocina de forma atómica en Postgres mediante la RPC `registrar_produccion`.
   */
  async registrarProduccion(
    input: NuevoLoteProduccionInput,
    _ingredientes: RecetaIngredienteItem[] = []
  ): Promise<LoteProduccion> {
    if (!input.productoId) {
      throw new Error('Debe especificar un producto válido.');
    }

    const cantidadElaborada = Math.round(Number(input.cantidadElaborada) * 10000) / 10000;
    if (!Number.isFinite(cantidadElaborada) || cantidadElaborada <= 0) {
      throw new Error('La cantidad elaborada debe ser mayor a cero.');
    }

    const fechaLote = input.fecha || obtenerFechaHoyLocal();
    const observacionesLote = input.observaciones?.trim() || null;

    const { data: loteId, error } = await this.cliente.rpc('registrar_produccion', {
      p_producto_id: input.productoId,
      p_cantidad: cantidadElaborada,
      p_fecha: fechaLote,
      p_observaciones: observacionesLote,
    });

    if (error || !loteId) {
      throw new Error(`Error al registrar producción: ${error?.message || 'Error desconocido'}`);
    }

    const loteCompleto = await this.obtenerLotePorId(String(loteId));
    if (!loteCompleto) {
      return {
        id: String(loteId),
        fecha: fechaLote,
        productoId: input.productoId,
        nombreProducto: 'Producto elaborado',
        unidadVenta: 'u',
        cantidadElaborada,
        observaciones: observacionesLote || undefined,
      };
    }

    return loteCompleto;
  }

  /**
   * Edita un lote existente de forma atómica en Postgres mediante la RPC `editar_lote`.
   */
  async editarLote(id: string, input: EditarLoteProduccionInput): Promise<LoteProduccion> {
    if (!id) {
      throw new Error('Debe indicar el lote de producción a editar.');
    }
    if (!input.productoId) {
      throw new Error('Debe especificar un producto válido.');
    }

    const cantidadElaborada = Math.round(Number(input.cantidadElaborada) * 10000) / 10000;
    if (!Number.isFinite(cantidadElaborada) || cantidadElaborada <= 0) {
      throw new Error('La cantidad elaborada debe ser mayor a cero.');
    }

    const observacionesLote = input.observaciones?.trim() || null;

    const { data: loteId, error } = await this.cliente.rpc('editar_lote', {
      p_lote_id: id,
      p_producto_id: input.productoId,
      p_cantidad: cantidadElaborada,
      p_fecha: input.fecha || null,
      p_observaciones: observacionesLote,
    });

    if (error || !loteId) {
      throw new Error(`Error al editar lote de producción: ${error?.message || 'Error desconocido'}`);
    }

    const loteCompleto = await this.obtenerLotePorId(String(loteId));
    if (!loteCompleto) {
      return {
        id: String(loteId),
        fecha: input.fecha || obtenerFechaHoyLocal(),
        productoId: input.productoId,
        nombreProducto: 'Producto elaborado',
        unidadVenta: 'u',
        cantidadElaborada,
        observaciones: observacionesLote || undefined,
      };
    }

    return loteCompleto;
  }

  /**
   * Anula y elimina un lote de producción de forma atómica mediante la RPC `eliminar_lote`.
   */
  async eliminarLote(id: string): Promise<void> {
    if (!id) {
      throw new Error('Debe indicar el lote de producción a anular.');
    }

    const { error } = await this.cliente.rpc('eliminar_lote', {
      p_lote_id: id,
    });

    if (error) {
      throw new Error(error.message);
    }
  }
}

export const loteProduccionRepositorio = new LoteProduccionRepositorio();
