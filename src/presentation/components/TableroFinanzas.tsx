import React, { useState, useMemo } from 'react';
import { Venta } from '../../domain/models/venta.ts';
import { Gasto } from '../../domain/models/gasto.ts';
import { PagoCliente } from '../../domain/models/cliente.ts';
import { obtenerMesActualLocal } from '../../domain/utils/fechas.ts';
import {
  configuracionRepositorio,
  ConfiguracionNegocio,
  META_MENSUAL_DEFAULT,
  obtenerMetaParaPeriodo,
} from '../../infrastructure/repositories/configuracionRepositorio.ts';
import {
  obtenerMesesDisponibles,
  formatearMesLegible,
  calcularResumenFinancieroPeriodo,
} from '../../domain/services/finanzaServicio.ts';
import { ModalEditarMetaMensual } from './ModalEditarMetaMensual.tsx';

export interface TableroFinanzasProps {
  ventas: Venta[];
  gastos: Gasto[];
  pagosClientes?: PagoCliente[];
  configuracion?: ConfiguracionNegocio;
  onGuardarMetaMensual?: (mes: string, monto: number) => Promise<void> | void;
}

const CLASE_TARJETA =
  'bg-white dark:bg-[#24201D] border border-stone-300/90 dark:border-[#3A332E] shadow-[0_1px_3px_rgba(28,25,23,0.08)] dark:shadow-none rounded-xl';

/**
 * Tablero de finanzas mensuales: cobrado, gastado, ganancia real,
 * objetivo del mes, productos más vendidos y desglose de gastos.
 */
