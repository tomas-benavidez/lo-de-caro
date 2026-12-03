import React, { useState, useMemo } from 'react';
import {
  Gasto,
  ResumenGastos,
  CategoriaGastoFiltro,
  MetodoPagoGasto,
} from '../../domain/models/gasto.ts';
import { filtrarGastos } from '../../domain/services/gastoServicio.ts';
import { formatearFechaArgentina } from '../../domain/utils/fechas.ts';

export interface ListaGastosProps {
  gastos: Gasto[];
  resumen: ResumenGastos;
  cargando: boolean;
  error: string | null;
  onAbrirNuevoGasto: () => void;
  onEditarGasto?: (gasto: Gasto) => void;
  onEliminarGasto: (gasto: Gasto) => void;
  onReintentar: () => void;
}

const CLASE_TARJETA =
  'bg-white dark:bg-[#24201D] border border-stone-300/90 dark:border-[#3A332E] shadow-[0_1px_3px_rgba(28,25,23,0.08)] dark:shadow-none rounded-xl';

const CATEGORIAS_FILTRO: { valor: CategoriaGastoFiltro; etiqueta: string }[] = [
  { valor: 'Todas', etiqueta: 'Todas' },
  { valor: 'Materia Prima', etiqueta: 'Insumos' },
  { valor: 'Packaging', etiqueta: 'Envases' },
  { valor: 'Servicios', etiqueta: 'Servicios' },
  { valor: 'Equipamiento', etiqueta: 'Equipamiento' },
  { valor: 'Otros', etiqueta: 'Otros' },
];

/**
 * Módulo de gastos con métricas por medio de pago y compras de insumos,
 * búsqueda y filtros rápidos.
 */
