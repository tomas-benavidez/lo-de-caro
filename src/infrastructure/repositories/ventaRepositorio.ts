import { SupabaseClient } from '@supabase/supabase-js';
import { supabase as defaultClient } from '../supabase/cliente.ts';
import {
  Venta,
  VentaItem,
  NuevaVentaInput,
  EditarVentaInput,
  EstadoCobranza,
  MetodoPago,
} from '../../domain/models/venta.ts';
import {
  PagoCliente,
  RegistroPagoClienteInput,
  EditarPagoClienteInput,
} from '../../domain/models/cliente.ts';
import { Producto } from '../../domain/models/producto.ts';
import {
  calcularTotalVenta,
  validarDatosNuevaVenta,
} from '../../domain/services/ventaServicio.ts';
import { obtenerFechaHoyLocal } from '../../domain/utils/fechas.ts';

const PREFIJO_STORAGE_METODO_PAGO = 'lo_de_caro_metodo_pago_';

export interface VentaItemFila {
  id?: string;
  venta_id?: string;
  producto_id: string;
  cantidad: number | string;
  precio_unitario: number | string;
  subtotal: number | string;
  productos?: {
    nombre?: string;
    unidad_venta?: string;
  } | null;
}

export interface VentaFila {
  id: string;
  fecha: string;
  cliente_id: string | null;
  total: number | string;
  estado_pago: string;
  metodo_pago?: string;
  es_cuenta_corriente?: boolean;
  created_at?: string;
  clientes?: {
    nombre_apellido?: string;
  } | null;
  venta_items?: VentaItemFila[];
}

export interface PagoClienteFila {
  id: string;
  cliente_id: string | null;
  fecha: string;
  monto: number | string;
  metodo_pago: string;
  observaciones?: string | null;
  created_at?: string;
  clientes?: {
    nombre_apellido?: string;
  } | null;
}

export interface ResultadoCobroDeuda {
  pagoId: string;
  saldoPendiente: number;
  ventasSaldadasIds: string[];
}

export interface ResultadoEdicionPago {
  pagoId: string;
  clienteId: string | null;
  saldoPendiente: number;
  ventasSaldadasIds: string[];
  ventasReabiertasIds: string[];
}

export interface ResultadoEliminacionPago {
  pagoId: string;
  clienteId: string | null;
  saldoPendiente: number;
  ventasReabiertasIds: string[];
}

interface CobroDeudaRpcRespuesta {
  pago_id: string;
  saldo_pendiente: number | string;
  ventas_saldadas_ids?: string[];
}

interface EdicionPagoRpcRespuesta {
  pago_id: string;
  cliente_id: string | null;
  saldo_pendiente: number | string;
  ventas_saldadas_ids?: string[];
  ventas_reabiertas_ids?: string[];
}

interface EliminacionPagoRpcRespuesta {
  pago_id: string;
  cliente_id: string | null;
  saldo_pendiente: number | string;
  ventas_reabiertas_ids?: string[];
}

/**
 * Mapea el estado de Postgres ('Pagado', 'Pendiente', 'Regalo') al dominio.
 */
export const mapearEstadoCobranza = (estadoDb: string): EstadoCobranza => {
  if (estadoDb === 'Pagado') return 'Cobrado';
  if (estadoDb === 'Regalo') return 'Regalo';
  return 'Pendiente';
};

/**
 * Mapea el estado del dominio ('Cobrado', 'Pendiente', 'Regalo') al enum de Postgres.
 */
export const mapearEstadoADb = (estado: EstadoCobranza): 'Pagado' | 'Pendiente' | 'Regalo' => {
  if (estado === 'Cobrado') return 'Pagado';
  if (estado === 'Regalo') return 'Regalo';
  return 'Pendiente';
};

const normalizarMetodoPago = (valor?: string): MetodoPago =>
  valor === 'Transferencia' ? 'Transferencia' : 'Efectivo';

/**
 * Mapea una fila con joins a la entidad Venta de dominio.
 */
