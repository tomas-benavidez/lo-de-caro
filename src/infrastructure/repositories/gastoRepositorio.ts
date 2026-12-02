import { SupabaseClient } from '@supabase/supabase-js';
import { supabase as clientePorDefecto } from '../supabase/cliente.ts';
import {
  Gasto,
  NuevoGastoInput,
  EditarGastoInput,
  MetodoPagoGasto,
  DetalleCompraMateriaPrima,
  CategoriaGasto,
} from '../../domain/models/gasto.ts';
import { MateriaPrima, UnidadMedida } from '../../domain/models/materiaPrima.ts';
import {
  calcularNuevoCostoUnitario,
  validarNuevoGasto,
} from '../../domain/services/gastoServicio.ts';
import { obtenerFechaHoyLocal } from '../../domain/utils/fechas.ts';

export interface GastoFila {
  id: string;
  fecha: string;
  concepto: string;
  categoria: string;
  monto: number | string;
  metodo_pago?: string;
  materia_prima_id?: string | null;
  cantidad_comprada?: number | string | null;
  actualizar_costo_unitario?: boolean | null;
  costo_unitario_previo?: number | string | null;
  costo_unitario_nuevo?: number | string | null;
  created_at?: string;
  materias_primas?: {
    nombre?: string;
    unidad_medida?: string;
  } | null;
}

const normalizarMetodoPagoGasto = (valor?: string): MetodoPagoGasto =>
  valor === 'Transferencia' ? 'Transferencia' : 'Efectivo';

/**
 * Convierte un registro nativo de Postgres en la entidad de dominio Gasto.
 */
export function mapearFilaAGasto(fila: GastoFila): Gasto {
  let compraMateriaPrima: DetalleCompraMateriaPrima | undefined;

  if (fila.materia_prima_id && fila.cantidad_comprada !== null && fila.cantidad_comprada !== undefined) {
    compraMateriaPrima = {
      materiaPrimaId: fila.materia_prima_id,
      nombreMateriaPrima: fila.materias_primas?.nombre || fila.concepto,
      cantidadComprada: Number(fila.cantidad_comprada),
      unidadMedida: (fila.materias_primas?.unidad_medida as UnidadMedida) || 'kg',
      actualizarCostoUnitario: Boolean(fila.actualizar_costo_unitario),
      nuevoCostoUnitario:
        fila.costo_unitario_nuevo !== null && fila.costo_unitario_nuevo !== undefined
          ? Number(fila.costo_unitario_nuevo)
          : undefined,
    };
  }

  return {
    id: fila.id,
    fecha: fila.fecha,
    concepto: fila.concepto,
    categoria: fila.categoria as CategoriaGasto,
    monto: Number(fila.monto) || 0,
    metodoPago: normalizarMetodoPagoGasto(fila.metodo_pago),
    compraMateriaPrima,
    fechaCreacion: fila.created_at,
  };
}

function construirGastoFallback(
  id: string,
  fecha: string,
  input: NuevoGastoInput,
  materiaPrimaActual?: MateriaPrima
): Gasto {
  const conceptoLimpio = input.concepto.trim();
  let compraMateriaPrima: DetalleCompraMateriaPrima | undefined;

  if (input.categoria === 'Materia Prima' && input.compraMateriaPrima) {
    const cantidad = Number(input.compraMateriaPrima.cantidadComprada);
    compraMateriaPrima = {
      materiaPrimaId: input.compraMateriaPrima.materiaPrimaId,
      nombreMateriaPrima: materiaPrimaActual?.nombre || conceptoLimpio,
      cantidadComprada: cantidad,
      unidadMedida: materiaPrimaActual?.unidadMedida || 'kg',
      actualizarCostoUnitario: Boolean(input.compraMateriaPrima.actualizarCostoUnitario),
      nuevoCostoUnitario: calcularNuevoCostoUnitario(Number(input.monto), cantidad),
    };
  }

  return {
    id,
    fecha,
    concepto: conceptoLimpio,
    categoria: input.categoria,
    monto: Number(input.monto),
    metodoPago: normalizarMetodoPagoGasto(input.metodoPago),
    compraMateriaPrima,
  };
}

export class GastoRepositorio {
  private cliente: SupabaseClient;

  constructor(clienteInyectado?: SupabaseClient) {
    this.cliente = clienteInyectado || clientePorDefecto;
  }

  /**
   * Lista todos los gastos ordenados por fecha y fecha de creación descendente.
   */
  async listar(): Promise<Gasto[]> {
    const { data, error } = await this.cliente
      .from('gastos')
      .select('*, materias_primas(nombre, unidad_medida)')
      .order('fecha', { ascending: false })
      .order('created_at', { ascending: false });

    if (error) {
      throw new Error(`Error al listar gastos: ${error.message}`);
    }

    return ((data || []) as GastoFila[]).map(mapearFilaAGasto);
  }