export const ListaGastos: React.FC<ListaGastosProps> = ({
  gastos,
  resumen,
  cargando,
  error,
  onAbrirNuevoGasto,
  onEditarGasto,
  onEliminarGasto,
  onReintentar,
}) => {
  const [categoriaFiltro, setCategoriaFiltro] = useState<CategoriaGastoFiltro>('Todas');
  const [metodoFiltro, setMetodoFiltro] = useState<'Todos' | MetodoPagoGasto>('Todos');
  const [busqueda, setBusqueda] = useState<string>('');

  const gastosFiltrados = useMemo(() => {
    return filtrarGastos(gastos, categoriaFiltro, metodoFiltro, busqueda);
  }, [gastos, categoriaFiltro, metodoFiltro, busqueda]);

  const estiloInput =
    'w-full min-w-0 bg-white dark:bg-[#1A1715] border border-stone-300 dark:border-[#4A413B] rounded-xl py-2.5 pr-4 pl-10 text-sm text-stone-900 dark:text-[#F5F2E4] placeholder:text-stone-500 dark:placeholder:text-[#8E857D] ' +
    'hover:border-stone-400 dark:hover:border-[#63574F] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro ' +
    'focus-visible:border-marca-canela active:border-marca-canela dark:active:border-marca-canelaClaro disabled:bg-stone-100 dark:disabled:bg-[#151210] disabled:cursor-not-allowed ' +
    'shadow-sm transition-colors';

  if (cargando && gastos.length === 0) {
    return (
      <div className="space-y-4 py-4" role="status" aria-label="Cargando gastos del obrador">
        <div className="h-14 bg-stone-200/80 dark:bg-[#2E2925] animate-pulse rounded-xl" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="h-20 bg-stone-200/80 dark:bg-[#2E2925] animate-pulse rounded-xl" />
          <div className="h-20 bg-stone-200/80 dark:bg-[#2E2925] animate-pulse rounded-xl" />
          <div className="h-20 bg-stone-200/80 dark:bg-[#2E2925] animate-pulse rounded-xl" />
          <div className="h-20 bg-stone-200/80 dark:bg-[#2E2925] animate-pulse rounded-xl" />
        </div>
        <div className="h-24 bg-stone-200/80 dark:bg-[#2E2925] animate-pulse rounded-xl" />
        <span className="sr-only">Cargando gastos...</span>
      </div>
    );
  }

  if (error && gastos.length === 0) {
    return (
      <div
        role="alert"
        className="p-5 bg-red-50 dark:bg-[#3A1C19] border border-marca-tomate/35 dark:border-[#7A2F27] rounded-xl text-stone-900 dark:text-[#F5F2E4] space-y-3 my-4 shadow-sm text-center"
      >
        <div className="flex items-center justify-center gap-2 text-marca-tomate dark:text-[#F7A399] font-semibold text-sm">
          <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
          <span>No pudimos cargar los datos de gastos</span>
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
    <section className="space-y-4" aria-label="Módulo de Gastos y Egresos del Obrador">
      {error && gastos.length > 0 && (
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
            Gastos
          </h2>
          <p className="text-xs sm:text-sm text-stone-600 dark:text-[#B8AFA6] mt-0.5">
            {resumen.cantidadGastos} {resumen.cantidadGastos === 1 ? 'gasto registrado' : 'gastos registrados'}
          </p>
        </div>

        <button
          type="button"
          onClick={onAbrirNuevoGasto}
          disabled={cargando}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-marca-tomate hover:bg-marca-tomate/90 active:bg-[#9f1f13] active:scale-[0.98] text-white font-bold text-sm shadow-sm transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-tomate dark:focus-visible:ring-marca-tomateClaro focus-visible:ring-offset-2 focus-visible:ring-offset-[#F3EFE0] dark:focus-visible:ring-offset-[#181513] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer shrink-0"
          aria-label="Registrar nuevo gasto o compra de insumos"
        >
          <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5} aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
          </svg>
          <span>Nuevo Gasto</span>
        </button>
      </div>

      {/* 4 KPIs claros */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className={`${CLASE_TARJETA} p-4`}>
          <span className="block text-xs font-semibold text-stone-600 dark:text-[#B8AFA6]">
            Total gastado
          </span>
          <span className="font-titular text-xl sm:text-2xl font-bold text-marca-tomate dark:text-marca-tomateClaro block leading-tight mt-1">
            ${resumen.totalGastos.toLocaleString('es-AR')}
          </span>
        </div>

        <div className={`${CLASE_TARJETA} p-4`}>
          <span className="block text-xs font-semibold text-stone-600 dark:text-[#B8AFA6]">
            En efectivo
          </span>
          <span className="font-titular text-xl sm:text-2xl font-bold text-stone-900 dark:text-[#F5F2E4] block leading-tight mt-1">
            ${resumen.totalEfectivo.toLocaleString('es-AR')}
          </span>
        </div>

        <div className={`${CLASE_TARJETA} p-4`}>
          <span className="block text-xs font-semibold text-stone-600 dark:text-[#B8AFA6]">
            Por transferencia
          </span>
          <span className="font-titular text-xl sm:text-2xl font-bold text-stone-900 dark:text-[#F5F2E4] block leading-tight mt-1">
            ${resumen.totalTransferencia.toLocaleString('es-AR')}
          </span>
        </div>

        <div className={`${CLASE_TARJETA} p-4`}>
          <span className="block text-xs font-semibold text-stone-600 dark:text-[#B8AFA6]">
            Compras de insumos
          </span>
          <span className="font-titular text-xl sm:text-2xl font-bold text-marca-canela dark:text-marca-canelaClaro block leading-tight mt-1">
            ${resumen.totalMateriaPrima.toLocaleString('es-AR')}
          </span>
        </div>
      </div>

      {/* Buscador y filtros simplificados */}
      <div className="space-y-3">
        <div className="relative w-full">
          <label htmlFor="input-buscar-gastos" className="sr-only">
            Buscar gastos por concepto o detalle
          </label>
          <div className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none text-stone-500 dark:text-[#B8AFA6]">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          </div>
          <input
            id="input-buscar-gastos"
            name="buscarGastos"
            type="search"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar gasto por concepto o insumo..."
            className={estiloInput}
            aria-label="Buscar gastos por concepto"
          />
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 scrollbar-none" role="group" aria-label="Filtrar por categoría">
            {CATEGORIAS_FILTRO.map((cat) => {
              const activo = categoriaFiltro === cat.valor;
              return (
                <button
                  key={cat.valor}
                  type="button"
                  disabled={cargando}
                  aria-pressed={activo}
                  onClick={() => setCategoriaFiltro(cat.valor)}
                  className={`px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold whitespace-nowrap transition-all duration-150 select-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed ${
                    activo
                      ? 'bg-marca-canela text-white shadow-sm'
                      : 'bg-white dark:bg-[#24201D] text-stone-700 dark:text-[#D7CFC7] border border-stone-300/90 dark:border-[#3A332E] hover:bg-stone-100 dark:hover:bg-[#2E2925] active:bg-stone-200'
                  }`}
                >
                  {cat.etiqueta}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5 text-xs shrink-0" role="group" aria-label="Filtrar por medio de pago">
            {(['Todos', 'Efectivo', 'Transferencia'] as const).map((metodo) => {
              const activo = metodoFiltro === metodo;
              return (
                <button
                  key={metodo}
                  type="button"
                  disabled={cargando}
                  aria-pressed={activo}
                  onClick={() => setMetodoFiltro(metodo)}
                  className={`px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-700 dark:focus-visible:ring-[#F5F2E4] active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed ${
                    activo
                      ? 'bg-stone-900 dark:bg-[#F5F2E4] text-white dark:text-stone-900 shadow-sm'
                      : 'bg-white dark:bg-[#24201D] text-stone-700 dark:text-[#D7CFC7] border border-stone-300/90 dark:border-[#3A332E] hover:bg-stone-100 dark:hover:bg-[#2E2925] active:bg-stone-200'
                  }`}
                >
                  {metodo}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Listado de gastos o estado vacío */}
      {gastosFiltrados.length === 0 ? (
        <div className={`${CLASE_TARJETA} text-center py-10 px-4 space-y-3`}>
          <img
            src="/personajes/Recurso 9.svg"
            alt="Ilustración oficial de gastos y compras"
            className="w-20 h-20 mx-auto opacity-90 object-contain"
          />
          <p className="text-stone-900 dark:text-[#F5F2E4] font-bold text-base">
            {busqueda || categoriaFiltro !== 'Todas' || metodoFiltro !== 'Todos'
              ? 'No se encontraron gastos con los filtros aplicados'
              : 'Todavía no registraste gastos'}
          </p>
          <p className="text-stone-600 dark:text-[#B8AFA6] text-xs sm:text-sm max-w-md mx-auto">
            {busqueda || categoriaFiltro !== 'Todas' || metodoFiltro !== 'Todos'
              ? 'Probá cambiando la categoría, medio de pago o búsqueda.'
              : 'Anotá compras de insumos, envases o servicios para llevar el control real.'}
          </p>
          {busqueda || categoriaFiltro !== 'Todas' || metodoFiltro !== 'Todos' ? (
            <button
              type="button"
              onClick={() => {
                setBusqueda('');
                setCategoriaFiltro('Todas');
                setMetodoFiltro('Todos');
              }}
              className="inline-flex items-center justify-center font-semibold rounded-lg px-3.5 py-2 text-xs bg-stone-100 dark:bg-[#2E2925] text-stone-800 dark:text-[#F5F2E4] hover:bg-stone-200 dark:hover:bg-[#3A332E] active:bg-stone-300 dark:active:bg-[#4A413B] active:scale-[0.98] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              Limpiar filtros
            </button>
          ) : (
            <button
              type="button"
              onClick={onAbrirNuevoGasto}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-marca-tomate hover:bg-marca-tomate/90 active:bg-[#9f1f13] active:scale-[0.98] text-white font-bold text-xs sm:text-sm shadow-sm transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-tomate dark:focus-visible:ring-marca-tomateClaro disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              + Cargar primer gasto
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {gastosFiltrados.map((gasto) => {
            const etiquetaCategoria =
              gasto.categoria === 'Materia Prima'
                ? 'Insumos'
                : gasto.categoria === 'Packaging'
                ? 'Envases'
                : gasto.categoria;

            return (
              <div
                key={gasto.id}
                className={`${CLASE_TARJETA} p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4`}
              >
                <div className="space-y-1.5 flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-stone-600 dark:text-[#B8AFA6]">
                    <span className="font-medium">{formatearFechaArgentina(gasto.fecha)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-stone-800 dark:text-[#E5DDD4]">
                      {etiquetaCategoria}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{gasto.metodoPago}</span>
                  </div>

                  <h3 className="font-titular text-base sm:text-lg font-bold text-stone-900 dark:text-[#F5F2E4] truncate">
                    {gasto.concepto}
                  </h3>

                  {gasto.compraMateriaPrima && (
                    <div className="pt-2 border-t border-stone-200 dark:border-[#3A332E] text-xs text-stone-700 dark:text-[#D7CFC7]">
                      <span className="font-semibold text-marca-canela dark:text-marca-canelaClaro">
                        Stock sumado:{' '}
                      </span>
                      <span>
                        +{gasto.compraMateriaPrima.cantidadComprada}{' '}
                        {gasto.compraMateriaPrima.unidadMedida} de{' '}
                        {gasto.compraMateriaPrima.nombreMateriaPrima}
                      </span>
                      {gasto.compraMateriaPrima.nuevoCostoUnitario && (
                        <span className="text-stone-600 dark:text-[#B8AFA6]">
                          {' '}
                          (a ${gasto.compraMateriaPrima.nuevoCostoUnitario.toLocaleString('es-AR')}/
                          {gasto.compraMateriaPrima.unidadMedida})
                        </span>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-3 pt-3 sm:pt-0 border-t sm:border-t-0 border-stone-200 dark:border-[#3A332E] shrink-0">
                  <span className="font-titular text-xl sm:text-2xl font-bold text-marca-tomate dark:text-marca-tomateClaro leading-tight">
                    -${gasto.monto.toLocaleString('es-AR')}
                  </span>

                  <div className="flex items-center gap-1.5">
                    {onEditarGasto && (
                      <button
                        type="button"
                        disabled={cargando}
                        onClick={() => onEditarGasto(gasto)}
                        aria-label={`Editar gasto ${gasto.concepto}`}
                        className="px-3 py-1.5 min-h-[36px] text-xs font-semibold text-stone-800 dark:text-[#F5F2E4] bg-stone-100 dark:bg-[#2E2925] hover:bg-stone-200 dark:hover:bg-[#3A332E] active:scale-[0.98] rounded-lg border border-stone-300/80 dark:border-[#4A413B] transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer inline-flex items-center gap-1"
                      >
                        <span>Editar</span>
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={cargando}
                      onClick={() => onEliminarGasto(gasto)}
                      aria-label={`Anular gasto ${gasto.concepto}`}
                      className="px-3 py-1.5 min-h-[36px] text-xs font-semibold text-marca-tomate dark:text-[#F7A399] bg-red-50 dark:bg-[#3A1C19] border border-marca-tomate/25 dark:border-[#7A2F27] hover:bg-marca-tomate hover:text-white dark:hover:bg-marca-tomate dark:hover:text-white active:scale-[0.98] rounded-lg transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-tomate dark:focus-visible:ring-marca-tomateClaro disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                    >
                      Anular
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