export const mapearFilaAVenta = (fila: VentaFila): Venta => {
  const items: VentaItem[] = (fila.venta_items || []).map((vi) => ({
    id: vi.id,
    ventaId: vi.venta_id || fila.id,
    productoId: vi.producto_id,
    nombreProducto: vi.productos?.nombre || 'Producto',
    cantidad: Number(vi.cantidad || 0),
    precioUnitario: Number(vi.precio_unitario || 0),
    subtotal: Number(vi.subtotal || 0),
    unidadVenta: vi.productos?.unidad_venta,
  }));

  return {
    id: fila.id,
    fecha: fila.fecha,
    clienteId: fila.cliente_id,
    nombreCliente: fila.clientes?.nombre_apellido || 'Cliente Mostrador',
    total: Number(fila.total || 0),
    estadoPago: mapearEstadoCobranza(fila.estado_pago),
    metodoPago: normalizarMetodoPago(fila.metodo_pago),
    esCuentaCorriente: fila.es_cuenta_corriente ?? fila.estado_pago === 'Pendiente',
    items,
    fechaCreacion: fila.created_at,
  };
};

/**
 * Mapea una fila de `pagos_clientes` a la entidad PagoCliente de dominio.
 */
export const mapearFilaAPagoCliente = (fila: PagoClienteFila): PagoCliente => ({
  id: fila.id,
  clienteId: fila.cliente_id,
  nombreCliente: fila.clientes?.nombre_apellido || undefined,
  fecha: fila.fecha,
  monto: Number(fila.monto || 0),
  metodoPago: normalizarMetodoPago(fila.metodo_pago),
  observaciones: fila.observaciones || undefined,
  fechaCreacion: fila.created_at,
});

function construirVentaDesdeInput(
  id: string,
  fecha: string,
  input: NuevaVentaInput,
  productosReferencia: Producto[]
): Venta {
  const mapaProductos = new Map<string, Producto>(
    productosReferencia.map((p) => [p.id, p])
  );

  const itemsProcesados = input.items.map((it) => {
    const prod = mapaProductos.get(it.productoId);
    const precioUnitario =
      it.precioUnitario !== undefined ? it.precioUnitario : prod?.precioLista ?? 0;
    return {
      ventaId: id,
      productoId: it.productoId,
      nombreProducto: prod?.nombre || 'Producto',
      cantidad: it.cantidad,
      precioUnitario,
      subtotal: Math.round(it.cantidad * precioUnitario * 100) / 100,
      unidadVenta: prod?.unidadVenta,
    };
  });

  const totalVenta = calcularTotalVenta(
    itemsProcesados.map((it) => ({
      cantidad: it.cantidad,
      precioUnitario: it.precioUnitario,
    })),
    input.estadoPago
  );

  return {
    id,
    fecha,
    clienteId: input.clienteId || null,
    nombreCliente: input.clienteId ? 'Cliente' : 'Cliente Mostrador',
    total: totalVenta,
    estadoPago: input.estadoPago,
    metodoPago: normalizarMetodoPago(input.metodoPago),
    esCuentaCorriente: input.estadoPago === 'Pendiente',
    items: itemsProcesados,
  };
}

export class VentaRepositorio {
  private cliente: SupabaseClient;

  constructor(clienteSupabase?: SupabaseClient) {
    this.cliente = clienteSupabase || defaultClient;
  }

  private async migrarMetodosPagoLegados(): Promise<void> {
    try {
      if (typeof localStorage === 'undefined' || typeof localStorage.length !== 'number') {
        return;
      }

      const claves: string[] = [];
      for (let i = 0; i < localStorage.length; i += 1) {
        const clave = localStorage.key(i);
        if (clave && clave.startsWith(PREFIJO_STORAGE_METODO_PAGO)) {
          claves.push(clave);
        }
      }

      for (const clave of claves) {
        const ventaId = clave.slice(PREFIJO_STORAGE_METODO_PAGO.length);
        const valor = localStorage.getItem(clave);

        if (valor === 'Transferencia' && ventaId) {
          const { error } = await this.cliente
            .from('ventas')
            .update({ metodo_pago: 'Transferencia' })
            .eq('id', ventaId);

          if (!error) {
            localStorage.removeItem(clave);
          }
        } else {
          localStorage.removeItem(clave);
        }
      }
    } catch {
      // Migración silenciosa best-effort ante falta de storage o conectividad
    }
  }

