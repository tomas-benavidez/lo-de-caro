import { SupabaseClient } from '@supabase/supabase-js';
import { supabase as defaultClient } from '../supabase/cliente.ts';
import {
  Cliente,
  NuevoClienteInput,
  RegistroPagoClienteInput,
} from '../../domain/models/cliente.ts';
import { obtenerFechaHoyLocal } from '../../domain/utils/fechas.ts';

export interface ClienteFila {
  id: string;
  nombre_apellido: string;
  telefono: string | null;
  saldo_pendiente: number | null;
  created_at?: string;
}

/**
 * Mapea una fila de la base de datos Postgres a la entidad de dominio Cliente.
 */
export const mapearFilaACliente = (fila: ClienteFila): Cliente => {
  return {
    id: fila.id,
    nombreApellido: fila.nombre_apellido,
    telefono: fila.telefono,
    saldoPendiente: Number(fila.saldo_pendiente || 0),
    fechaCreacion: fila.created_at,
  };
};

export class ClienteRepositorio {
  private cliente: SupabaseClient;

  constructor(clienteSupabase?: SupabaseClient) {
    this.cliente = clienteSupabase || defaultClient;
  }

  /**
   * Obtiene la lista de todos los clientes ordenados alfabéticamente.
   */
  async listar(): Promise<Cliente[]> {
    const { data, error } = await this.cliente
      .from('clientes')
      .select('*')
      .order('nombre_apellido', { ascending: true });

    if (error) {
      throw new Error(`Error al listar clientes: ${error.message}`);
    }

    return ((data || []) as ClienteFila[]).map(mapearFilaACliente);
  }

  /**
   * Obtiene un cliente por su ID.
   */
  async obtenerPorId(id: string): Promise<Cliente | null> {
    const { data, error } = await this.cliente
      .from('clientes')
      .select('*')
      .eq('id', id)
      .single();

    if (error) {
      if (error.code === 'PGRST116') {
        return null;
      }
      throw new Error(`Error al obtener cliente: ${error.message}`);
    }

    return data ? mapearFilaACliente(data as ClienteFila) : null;
  }

  /**
   * Registra un nuevo cliente con saldo inicial en cero.
   */
  async crear(input: NuevoClienteInput): Promise<Cliente> {
    const nombreLimpio = input.nombreApellido?.trim();
    if (!nombreLimpio) {
      throw new Error('El nombre y apellido del cliente es obligatorio.');
    }

    const { data, error } = await this.cliente
      .from('clientes')
      .insert({
        nombre_apellido: nombreLimpio,
        telefono: input.telefono?.trim() || null,
        saldo_pendiente: 0,
      })
      .select('*')
      .single();

    if (error || !data) {
      throw new Error(`Error al crear cliente: ${error?.message || 'Error desconocido'}`);
    }

    return mapearFilaACliente(data as ClienteFila);
  }

  /**
   * Registra el pago o amortización de deuda delegando de forma atómica a `cobrar_deuda_cliente`.
   */
  async registrarPagoDeuda(input: RegistroPagoClienteInput): Promise<Cliente> {
    const montoLimpio = Math.round(Number(input.monto) * 100) / 100;
    if (!Number.isFinite(montoLimpio) || montoLimpio <= 0) {
      throw new Error('El monto a abonar debe ser mayor a cero.');
    }

    const { error } = await this.cliente.rpc('cobrar_deuda_cliente', {
      p_cliente_id: input.clienteId,
      p_monto: montoLimpio,
      p_metodo_pago: input.metodoPago === 'Transferencia' ? 'Transferencia' : 'Efectivo',
      p_fecha: input.fecha || obtenerFechaHoyLocal(),
      p_observaciones: input.observaciones?.trim() || null,
    });

    if (error) {
      throw new Error(`Error al registrar cobro de deuda: ${error.message}`);
    }

    const actualizado = await this.obtenerPorId(input.clienteId);
    if (!actualizado) {
      throw new Error('No se pudo recuperar el cliente tras registrar el cobro.');
    }

    return actualizado;
  }

  /**
   * Actualiza los datos de un cliente existente (nombre y teléfono).
   */
  async actualizar(id: string, input: NuevoClienteInput): Promise<Cliente> {
    const nombreLimpio = input.nombreApellido?.trim();
    if (!nombreLimpio) {
      throw new Error('El nombre y apellido del cliente es obligatorio.');
    }

    const { data, error } = await this.cliente
      .from('clientes')
      .update({
        nombre_apellido: nombreLimpio,
        telefono: input.telefono?.trim() || null,
      })
      .eq('id', id)
      .select('*')
      .single();

    if (error || !data) {
      throw new Error(`Error al actualizar cliente: ${error?.message || 'Error desconocido'}`);
    }

    return mapearFilaACliente(data as ClienteFila);
  }

  /**
   * Elimina un cliente por su ID, bloqueando la baja si tiene saldo pendiente de cobro.
   */
  async eliminar(id: string): Promise<void> {
    const { data: clienteData, error: errorFetch } = await this.cliente
      .from('clientes')
      .select('id, saldo_pendiente')
      .eq('id', id)
      .single();

    if (errorFetch) {
      if (errorFetch.code === 'PGRST116') {
        throw new Error('El cliente no existe o ya fue eliminado.');
      }
      throw new Error(`Error al verificar saldo del cliente: ${errorFetch.message}`);
    }

    const saldoPendiente = Number((clienteData as Pick<ClienteFila, 'id' | 'saldo_pendiente'>)?.saldo_pendiente || 0);
    if (saldoPendiente > 0) {
      throw new Error(
        `No se puede eliminar el cliente porque tiene un saldo pendiente de $${saldoPendiente.toFixed(2)}. Cobrá o anulá la deuda primero.`
      );
    }

    const { error } = await this.cliente
      .from('clientes')
      .delete()
      .eq('id', id);

    if (error) {
      throw new Error(`Error al eliminar cliente: ${error.message}`);
    }
  }
}

export const clienteRepositorio = new ClienteRepositorio();
