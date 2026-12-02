import React, { useState, useMemo } from 'react';
import { Venta, EstadoCobranza, ResumenFinancieroVentas } from '../../domain/models/venta.ts';
import { Cliente, PagoCliente } from '../../domain/models/cliente.ts';
import { formatearFechaArgentina } from '../../domain/utils/fechas.ts';

export interface ListaVentasCobranzasProps {
  ventas: Venta[];
  clientes: Cliente[];
  pagosClientes?: PagoCliente[];
  resumen: ResumenFinancieroVentas;
  cargando: boolean;
  error: string | null;
  onAbrirNuevaVenta: () => void;
  onAbrirNuevoCliente: () => void;
  onCobrarDeuda: (cliente: Cliente) => void;
  onEditarCliente?: (cliente: Cliente) => void;
  onEliminarCliente?: (cliente: Cliente) => void;
  onEditarVenta?: (venta: Venta) => void;
  onAnularVenta: (venta: Venta) => void;
  onEditarPago?: (pago: PagoCliente) => void;
  onEliminarPago?: (pago: PagoCliente) => void;
  onReintentar: () => void;
}

const CLASE_TARJETA =
  'bg-white dark:bg-[#24201D] border border-stone-300/90 dark:border-[#3A332E] shadow-[0_1px_3px_rgba(28,25,23,0.08)] dark:shadow-none rounded-xl';

const CLASE_INPUT =
  'w-full min-w-0 bg-white dark:bg-[#1A1715] border border-stone-300 dark:border-[#4A413B] rounded-xl py-2.5 pr-4 pl-10 text-sm text-stone-900 dark:text-[#F5F2E4] placeholder:text-stone-500 dark:placeholder:text-[#8E857D] ' +
  'hover:border-stone-400 dark:hover:border-[#63574F] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro ' +
  'focus-visible:border-marca-canela active:border-marca-canela dark:active:border-marca-canelaClaro disabled:bg-stone-100 dark:disabled:bg-[#151210] disabled:cursor-not-allowed ' +
  'shadow-sm transition-colors';

/**
 * Limpia el número de teléfono para generar enlace de WhatsApp.
 */
export function limpiarTelefonoWhatsapp(tel: string): string {
  const soloNumeros = tel.replace(/\D/g, '');
  if (soloNumeros.startsWith('549')) return soloNumeros;
  if (soloNumeros.startsWith('54')) return `549${soloNumeros.slice(2)}`;
  if (soloNumeros.startsWith('15')) return `54911${soloNumeros.slice(2)}`;
  if (soloNumeros.length === 10) return `549${soloNumeros}`;
  return `549${soloNumeros}`;
}

/**
 * Módulo de ventas, cuentas corrientes de clientes y cobranzas.
 */