  /**
   * Obtiene el listado completo de ventas con sus clientes y productos asociados.
   */
  async listar(): Promise<Venta[]> {
    await this.migrarMetodosPagoLegados();

    const { data, error } = await this.cliente
      .from('ventas')
      .select('*, clientes(nombre_apellido), venta_items(*, productos(nombre, unidad_venta))')
      .order('fecha', { ascending: false })
      .order('created_at', { ascending: false });

    if (error) {
      throw new Error(`Error al listar ventas: ${error.message}`);
    }

    return ((data || []) as VentaFila[]).map(mapearFilaAVenta);
  }

  /**
   * Registra una venta de forma atómica en Postgres mediante la RPC `registrar_venta`.
   */
  async registrarVenta(
    input: NuevaVentaInput,
    productosReferencia: Producto[] = []
  ): Promise<Venta> {
    const validacion = validarDatosNuevaVenta(input);
    if (!validacion.valido) {
      throw new Error(validacion.error || 'Datos de venta inválidos.');
    }

    const mapaProductos = new Map<string, Producto>(
      productosReferencia.map((p) => [p.id, p])
    );

    const fechaVenta = input.fecha || obtenerFechaHoyLocal();
    const pItems = input.items.map((it) => {
      const precio =
        it.precioUnitario !== undefined
          ? it.precioUnitario
          : mapaProductos.get(it.productoId)?.precioLista ?? null;
      return {
        producto_id: it.productoId,
        cantidad: it.cantidad,
        precio_unitario: precio,
      };
    });

    const { data: ventaId, error } = await this.cliente.rpc('registrar_venta', {
      p_fecha: fechaVenta,
      p_cliente_id: input.clienteId || null,
      p_estado_pago: mapearEstadoADb(input.estadoPago),
      p_metodo_pago: normalizarMetodoPago(input.metodoPago),
      p_items: pItems,
    });

    if (error || !ventaId) {
      throw new Error(`Error al registrar venta: ${error?.message || 'Error desconocido'}`);
    }

    return construirVentaDesdeInput(String(ventaId), fechaVenta, input, productosReferencia);
  }

  /**
   * Edita una venta existente de forma atómica en Postgres mediante la RPC `editar_venta`.
   */
  async editarVenta(
    id: string,
    input: EditarVentaInput,
    productosReferencia: Producto[] = []
  ): Promise<Venta> {
    if (!id) {
      throw new Error('Debe indicar la venta a editar.');
    }

    const validacion = validarDatosNuevaVenta(input);
    if (!validacion.valido) {
      throw new Error(validacion.error || 'Datos de venta inválidos.');
    }

    const mapaProductos = new Map<string, Producto>(
      productosReferencia.map((p) => [p.id, p])
    );

    const pItems = input.items.map((it) => {
      const precio =
        it.precioUnitario !== undefined
          ? it.precioUnitario
          : mapaProductos.get(it.productoId)?.precioLista ?? null;
      return {
        producto_id: it.productoId,
        cantidad: it.cantidad,
        precio_unitario: precio,
      };
    });

    const { data: ventaId, error } = await this.cliente.rpc('editar_venta', {
      p_venta_id: id,
      p_fecha: input.fecha || null,
      p_cliente_id: input.clienteId || null,
      p_estado_pago: mapearEstadoADb(input.estadoPago),
      p_metodo_pago: normalizarMetodoPago(input.metodoPago),
      p_items: pItems,
    });

    if (error || !ventaId) {
      throw new Error(`Error al editar venta: ${error?.message || 'Error desconocido'}`);
    }

    return construirVentaDesdeInput(
      String(ventaId),
      input.fecha || obtenerFechaHoyLocal(),
      input,
      productosReferencia
    );
  }

  /**
   * Anula una venta de forma atómica en Postgres mediante la RPC `anular_venta`.
   */
  async anularVenta(id: string): Promise<void> {
    if (!id) {
      throw new Error('Debe indicar la venta a anular.');
    }

    const { error } = await this.cliente.rpc('anular_venta', {
      p_venta_id: id,
    });

    if (error) {
      throw new Error(`Error al anular venta: ${error.message}`);
    }
  }