export const TableroFinanzas: React.FC<TableroFinanzasProps> = ({
  ventas,
  gastos,
  pagosClientes = [],
  configuracion,
  onGuardarMetaMensual,
}) => {
  const mesActualDelSistema = useMemo(() => obtenerMesActualLocal(), []);

  const configActual: ConfiguracionNegocio = useMemo(
    () =>
      configuracion ?? {
        gastoFijoPorcion: 0,
        metaMensualDefault: META_MENSUAL_DEFAULT,
        metasMensuales: {},
      },
    [configuracion]
  );

  const mesesRecientes = useMemo(() => {
    const lista: string[] = [];
    const [anioBaseStr, mesBaseStr] = mesActualDelSistema.split('-');
    const anioBase = Number(anioBaseStr) || new Date().getFullYear();
    const mesBase = (Number(mesBaseStr) || 1) - 1;
    for (let i = 0; i < 6; i++) {
      const d = new Date(anioBase, mesBase - i, 1);
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      lista.push(`${yyyy}-${mm}`);
    }
    return lista;
  }, [mesActualDelSistema]);

  const mesesDisponibles = useMemo(
    () =>
      obtenerMesesDisponibles(
        ventas,
        gastos,
        mesActualDelSistema,
        [...Object.keys(configActual.metasMensuales), ...mesesRecientes],
        pagosClientes
      ),
    [ventas, gastos, mesActualDelSistema, configActual.metasMensuales, mesesRecientes, pagosClientes]
  );

  const [periodoSeleccionado, setPeriodoSeleccionado] = useState<string>(mesActualDelSistema);

  const metaRetiro = useMemo(
    () => obtenerMetaParaPeriodo(configActual, periodoSeleccionado),
    [configActual, periodoSeleccionado]
  );

  const [modalEditarMetaAbierto, setModalEditarMetaAbierto] = useState(false);

  const handleCambiarPeriodo = (nuevoPeriodo: string) => {
    setPeriodoSeleccionado(nuevoPeriodo);
  };

  const handleGuardarNuevaMeta = async (
    nuevoMonto: number,
    periodo: string,
    guardarComoDefault?: boolean
  ) => {
    if (onGuardarMetaMensual) {
      await onGuardarMetaMensual(periodo, nuevoMonto);
      if (guardarComoDefault && periodo !== 'TODOS') {
        await onGuardarMetaMensual('TODOS', nuevoMonto);
      }
      return;
    }

    await configuracionRepositorio.guardarMetaMensual(periodo, nuevoMonto);
    if (guardarComoDefault && periodo !== 'TODOS') {
      await configuracionRepositorio.guardarMetaMensual('TODOS', nuevoMonto);
    }
  };

  const resumen = useMemo(
    () =>
      calcularResumenFinancieroPeriodo(
        ventas,
        gastos,
        periodoSeleccionado,
        metaRetiro,
        pagosClientes
      ),
    [ventas, gastos, periodoSeleccionado, metaRetiro, pagosClientes]
  );

  const metaCumplida = resumen.metaRetiro > 0 && resumen.gananciaNeta >= resumen.metaRetiro;

  const totalPorcionesDespachadas = useMemo(() => {
    return resumen.topProductos.reduce((acc, p) => acc + p.unidadesVendidas, 0);
  }, [resumen.topProductos]);

  const maxUnidadesVendidas = useMemo(() => {
    if (resumen.topProductos.length === 0) return 1;
    return Math.max(...resumen.topProductos.map((p) => p.unidadesVendidas), 1);
  }, [resumen.topProductos]);

  return (
    <section className="space-y-4" aria-label="Módulo de Finanzas y Balance Mensual">
      {/* Cabecera unificada sin caja + selector de mes */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-titular text-2xl sm:text-3xl font-bold text-stone-900 dark:text-[#F5F2E4] tracking-tight">
            Finanzas
          </h2>
          <p className="text-xs sm:text-sm text-stone-600 dark:text-[#B8AFA6] mt-0.5">
            {resumen.etiquetaPeriodo}
          </p>
        </div>

        <div className="flex items-center gap-2 min-w-0 max-w-full">
          <label
            htmlFor="selector-periodo-finanzas"
            className="text-xs font-semibold text-stone-600 dark:text-[#B8AFA6] whitespace-nowrap"
          >
            Mes:
          </label>
          <select
            id="selector-periodo-finanzas"
            value={periodoSeleccionado}
            onChange={(e) => handleCambiarPeriodo(e.target.value)}
            className="min-w-0 max-w-full bg-white dark:bg-[#1A1715] border border-stone-300 dark:border-[#4A413B] rounded-xl px-3 py-2 text-xs sm:text-sm font-semibold text-stone-900 dark:text-[#F5F2E4] hover:border-stone-400 dark:hover:border-[#63574F] active:border-marca-canela dark:active:border-marca-canelaClaro focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro disabled:bg-stone-100 dark:disabled:bg-[#151210] disabled:text-stone-400 disabled:cursor-not-allowed transition-colors cursor-pointer shadow-sm"
          >
            <optgroup label="Meses">
              {mesesDisponibles.map((mes) => (
                <option key={mes} value={mes}>
                  {formatearMesLegible(mes)}
                  {mes === mesActualDelSistema ? ' (Actual)' : ''}
                </option>
              ))}
            </optgroup>
            <optgroup label="General">
              <option value="TODOS">Histórico completo</option>
            </optgroup>
          </select>
        </div>
      </div>

      {/* Tarjetas principales: Cobrado, Gastado, Ganancia real */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-4">
        <div className={`${CLASE_TARJETA} p-4 sm:p-5`}>
          <span className="text-xs font-semibold text-stone-600 dark:text-[#B8AFA6] block">
            Cobrado
          </span>
          <span className="font-titular text-2xl sm:text-3xl font-bold text-[#465800] dark:text-[#C0D873] block leading-tight mt-1">
            ${resumen.totalCobrado.toLocaleString('es-AR')}
          </span>
        </div>

        <div className={`${CLASE_TARJETA} p-4 sm:p-5`}>
          <span className="text-xs font-semibold text-stone-600 dark:text-[#B8AFA6] block">
            Gastado
          </span>
          <span className="font-titular text-2xl sm:text-3xl font-bold text-marca-tomate dark:text-marca-tomateClaro block leading-tight mt-1">
            ${resumen.totalGastos.toLocaleString('es-AR')}
          </span>
        </div>

        <div
          className={`${CLASE_TARJETA} p-4 sm:p-5 border-2 ${
            resumen.gananciaNeta >= 0
              ? 'border-[#C0D873] dark:border-[#6B802F]'
              : 'border-marca-tomate/70 dark:border-marca-tomateClaro/70'
          }`}
        >
          <span className="text-xs font-bold text-stone-700 dark:text-[#E5DDD4] block">
            Ganancia real
          </span>
          <span
            className={`font-titular text-2xl sm:text-3xl font-bold block leading-tight mt-1 ${
              resumen.gananciaNeta >= 0
                ? 'text-[#465800] dark:text-[#C0D873]'
                : 'text-marca-tomate dark:text-marca-tomateClaro'
            }`}
          >
            {resumen.gananciaNeta < 0
              ? `-$${Math.abs(resumen.gananciaNeta).toLocaleString('es-AR')}`
              : `$${resumen.gananciaNeta.toLocaleString('es-AR')}`}
          </span>
        </div>
      </div>

      {/* Métricas secundarias: Por cobrar, Venta promedio, Volumen y margen */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        <div className={`${CLASE_TARJETA} p-4`}>
          <span className="text-xs font-semibold text-stone-600 dark:text-[#B8AFA6] block">
            Por cobrar
          </span>
          <span
            className={`font-titular text-xl sm:text-2xl font-bold block leading-tight mt-1 ${
              resumen.totalPendiente > 0
                ? 'text-marca-otono dark:text-[#FF9E6D]'
                : 'text-stone-900 dark:text-[#F5F2E4]'
            }`}
          >
            ${resumen.totalPendiente.toLocaleString('es-AR')}
          </span>
        </div>

        <div className={`${CLASE_TARJETA} p-4`}>
          <span className="text-xs font-semibold text-stone-600 dark:text-[#B8AFA6] block">
            Venta promedio
          </span>
          <span className="font-titular text-xl sm:text-2xl font-bold text-stone-900 dark:text-[#F5F2E4] block leading-tight mt-1">
            ${resumen.ticketPromedio.toLocaleString('es-AR')}
          </span>
          <span className="text-xs text-stone-600 dark:text-[#B8AFA6] mt-0.5 block">
            {resumen.totalVentas} {resumen.totalVentas === 1 ? 'venta' : 'ventas'}
          </span>
        </div>

        <div className={`${CLASE_TARJETA} p-4`}>
          <span className="text-xs font-semibold text-stone-600 dark:text-[#B8AFA6] block">
            Margen del mes
          </span>
          <span
            className={`font-titular text-xl sm:text-2xl font-bold block leading-tight mt-1 ${
              resumen.margenPorcentaje >= 30
                ? 'text-[#465800] dark:text-[#C0D873]'
                : resumen.margenPorcentaje > 0
                ? 'text-marca-otono dark:text-[#FF9E6D]'
                : 'text-marca-tomate dark:text-marca-tomateClaro'
            }`}
          >
            {resumen.margenPorcentaje}%
          </span>
          <span className="text-xs text-stone-600 dark:text-[#B8AFA6] mt-0.5 block">
            {totalPorcionesDespachadas.toLocaleString('es-AR')} unidades vendidas
          </span>
        </div>
      </div>

      {/* Objetivo del mes */}
      <div className={`${CLASE_TARJETA} p-4 sm:p-5 space-y-3`}>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h3 className="font-titular text-base font-bold text-stone-900 dark:text-[#F5F2E4]">
              Objetivo del mes
            </h3>
            <p className="text-xs text-stone-600 dark:text-[#B8AFA6] mt-0.5">
              {resumen.etiquetaPeriodo}
            </p>
          </div>

          <div className="flex items-center gap-3 self-start sm:self-auto">
            <span className="font-titular text-base sm:text-lg font-bold text-marca-canela dark:text-marca-canelaClaro">
              ${resumen.metaRetiro.toLocaleString('es-AR')}
            </span>
            <button
              type="button"
              onClick={() => setModalEditarMetaAbierto(true)}
              aria-label={`Editar objetivo mensual para ${resumen.etiquetaPeriodo}`}
              className="inline-flex items-center justify-center font-semibold rounded-lg px-3 py-1.5 text-xs text-marca-canela dark:text-marca-canelaClaro border border-marca-canela/50 dark:border-marca-canelaClaro/50 bg-white dark:bg-[#1A1715] hover:bg-marca-canela/10 active:bg-marca-canela/20 active:scale-[0.98] transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              Editar objetivo
            </button>
          </div>
        </div>

        <div className="w-full bg-stone-200 dark:bg-[#1A1715] rounded-full h-3 overflow-hidden border border-stone-300/80 dark:border-[#3A332E]">
          <div
            className={`h-full rounded-full transition-all duration-500 ${
              metaCumplida ? 'bg-emerald-600 dark:bg-[#C0D873]' : 'bg-marca-canela dark:bg-marca-canelaClaro'
            }`}
            style={{ width: `${Math.min(100, Math.max(0, resumen.porcentajeMeta))}%` }}
          />
        </div>

        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-1 text-xs text-stone-600 dark:text-[#B8AFA6]">
          <span>
            Avance:{' '}
            <strong
              className={
                metaCumplida
                  ? 'text-[#465800] dark:text-[#C0D873] font-bold'
                  : 'text-stone-900 dark:text-[#F5F2E4] font-bold'
              }
            >
              {resumen.porcentajeMeta}%
            </strong>
          </span>
          <span>
            {metaCumplida ? (
              <strong className="text-[#465800] dark:text-[#C0D873]">Objetivo cumplido</strong>
            ) : (
              <>
                Falta:{' '}
                <strong className="text-stone-900 dark:text-[#F5F2E4]">
                  ${resumen.faltaParaMeta.toLocaleString('es-AR')}
                </strong>
              </>
            )}
          </span>
        </div>
      </div>

      {/* Ranking de productos y desglose de gastos */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Más vendidos (sin tarjeta duplicada de Plato Estrella) */}
        <div className={`${CLASE_TARJETA} p-4 sm:p-5 space-y-3`}>
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-titular text-base font-bold text-stone-900 dark:text-[#F5F2E4]">
              Productos más vendidos
            </h3>
            <span className="text-xs font-medium text-stone-600 dark:text-[#B8AFA6]">
              {resumen.topProductos.length} {resumen.topProductos.length === 1 ? 'producto' : 'productos'}
            </span>
          </div>

          {resumen.topProductos.length === 0 ? (
            <div className="py-8 px-4 text-center space-y-2">
              <img
                src="/personajes/Recurso 7.svg"
                alt="Ilustración obrador sin ventas"
                className="w-16 h-16 mx-auto opacity-85 object-contain"
              />
              <p className="text-xs font-semibold text-stone-600 dark:text-[#B8AFA6]">
                No hay ventas registradas en este período.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-stone-200 dark:divide-[#3A332E]">
              {resumen.topProductos.map((prod, index) => {
                const porcentajeBarra = Math.min(
                  100,
                  Math.round((prod.unidadesVendidas / maxUnidadesVendidas) * 100)
                );

                return (
                  <div key={prod.productoId} className="py-2.5 first:pt-0 last:pb-0 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 ${
                            index === 0
                              ? 'bg-amber-200 dark:bg-amber-900/60 text-amber-950 dark:text-amber-200'
                              : 'bg-stone-200 dark:bg-[#2E2925] text-stone-700 dark:text-[#D7CFC7]'
                          }`}
                        >
                          {index + 1}
                        </span>
                        <span className="text-xs font-bold text-stone-900 dark:text-[#F5F2E4] truncate">
                          {prod.nombreProducto}
                        </span>
                      </div>

                      <div className="text-right shrink-0 flex items-center gap-2">
                        <span className="text-xs text-stone-600 dark:text-[#B8AFA6]">
                          {prod.unidadesVendidas} {prod.unidadVenta || 'unid'}
                        </span>
                        <span className="text-xs font-bold text-[#465800] dark:text-[#C0D873]">
                          ${prod.facturacionTotal.toLocaleString('es-AR')}
                        </span>
                      </div>
                    </div>

                    <div className="w-full bg-stone-200 dark:bg-[#1A1715] rounded-full h-1.5 overflow-hidden">
                      <div
                        className="bg-marca-canela dark:bg-marca-canelaClaro h-1.5 rounded-full transition-all duration-300"
                        style={{ width: `${porcentajeBarra}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Desglose de gastos por rubro */}
        <div className={`${CLASE_TARJETA} p-4 sm:p-5 space-y-3`}>
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-titular text-base font-bold text-stone-900 dark:text-[#F5F2E4]">
              Gastos por categoría
            </h3>
            <span className="font-titular text-sm font-bold text-marca-tomate dark:text-marca-tomateClaro">
              ${resumen.totalGastos.toLocaleString('es-AR')}
            </span>
          </div>

          {resumen.desgloseGastos.length === 0 ? (
            <div className="py-8 px-4 text-center space-y-2">
              <img
                src="/personajes/Recurso 8.svg"
                alt="Ilustración obrador sin gastos"
                className="w-16 h-16 mx-auto opacity-85 object-contain"
              />
              <p className="text-xs font-semibold text-stone-600 dark:text-[#B8AFA6]">
                No hay gastos registrados en este período.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {resumen.desgloseGastos.map((gasto) => (
                <div key={gasto.categoria} className="space-y-1">
                  <div className="flex justify-between items-center text-xs">
                    <span className="font-semibold text-stone-800 dark:text-[#E5DDD4]">
                      {gasto.categoria}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-stone-900 dark:text-[#F5F2E4]">
                        ${gasto.monto.toLocaleString('es-AR')}
                      </span>
                      <span className="text-xs text-stone-600 dark:text-[#B8AFA6] font-semibold">
                        {gasto.porcentaje}%
                      </span>
                    </div>
                  </div>
                  <div className="w-full bg-stone-200 dark:bg-[#1A1715] rounded-full h-2 overflow-hidden">
                    <div
                      className="bg-marca-tomate dark:bg-marca-tomateClaro h-2 rounded-full transition-all duration-300"
                      style={{ width: `${Math.min(100, gasto.porcentaje)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Modal para editar objetivo mensual */}
      <ModalEditarMetaMensual
        abierto={modalEditarMetaAbierto}
        periodo={periodoSeleccionado}
        valorActual={metaRetiro}
        onCerrar={() => setModalEditarMetaAbierto(false)}
        onGuardar={handleGuardarNuevaMeta}
      />
    </section>
  );
};