export const ListaVentasCobranzas: React.FC<ListaVentasCobranzasProps> = ({
  ventas,
  clientes,
  pagosClientes = [],
  resumen,
  cargando,
  error,
  onAbrirNuevaVenta,
  onAbrirNuevoCliente,
  onCobrarDeuda,
  onEditarCliente,
  onEliminarCliente,
  onEditarVenta,
  onAnularVenta,
  onEditarPago,
  onEliminarPago,
  onReintentar,
}) => {
  const [subSolapa, setSubSolapa] = useState<'ventas' | 'clientes'>('ventas');
  const [filtroEstadoVenta, setFiltroEstadoVenta] = useState<'todas' | EstadoCobranza>('todas');
  const [busquedaVenta, setBusquedaVenta] = useState('');

  const [filtroDeudaCliente, setFiltroDeudaCliente] = useState<'todos' | 'conDeuda' | 'alDia'>('todos');
  const [busquedaCliente, setBusquedaCliente] = useState('');

  const ventasFiltradas = useMemo(() => {
    return ventas.filter((v) => {
      const coincideEstado =
        filtroEstadoVenta === 'todas' || v.estadoPago === filtroEstadoVenta;

      const termino = busquedaVenta.trim().toLowerCase();
      const coincideTermino =
        !termino ||
        (v.nombreCliente && v.nombreCliente.toLowerCase().includes(termino)) ||
        v.items.some((it) => it.nombreProducto.toLowerCase().includes(termino)) ||
        v.fecha.includes(termino);

      return coincideEstado && coincideTermino;
    });
  }, [ventas, filtroEstadoVenta, busquedaVenta]);

  const clientesFiltrados = useMemo(() => {
    return clientes.filter((c) => {
      const coincideDeuda =
        filtroDeudaCliente === 'todos' ||
        (filtroDeudaCliente === 'conDeuda' && c.saldoPendiente > 0) ||
        (filtroDeudaCliente === 'alDia' && c.saldoPendiente <= 0);

      const termino = busquedaCliente.trim().toLowerCase();
      const coincideTermino =
        !termino ||
        c.nombreApellido.toLowerCase().includes(termino) ||
        (c.telefono && c.telefono.includes(termino));

      return coincideDeuda && coincideTermino;
    });
  }, [clientes, filtroDeudaCliente, busquedaCliente]);

  if (cargando && ventas.length === 0 && clientes.length === 0) {
    return (
      <div className="space-y-4 py-4" role="status" aria-label="Cargando ventas y clientes">
        <div className="h-14 bg-stone-200/80 dark:bg-[#2E2925] animate-pulse rounded-xl" />
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
          <div className="h-20 bg-stone-200/80 dark:bg-[#2E2925] animate-pulse rounded-xl" />
          <div className="h-20 bg-stone-200/80 dark:bg-[#2E2925] animate-pulse rounded-xl" />
          <div className="h-20 bg-stone-200/80 dark:bg-[#2E2925] animate-pulse rounded-xl" />
        </div>
        <div className="h-11 bg-stone-200/80 dark:bg-[#2E2925] animate-pulse rounded-xl" />
        <div className="h-28 bg-stone-200/80 dark:bg-[#2E2925] animate-pulse rounded-xl" />
        <span className="sr-only">Cargando ventas y cuentas corrientes...</span>
      </div>
    );
  }

  if (error && ventas.length === 0 && clientes.length === 0) {
    return (
      <div
        role="alert"
        className="p-5 bg-red-50 dark:bg-[#3A1C19] border border-marca-tomate/35 dark:border-[#7A2F27] rounded-xl text-stone-900 dark:text-[#F5F2E4] space-y-3 my-4 shadow-sm text-center"
      >
        <div className="flex items-center justify-center gap-2 text-marca-tomate dark:text-[#F7A399] font-semibold text-sm">
          <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
          <span>No pudimos cargar los datos de ventas y cobranzas</span>
        </div>
        <p className="text-xs text-stone-700 dark:text-[#E5DDD4]">{error}</p>
        <button
          type="button"
          onClick={onReintentar}
          className="inline-flex items-center justify-center font-semibold rounded-lg transition-all duration-150 select-none px-4 py-2 text-xs bg-marca-canela text-white hover:bg-marca-canela/90 active:bg-marca-canela/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro focus-visible:ring-offset-2 disabled:opacity-50 cursor-pointer shadow-sm"
        >
          Reintentar
        </button>
      </div>
    );
  }

  return (
    <section className="space-y-4" aria-label="Módulo de Ventas y Cobranzas de Mostrador">
      {error && (ventas.length > 0 || clientes.length > 0 || pagosClientes.length > 0) && (
        <div
          role="alert"
          className="p-3.5 bg-red-50 dark:bg-[#3A1C19] border border-marca-tomate/35 dark:border-[#7A2F27] rounded-xl text-stone-900 dark:text-[#F5F2E4] flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm"
        >
          <div className="flex items-center gap-2 text-xs text-marca-tomate dark:text-[#F7A399] font-semibold">
            <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={onReintentar}
            disabled={cargando}
            className="self-start sm:self-auto px-3 py-1.5 text-xs font-semibold rounded-lg bg-white dark:bg-[#24201D] text-marca-canela dark:text-marca-canelaClaro border border-marca-canela/50 dark:border-marca-canelaClaro/50 hover:bg-marca-canela/10 active:bg-marca-canela/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer shrink-0"
          >
            Reintentar
          </button>
        </div>
      )}

      {/* Cabecera unificada sin caja */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-titular text-2xl sm:text-3xl font-bold text-stone-900 dark:text-[#F5F2E4] tracking-tight">
            Ventas
          </h2>
          <p className="text-xs sm:text-sm text-stone-600 dark:text-[#B8AFA6] mt-0.5">
            {ventas.length} {ventas.length === 1 ? 'venta' : 'ventas'} · {clientes.length}{' '}
            {clientes.length === 1 ? 'cliente' : 'clientes'}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap sm:flex-nowrap">
          <button
            type="button"
            onClick={onAbrirNuevoCliente}
            disabled={cargando}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-lg border-2 border-marca-canela dark:border-marca-canelaClaro text-marca-canela dark:text-marca-canelaClaro hover:bg-marca-canela/10 active:bg-marca-canela/20 active:scale-[0.98] font-bold text-xs sm:text-sm transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro focus-visible:ring-offset-2 focus-visible:ring-offset-[#F3EFE0] dark:focus-visible:ring-offset-[#181513] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            aria-label="Registrar nuevo cliente"
          >
            <span>Nuevo Cliente</span>
          </button>

          <button
            type="button"
            onClick={onAbrirNuevaVenta}
            disabled={cargando}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-marca-tomate hover:bg-marca-tomate/90 active:bg-[#9f1f13] active:scale-[0.98] text-white font-bold text-xs sm:text-sm shadow-sm transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-tomate dark:focus-visible:ring-marca-tomateClaro focus-visible:ring-offset-2 focus-visible:ring-offset-[#F3EFE0] dark:focus-visible:ring-offset-[#181513] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            aria-label="Registrar nueva venta de mostrador"
          >
            <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5} aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
            </svg>
            <span>Nueva Venta</span>
          </button>
        </div>
      </div>

      {/* 3 KPIs simples */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        <div className={`${CLASE_TARJETA} p-4`}>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-stone-600 dark:text-[#B8AFA6]">
              Total vendido
            </span>
            <span className="text-xs font-medium text-stone-600 dark:text-[#B8AFA6]">
              {ventas.length} {ventas.length === 1 ? 'venta' : 'ventas'}
            </span>
          </div>
          <div className="mt-1">
            <span className="font-titular text-2xl sm:text-3xl font-bold text-stone-900 dark:text-[#F5F2E4] block leading-tight">
              ${resumen.totalFacturado.toLocaleString('es-AR')}
            </span>
          </div>
        </div>

        <div className={`${CLASE_TARJETA} p-4`}>
          <span className="block text-xs font-semibold text-stone-600 dark:text-[#B8AFA6]">
            Cobrado
          </span>
          <div className="mt-1">
            <span className="font-titular text-2xl sm:text-3xl font-bold text-[#465800] dark:text-[#C0D873] block leading-tight">
              ${resumen.totalCobrado.toLocaleString('es-AR')}
            </span>
          </div>
        </div>

        <div className={`${CLASE_TARJETA} p-4`}>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-stone-600 dark:text-[#B8AFA6]">
              Por cobrar
            </span>
            {resumen.clientesConDeuda > 0 && (
              <span className="text-xs font-medium text-stone-600 dark:text-[#B8AFA6]">
                {resumen.clientesConDeuda} {resumen.clientesConDeuda === 1 ? 'cliente' : 'clientes'}
              </span>
            )}
          </div>
          <div className="mt-1">
            <span
              className={`font-titular text-2xl sm:text-3xl font-bold block leading-tight ${
                resumen.totalPendiente > 0
                  ? 'text-marca-otono dark:text-[#FF9E6D]'
                  : 'text-stone-900 dark:text-[#F5F2E4]'
              }`}
            >
              ${resumen.totalPendiente.toLocaleString('es-AR')}
            </span>
          </div>
        </div>
      </div>

      {/* Selector de sub-solapas */}
      <div
        role="tablist"
        aria-label="Pestañas de ventas y clientes"
        className="flex bg-stone-200/80 dark:bg-[#24201D] border border-stone-300/90 dark:border-[#3A332E] rounded-xl p-1 gap-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={subSolapa === 'ventas'}
          onClick={() => setSubSolapa('ventas')}
          className={`flex-1 px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all min-h-[40px] select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-tomate dark:focus-visible:ring-marca-tomateClaro disabled:opacity-50 cursor-pointer ${
            subSolapa === 'ventas'
              ? 'bg-marca-tomate text-white shadow-sm font-bold'
              : 'text-stone-700 dark:text-[#D7CFC7] hover:bg-white/80 dark:hover:bg-[#2E2925] active:scale-[0.99]'
          }`}
        >
          Ventas ({ventas.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subSolapa === 'clientes'}
          onClick={() => setSubSolapa('clientes')}
          className={`flex-1 px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all min-h-[40px] select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-tomate dark:focus-visible:ring-marca-tomateClaro disabled:opacity-50 cursor-pointer ${
            subSolapa === 'clientes'
              ? 'bg-marca-tomate text-white shadow-sm font-bold'
              : 'text-stone-700 dark:text-[#D7CFC7] hover:bg-white/80 dark:hover:bg-[#2E2925] active:scale-[0.99]'
          }`}
        >
          Clientes ({clientes.length})
        </button>
      </div>

      {/* VISTA: Ventas */}
      {subSolapa === 'ventas' && (
        <div className="space-y-4">
          <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
            <div className="relative flex-1 min-w-0">
              <label htmlFor="input-busqueda-ventas" className="sr-only">
                Buscar ventas por cliente, plato o fecha
              </label>
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-stone-500 dark:text-[#B8AFA6]">
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
              </div>
              <input
                id="input-busqueda-ventas"
                name="busquedaVentas"
                aria-label="Buscar ventas por cliente, plato o fecha"
                type="search"
                placeholder="Buscar por cliente, plato o fecha..."
                value={busquedaVenta}
                onChange={(e) => setBusquedaVenta(e.target.value)}
                className={CLASE_INPUT}
              />
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0 text-xs">
              {(
                [
                  { id: 'todas', label: `Todas (${ventas.length})` },
                  { id: 'Cobrado', label: `Cobrado (${ventas.filter((v) => v.estadoPago === 'Cobrado').length})` },
                  { id: 'Pendiente', label: `Pendiente (${ventas.filter((v) => v.estadoPago === 'Pendiente').length})` },
                  { id: 'Regalo', label: `Regalo (${ventas.filter((v) => v.estadoPago === 'Regalo').length})` },
                ] as const
              ).map((f) => {
                const activo = filtroEstadoVenta === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    aria-pressed={activo}
                    onClick={() => setFiltroEstadoVenta(f.id)}
                    className={`px-3 py-1.5 rounded-lg font-semibold text-xs transition-all whitespace-nowrap min-h-[36px] select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro disabled:opacity-50 cursor-pointer ${
                      activo
                        ? 'bg-marca-canela text-white shadow-sm'
                        : 'bg-white dark:bg-[#24201D] text-stone-700 dark:text-[#D7CFC7] border border-stone-300/90 dark:border-[#3A332E] hover:bg-stone-100 dark:hover:bg-[#2E2925] active:bg-stone-200'
                    }`}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>
          </div>

          {ventasFiltradas.length === 0 ? (
            <div className={`${CLASE_TARJETA} text-center py-10 px-4 space-y-3`}>
              <img
                src={busquedaVenta || filtroEstadoVenta !== 'todas' ? '/personajes/Recurso 10.svg' : '/personajes/Recurso 11.svg'}
                alt="Ilustración decorativa de mostrador"
                className="w-20 h-20 mx-auto opacity-90 object-contain"
              />
              <p className="text-stone-900 dark:text-[#F5F2E4] font-bold text-base">
                {busquedaVenta || filtroEstadoVenta !== 'todas'
                  ? 'No se encontraron ventas con los filtros aplicados'
                  : 'Todavía no hay ventas registradas'}
              </p>
              <p className="text-stone-600 dark:text-[#B8AFA6] text-xs sm:text-sm max-w-md mx-auto">
                {busquedaVenta || filtroEstadoVenta !== 'todas'
                  ? 'Probá ajustando la búsqueda o el filtro de cobranza.'
                  : 'Registrá tus ventas para descontar stock del freezer y controlar tus cobros.'}
              </p>
              {busquedaVenta || filtroEstadoVenta !== 'todas' ? (
                <button
                  type="button"
                  onClick={() => {
                    setBusquedaVenta('');
                    setFiltroEstadoVenta('todas');
                  }}
                  className="inline-flex items-center justify-center font-semibold rounded-lg px-3.5 py-2 text-xs bg-stone-100 dark:bg-[#2E2925] text-stone-800 dark:text-[#F5F2E4] hover:bg-stone-200 dark:hover:bg-[#3A332E] active:bg-stone-300 dark:active:bg-[#4A413B] active:scale-[0.98] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  Limpiar filtros
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onAbrirNuevaVenta}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-marca-tomate hover:bg-marca-tomate/90 active:bg-[#9f1f13] active:scale-[0.98] text-white font-bold text-xs sm:text-sm shadow-sm transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-tomate dark:focus-visible:ring-marca-tomateClaro disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  + Nueva Venta
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {ventasFiltradas.map((venta) => (
                <div
                  key={venta.id}
                  className={`${CLASE_TARJETA} p-4 sm:p-5 space-y-3`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-titular text-base sm:text-lg font-bold text-stone-900 dark:text-[#F5F2E4] tracking-tight">
                          {venta.nombreCliente || 'Cliente Mostrador (Ocasional)'}
                        </h3>
                        <span className="text-xs text-stone-600 dark:text-[#B8AFA6] font-medium">
                          {formatearFechaArgentina(venta.fecha)}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 flex-wrap">
                        {venta.estadoPago === 'Cobrado' && (
                          <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-0.5 rounded-full bg-marca-lima/35 dark:bg-[#2A3516] text-[#465800] dark:text-[#C0D873] border border-marca-lima/60 dark:border-[#4B6122]">
                            Cobrado
                          </span>
                        )}
                        {venta.estadoPago === 'Pendiente' && (
                          <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-0.5 rounded-full bg-orange-50 dark:bg-[#3A2418] text-marca-otono dark:text-[#FF9E6D] border border-marca-otono/40">
                            Pendiente
                          </span>
                        )}
                        {venta.estadoPago === 'Regalo' && (
                          <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-0.5 rounded-full bg-purple-50 dark:bg-[#2D2038] text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
                            Regalo
                          </span>
                        )}

                        <span className="inline-flex items-center text-xs font-medium px-2 py-0.5 rounded-md bg-stone-100 dark:bg-[#2E2925] text-stone-700 dark:text-[#D7CFC7] border border-stone-200 dark:border-[#3A332E]">
                          {venta.metodoPago === 'Transferencia' ? 'Transferencia' : 'Efectivo'}
                        </span>
                      </div>
                    </div>

                    <div className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-start gap-2 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-stone-200 dark:border-[#3A332E]">
                      <span className="font-titular text-xl sm:text-2xl font-bold text-marca-tomate dark:text-marca-tomateClaro leading-none">
                        ${venta.total.toLocaleString('es-AR')}
                      </span>

                      <div className="flex items-center gap-1.5">
                        {onEditarVenta && (
                          <button
                            type="button"
                            onClick={() => onEditarVenta(venta)}
                            disabled={cargando}
                            title="Editar venta"
                            aria-label={`Editar venta de ${venta.nombreCliente || 'Cliente Mostrador'} del ${formatearFechaArgentina(venta.fecha)}`}
                            className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1.5 min-h-[36px] rounded-lg bg-stone-100 dark:bg-[#2E2925] text-stone-800 dark:text-[#F5F2E4] border border-stone-300/80 dark:border-[#4A413B] hover:bg-stone-200 dark:hover:bg-[#3A332E] active:scale-[0.98] transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                          >
                            <span>Editar</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => onAnularVenta(venta)}
                          disabled={cargando}
                          title="Anular venta y restituir stock al freezer"
                          aria-label={`Anular venta de ${venta.nombreCliente || 'Cliente Mostrador'} del ${formatearFechaArgentina(venta.fecha)}`}
                          className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1.5 min-h-[36px] rounded-lg text-marca-tomate dark:text-[#F7A399] bg-red-50 dark:bg-[#3A1C19] border border-marca-tomate/25 dark:border-[#7A2F27] hover:bg-marca-tomate hover:text-white dark:hover:bg-marca-tomate dark:hover:text-white active:scale-[0.98] transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-tomate dark:focus-visible:ring-marca-tomateClaro disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                        >
                          <span>Anular</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Desglose plano de ítems vendidos sin tarjeta anidada */}
                  <div className="pt-2.5 border-t border-stone-200 dark:border-[#3A332E] divide-y divide-stone-200/70 dark:divide-[#3A332E]">
                    {venta.items.map((it, idx) => (
                      <div key={idx} className="py-1.5 first:pt-0 last:pb-0 flex justify-between items-center text-xs text-stone-700 dark:text-[#D7CFC7]">
                        <span className="truncate pr-2">
                          <strong className="font-semibold text-stone-900 dark:text-[#F5F2E4]">
                            {it.cantidad} {it.unidadVenta || 'u'}
                          </strong>{' '}
                          × {it.nombreProducto}
                        </span>
                        <span className="font-semibold text-stone-900 dark:text-[#F5F2E4] shrink-0">
                          ${it.subtotal.toLocaleString('es-AR')}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* VISTA: Clientes & Cobros */}
      {subSolapa === 'clientes' && (
        <div className="space-y-4">
          <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
            <div className="relative flex-1 min-w-0">
              <label htmlFor="input-busqueda-clientes" className="sr-only">
                Buscar cliente por nombre o teléfono
              </label>
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-stone-500 dark:text-[#B8AFA6]">
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
              </div>
              <input
                id="input-busqueda-clientes"
                name="busquedaClientes"
                aria-label="Buscar cliente por nombre o teléfono"
                type="search"
                placeholder="Buscar cliente por nombre o teléfono..."
                value={busquedaCliente}
                onChange={(e) => setBusquedaCliente(e.target.value)}
                className={CLASE_INPUT}
              />
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0 text-xs">
              {(
                [
                  { id: 'todos', label: `Todos (${clientes.length})` },
                  { id: 'conDeuda', label: `Con deuda (${clientes.filter((c) => c.saldoPendiente > 0).length})` },
                  { id: 'alDia', label: `Al día (${clientes.filter((c) => c.saldoPendiente <= 0).length})` },
                ] as const
              ).map((f) => {
                const activo = filtroDeudaCliente === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    aria-pressed={activo}
                    onClick={() => setFiltroDeudaCliente(f.id)}
                    className={`px-3 py-1.5 rounded-lg font-semibold text-xs transition-all whitespace-nowrap min-h-[36px] select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro disabled:opacity-50 cursor-pointer ${
                      activo
                        ? 'bg-marca-canela text-white shadow-sm'
                        : 'bg-white dark:bg-[#24201D] text-stone-700 dark:text-[#D7CFC7] border border-stone-300/90 dark:border-[#3A332E] hover:bg-stone-100 dark:hover:bg-[#2E2925] active:bg-stone-200'
                    }`}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>
          </div>

          {clientesFiltrados.length === 0 ? (
            <div className={`${CLASE_TARJETA} text-center py-10 px-4 space-y-3`}>
              <img
                src={busquedaCliente || filtroDeudaCliente !== 'todos' ? '/personajes/Recurso 11.svg' : '/personajes/Recurso 10.svg'}
                alt="Ilustración decorativa de clientes"
                className="w-20 h-20 mx-auto opacity-90 object-contain"
              />
              <p className="text-stone-900 dark:text-[#F5F2E4] font-bold text-base">
                {busquedaCliente || filtroDeudaCliente !== 'todos'
                  ? 'No se encontraron clientes con los filtros aplicados'
                  : 'Todavía no hay clientes registrados'}
              </p>
              <p className="text-stone-600 dark:text-[#B8AFA6] text-xs sm:text-sm max-w-md mx-auto">
                {busquedaCliente || filtroDeudaCliente !== 'todos'
                  ? 'Probá buscando con otro nombre o ajustando el filtro.'
                  : 'Agregá clientes habituales para llevar sus cuentas corrientes.'}
              </p>
              {busquedaCliente || filtroDeudaCliente !== 'todos' ? (
                <button
                  type="button"
                  onClick={() => {
                    setBusquedaCliente('');
                    setFiltroDeudaCliente('todos');
                  }}
                  className="inline-flex items-center justify-center font-semibold rounded-lg px-3.5 py-2 text-xs bg-stone-100 dark:bg-[#2E2925] text-stone-800 dark:text-[#F5F2E4] hover:bg-stone-200 dark:hover:bg-[#3A332E] active:bg-stone-300 dark:active:bg-[#4A413B] active:scale-[0.98] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  Limpiar filtros
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onAbrirNuevoCliente}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-marca-tomate hover:bg-marca-tomate/90 active:bg-[#9f1f13] active:scale-[0.98] text-white font-bold text-xs sm:text-sm shadow-sm transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-tomate dark:focus-visible:ring-marca-tomateClaro disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  + Nuevo Cliente
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {clientesFiltrados.map((cliente) => {
                const tieneDeuda = cliente.saldoPendiente > 0;
                const linkWhatsapp = cliente.telefono
                  ? `https://wa.me/${limpiarTelefonoWhatsapp(cliente.telefono)}`
                  : null;

                return (
                  <div
                    key={cliente.id}
                    className={`${CLASE_TARJETA} p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4`}
                  >
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="font-titular text-base sm:text-lg font-bold text-stone-900 dark:text-[#F5F2E4] tracking-tight truncate">
                          {cliente.nombreApellido}
                        </h4>

                        {tieneDeuda ? (
                          <span className="inline-flex items-center text-xs font-bold px-2.5 py-0.5 rounded-full bg-red-50 dark:bg-[#3A1C19] text-marca-tomate dark:text-[#F7A399] border border-marca-tomate/25 dark:border-[#7A2F27]">
                            Debe ${cliente.saldoPendiente.toLocaleString('es-AR')}
                          </span>
                        ) : (
                          <span className="inline-flex items-center text-xs font-semibold px-2.5 py-0.5 rounded-full bg-marca-lima/30 dark:bg-[#2A3516] text-[#465800] dark:text-[#C0D873] border border-marca-lima/50 dark:border-[#4B6122]">
                            Al día ($0)
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-3 text-xs">
                        {cliente.telefono ? (
                          <>
                            <span className="text-stone-600 dark:text-[#B8AFA6] font-medium">
                              {cliente.telefono}
                            </span>
                            {linkWhatsapp && (
                              <a
                                href={linkWhatsapp}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-emerald-50 dark:bg-[#1B3326] text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-[#244433] active:scale-[0.98] transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                                title={`Enviar mensaje de WhatsApp a ${cliente.nombreApellido}`}
                              >
                                <svg className="w-3.5 h-3.5 fill-current shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                                  <path d="M12.031 6.172c-3.181 0-5.767 2.586-5.768 5.766-.001 1.298.38 2.27 1.019 3.287l-.711 2.598 2.669-.699c.969.54 1.772.82 2.791.82 3.181 0 5.767-2.586 5.768-5.766 0-3.18-2.586-5.766-5.768-5.766zm3.376 8.21c-.144.405-.837.774-1.17.824-.312.045-.694.072-2.12-.519-1.822-.756-3.003-2.607-3.095-2.73-.09-.123-.74-1.002-.74-1.91 0-.909.477-1.354.646-1.538.17-.184.37-.23.493-.23.123 0 .247.001.355.006.113.006.264-.043.413.315.153.37.525 1.28.571 1.373.047.093.078.201.016.324-.062.123-.093.2-.185.308-.092.108-.194.241-.277.324-.092.093-.189.194-.082.378.108.185.478.788 1.026 1.276.706.63 1.3.825 1.485.918.185.092.293.077.401-.047.108-.123.463-.539.587-.724.123-.185.247-.154.416-.092.169.062 1.08.509 1.266.601.185.093.308.139.354.216.046.077.046.447-.098.852z" />
                                </svg>
                                <span>WhatsApp</span>
                              </a>
                            )}
                          </>
                        ) : (
                          <span className="text-stone-600 dark:text-[#B8AFA6] italic">
                            Sin teléfono registrado
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end pt-2 sm:pt-0 border-t sm:border-t-0 border-stone-200 dark:border-[#3A332E]">
                      {tieneDeuda && (
                        <button
                          type="button"
                          onClick={() => onCobrarDeuda(cliente)}
                          disabled={cargando}
                          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 active:scale-[0.98] text-white font-bold text-xs shadow-sm transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                          aria-label={`Registrar cobro de ${cliente.nombreApellido}`}
                        >
                          <span>Cobrar</span>
                        </button>
                      )}

                      {onEditarCliente && (
                        <button
                          type="button"
                          onClick={() => onEditarCliente(cliente)}
                          disabled={cargando}
                          aria-label={`Editar cliente ${cliente.nombreApellido}`}
                          className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg border border-stone-300 dark:border-[#4A413B] bg-stone-100 dark:bg-[#2E2925] text-stone-800 dark:text-[#F5F2E4] hover:bg-stone-200 dark:hover:bg-[#3A332E] active:scale-[0.98] font-semibold text-xs transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                        >
                          <span>Editar</span>
                        </button>
                      )}

                      {onEliminarCliente && (
                        <button
                          type="button"
                          onClick={() => onEliminarCliente(cliente)}
                          disabled={cargando}
                          aria-label={`Eliminar cliente ${cliente.nombreApellido}`}
                          className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg text-marca-tomate dark:text-[#F7A399] bg-red-50 dark:bg-[#3A1C19] border border-marca-tomate/25 dark:border-[#7A2F27] hover:bg-marca-tomate hover:text-white dark:hover:bg-marca-tomate dark:hover:text-white active:scale-[0.98] font-semibold text-xs transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-tomate dark:focus-visible:ring-marca-tomateClaro disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                        >
                          <span>Eliminar</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Historial de cobros */}
          <div className={`${CLASE_TARJETA} p-4 sm:p-5 space-y-3`}>
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-titular text-base sm:text-lg font-bold text-stone-900 dark:text-[#F5F2E4]">
                Cobros de cuenta corriente
              </h3>
              <span className="text-xs font-medium text-stone-600 dark:text-[#B8AFA6]">
                {pagosClientes.length} {pagosClientes.length === 1 ? 'cobro' : 'cobros'}
              </span>
            </div>

            {pagosClientes.length === 0 ? (
              <p className="text-xs text-stone-600 dark:text-[#B8AFA6] py-2">
                Todavía no hay cobros registrados.
              </p>
            ) : (
              <div className="divide-y divide-stone-200 dark:divide-[#3A332E]">
                {pagosClientes.map((pago) => (
                  <div
                    key={pago.id}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-titular font-bold text-sm text-stone-900 dark:text-[#F5F2E4]">
                          {pago.nombreCliente || 'Cliente eliminado'}
                        </span>
                        <span className="text-xs text-stone-600 dark:text-[#B8AFA6] font-medium">
                          {formatearFechaArgentina(pago.fecha)}
                        </span>
                        <span className="text-xs font-medium px-2 py-0.5 rounded-md bg-stone-100 dark:bg-[#2E2925] text-stone-700 dark:text-[#D7CFC7] border border-stone-200 dark:border-[#3A332E]">
                          {pago.metodoPago === 'Transferencia' ? 'Transferencia' : 'Efectivo'}
                        </span>
                      </div>
                      {pago.observaciones && (
                        <p className="text-xs text-stone-600 dark:text-[#B8AFA6] italic">
                          “{pago.observaciones}”
                        </p>
                      )}
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
                      <span className="font-titular text-base sm:text-lg font-bold text-[#465800] dark:text-[#C0D873] mr-1">
                        +${pago.monto.toLocaleString('es-AR')}
                      </span>

                      {onEditarPago && (
                        <button
                          type="button"
                          onClick={() => onEditarPago(pago)}
                          disabled={cargando || !pago.clienteId}
                          title={
                            pago.clienteId
                              ? 'Editar cobro de cuenta corriente'
                              : 'No se puede editar un cobro cuyo cliente fue eliminado'
                          }
                          aria-label={`Editar cobro de ${pago.nombreCliente || 'cliente'} del ${formatearFechaArgentina(pago.fecha)}`}
                          className="min-h-[36px] inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg border border-stone-300 dark:border-[#4A413B] bg-stone-100 dark:bg-[#2E2925] text-stone-800 dark:text-[#F5F2E4] hover:bg-stone-200 dark:hover:bg-[#3A332E] active:scale-[0.98] font-semibold text-xs transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                        >
                          Editar
                        </button>
                      )}

                      {onEliminarPago && (
                        <button
                          type="button"
                          onClick={() => onEliminarPago(pago)}
                          disabled={cargando}
                          aria-label={`Anular cobro de ${pago.nombreCliente || 'cliente'} del ${formatearFechaArgentina(pago.fecha)}`}
                          className="min-h-[36px] inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg text-marca-tomate dark:text-[#F7A399] bg-red-50 dark:bg-[#3A1C19] border border-marca-tomate/25 dark:border-[#7A2F27] hover:bg-marca-tomate hover:text-white dark:hover:bg-marca-tomate dark:hover:text-white active:scale-[0.98] font-semibold text-xs transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-tomate dark:focus-visible:ring-marca-tomateClaro disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                        >
                          Anular
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