  /**
   * Lista los cobros registrados en el libro mayor `pagos_clientes`.
   */
  async listarPagosClientes(): Promise<PagoCliente[]> {
    const { data, error } = await this.cliente
      .from('pagos_clientes')
      .select('*, clientes(nombre_apellido)')
      .order('fecha', { ascending: false })
      .order('created_at', { ascending: false });

    if (error) {
      throw new Error(`Error al listar cobros de clientes: ${error.message}`);
    }

    return ((data || []) as PagoClienteFila[]).map(mapearFilaAPagoCliente);
  }

  /**
   * Registra un cobro de deuda de cliente y liquida comprobantes pendientes en orden FIFO.
   */
  async cobrarDeudaCliente(input: RegistroPagoClienteInput): Promise<ResultadoCobroDeuda> {
    if (!input.clienteId) {
      throw new Error('Debe seleccionar un cliente.');
    }

    const montoLimpio = Math.round(Number(input.monto) * 100) / 100;
    if (!Number.isFinite(montoLimpio) || montoLimpio <= 0) {
      throw new Error('El monto a abonar debe ser mayor a cero.');
    }

    const { data, error } = await this.cliente.rpc('cobrar_deuda_cliente', {
      p_cliente_id: input.clienteId,
      p_monto: montoLimpio,
      p_metodo_pago: normalizarMetodoPago(input.metodoPago),
      p_fecha: input.fecha || obtenerFechaHoyLocal(),
      p_observaciones: input.observaciones?.trim() || null,
    });

    if (error || !data) {
      throw new Error(`Error al cobrar deuda del cliente: ${error?.message || 'Error desconocido'}`);
    }

    const respuesta = data as CobroDeudaRpcRespuesta;
    return {
      pagoId: respuesta.pago_id,
      saldoPendiente: Number(respuesta.saldo_pendiente || 0),
      ventasSaldadasIds: respuesta.ventas_saldadas_ids || [],
    };
  }

  /**
   * Edita un cobro existente de cuenta corriente y reconcilia el saldo y ventas asociadas.
   */
  async editarPagoCliente(
    id: string,
    input: EditarPagoClienteInput
  ): Promise<ResultadoEdicionPago> {
    if (!id) {
      throw new Error('Debe indicar el cobro a editar.');
    }

    const montoLimpio = Math.round(Number(input.monto) * 100) / 100;
    if (!Number.isFinite(montoLimpio) || montoLimpio <= 0) {
      throw new Error('El monto del cobro debe ser mayor a cero.');
    }

    const { data, error } = await this.cliente.rpc('editar_pago_cliente', {
      p_pago_id: id,
      p_fecha: input.fecha || null,
      p_monto: montoLimpio,
      p_metodo_pago: normalizarMetodoPago(input.metodoPago),
      p_observaciones: input.observaciones?.trim() || null,
    });

    if (error || !data) {
      throw new Error(`Error al editar cobro del cliente: ${error?.message || 'Error desconocido'}`);
    }

    const respuesta = data as EdicionPagoRpcRespuesta;
    return {
      pagoId: respuesta.pago_id,
      clienteId: respuesta.cliente_id,
      saldoPendiente: Number(respuesta.saldo_pendiente || 0),
      ventasSaldadasIds: respuesta.ventas_saldadas_ids || [],
      ventasReabiertasIds: respuesta.ventas_reabiertas_ids || [],
    };
  }

  /**
   * Elimina un cobro de cuenta corriente y revierte saldo y comprobantes saldados.
   */
  async eliminarPagoCliente(id: string): Promise<ResultadoEliminacionPago> {
    if (!id) {
      throw new Error('Debe indicar el cobro a eliminar.');
    }

    const { data, error } = await this.cliente.rpc('eliminar_pago_cliente', {
      p_pago_id: id,
    });

    if (error || !data) {
      throw new Error(`Error al eliminar cobro del cliente: ${error?.message || 'Error desconocido'}`);
    }

    const respuesta = data as EliminacionPagoRpcRespuesta;
    return {
      pagoId: respuesta.pago_id,
      clienteId: respuesta.cliente_id,
      saldoPendiente: Number(respuesta.saldo_pendiente || 0),
      ventasReabiertasIds: respuesta.ventas_reabiertas_ids || [],
    };
  }
}

export const ventaRepositorio = new VentaRepositorio();