  /**
   * Obtiene un gasto por su id con datos de la materia prima vinculada.
   */
  async obtenerPorId(id: string): Promise<Gasto | null> {
    const { data, error } = await this.cliente
      .from('gastos')
      .select('*, materias_primas(nombre, unidad_medida)')
      .eq('id', id)
      .single();

    if (error) {
      if (error.code === 'PGRST116') {
        return null;
      }
      throw new Error(`Error al obtener gasto: ${error.message}`);
    }

    return data ? mapearFilaAGasto(data as GastoFila) : null;
  }

  /**
   * Registra un nuevo gasto de forma atómica en Postgres mediante la RPC `registrar_gasto`.
   */
  async registrarGasto(
    input: NuevoGastoInput,
    materiaPrimaActual?: MateriaPrima
  ): Promise<Gasto> {
    const validacion = validarNuevoGasto(input);
    if (!validacion.valido) {
      throw new Error(validacion.error || 'Datos de gasto inválidos');
    }

    const fechaGasto = input.fecha || obtenerFechaHoyLocal();
    const conceptoLimpio = input.concepto.trim();
    const esCompraMp = input.categoria === 'Materia Prima' && Boolean(input.compraMateriaPrima);

    const { data: gastoId, error } = await this.cliente.rpc('registrar_gasto', {
      p_fecha: fechaGasto,
      p_concepto: conceptoLimpio,
      p_categoria: input.categoria,
      p_monto: Number(input.monto),
      p_metodo_pago: normalizarMetodoPagoGasto(input.metodoPago),
      p_materia_prima_id: esCompraMp ? input.compraMateriaPrima!.materiaPrimaId : null,
      p_cantidad_comprada: esCompraMp ? Number(input.compraMateriaPrima!.cantidadComprada) : null,
      p_actualizar_costo: esCompraMp
        ? Boolean(input.compraMateriaPrima!.actualizarCostoUnitario)
        : false,
    });

    if (error || !gastoId) {
      throw new Error(`Error al registrar gasto: ${error?.message || 'Sin respuesta'}`);
    }

    const gastoCompleto = await this.obtenerPorId(String(gastoId));
    return gastoCompleto || construirGastoFallback(String(gastoId), fechaGasto, input, materiaPrimaActual);
  }

  /**
   * Edita un gasto existente de forma atómica en Postgres mediante la RPC `editar_gasto`.
   */
  async editarGasto(
    id: string,
    input: EditarGastoInput,
    materiaPrimaActual?: MateriaPrima
  ): Promise<Gasto> {
    if (!id) {
      throw new Error('Debe indicar el gasto a editar.');
    }

    const validacion = validarNuevoGasto(input);
    if (!validacion.valido) {
      throw new Error(validacion.error || 'Datos de gasto inválidos');
    }

    const conceptoLimpio = input.concepto.trim();
    const esCompraMp = input.categoria === 'Materia Prima' && Boolean(input.compraMateriaPrima);

    const { data: gastoId, error } = await this.cliente.rpc('editar_gasto', {
      p_gasto_id: id,
      p_fecha: input.fecha || null,
      p_concepto: conceptoLimpio,
      p_categoria: input.categoria,
      p_monto: Number(input.monto),
      p_metodo_pago: normalizarMetodoPagoGasto(input.metodoPago),
      p_materia_prima_id: esCompraMp ? input.compraMateriaPrima!.materiaPrimaId : null,
      p_cantidad_comprada: esCompraMp ? Number(input.compraMateriaPrima!.cantidadComprada) : null,
      p_actualizar_costo: esCompraMp
        ? Boolean(input.compraMateriaPrima!.actualizarCostoUnitario)
        : false,
    });

    if (error || !gastoId) {
      throw new Error(`Error al editar gasto: ${error?.message || 'Sin respuesta'}`);
    }

    const gastoCompleto = await this.obtenerPorId(String(gastoId));
    return (
      gastoCompleto ||
      construirGastoFallback(
        String(gastoId),
        input.fecha || obtenerFechaHoyLocal(),
        input,
        materiaPrimaActual
      )
    );
  }

  /**
   * Elimina un gasto de forma atómica en Postgres mediante la RPC `eliminar_gasto`.
   */
  async eliminarGasto(
    gastoId: string,
    _materiaPrimaActual?: MateriaPrima
  ): Promise<void> {
    if (!gastoId) {
      throw new Error('Debe indicar el gasto a eliminar.');
    }

    const { error } = await this.cliente.rpc('eliminar_gasto', {
      p_gasto_id: gastoId,
    });

    if (error) {
      throw new Error(`Error al eliminar gasto: ${error.message}`);
    }
  }
}

export const gastoRepositorio = new GastoRepositorio();
