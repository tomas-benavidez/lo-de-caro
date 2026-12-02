import React, { useState, useMemo } from 'react';
import { MateriaPrima } from '../../domain/models/materiaPrima.ts';
import { Gasto } from '../../domain/models/gasto.ts';
import { evaluarEstadoStock } from '../../domain/services/calculadorCostos.ts';
import { formatearFechaArgentina } from '../../domain/utils/fechas.ts';

export interface ListaMateriasPrimasProps {
  materiasPrimas: MateriaPrima[];
  gastos?: Gasto[];
  cargando: boolean;
  error: string | null;
  onAbrirNuevoModal: () => void;
  onEditar?: (materiaPrima: MateriaPrima) => void;
  onEliminar?: (materiaPrima: MateriaPrima) => void;
  onReintentar?: () => void;
}

const CLASE_TARJETA =
  'bg-white dark:bg-[#24201D] border border-stone-300/90 dark:border-[#3A332E] shadow-[0_1px_3px_rgba(28,25,23,0.08)] dark:shadow-none rounded-xl';

/**
 * Formatea valores numéricos a moneda argentina ($ 1.250,50).
 */
function formatearMoneda(valor: number): string {
  return new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(valor);
}

/**
 * Listado de materias primas e insumos con KPIs, filtro de reposición,
 * búsqueda rápida y cronología de precios de compra.
 */
export const ListaMateriasPrimas: React.FC<ListaMateriasPrimasProps> = ({
  materiasPrimas,
  gastos = [],
  cargando,
  error,
  onAbrirNuevoModal,
  onEditar,
  onEliminar,
  onReintentar,
}) => {
  const [busqueda, setBusqueda] = useState('');
  const [soloReponer, setSoloReponer] = useState(false);
  const [historialExpandido, setHistorialExpandido] = useState<Record<string, boolean>>({});

  const toggleHistorial = (id: string) => {
    setHistorialExpandido((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  const materiasFiltradas = useMemo(() => {
    const termino = busqueda.trim().toLowerCase();
    return materiasPrimas.filter((m) => {
      const coincideTexto = !termino || m.nombre.toLowerCase().includes(termino);
      if (!coincideTexto) return false;
      if (soloReponer) {
        return evaluarEstadoStock(m.stockActual, m.stockMinimo) === 'REPONER';
      }
      return true;
    });
  }, [materiasPrimas, busqueda, soloReponer]);

  const metricas = useMemo(() => {
    const total = materiasPrimas.length;
    let saludables = 0;
    let reponer = 0;
    let valorizado = 0;

    for (const m of materiasPrimas) {
      const estado = evaluarEstadoStock(m.stockActual, m.stockMinimo);
      if (estado === 'OK') {
        saludables += 1;
      } else {
        reponer += 1;
      }
      const stockVal = Math.max(0, m.stockActual);
      valorizado += stockVal * m.costoUnitario;
    }

    return {
      total,
      saludables,
      reponer,
      valorizado: Math.round(valorizado * 100) / 100,
    };
  }, [materiasPrimas]);

  if (cargando && materiasPrimas.length === 0) {
    return (
      <div className="space-y-4 py-4" role="status" aria-label="Cargando materias primas">
        <div className="h-14 bg-stone-200/80 dark:bg-[#2E2925] animate-pulse rounded-xl" />
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
          <div className="col-span-2 sm:col-span-1 h-20 bg-stone-200/80 dark:bg-[#2E2925] animate-pulse rounded-xl" />
          <div className="h-20 bg-stone-200/80 dark:bg-[#2E2925] animate-pulse rounded-xl" />
          <div className="h-20 bg-stone-200/80 dark:bg-[#2E2925] animate-pulse rounded-xl" />
        </div>
        <div className="h-11 bg-stone-200/80 dark:bg-[#2E2925] animate-pulse rounded-xl" />
        <div className="h-24 bg-stone-200/80 dark:bg-[#2E2925] animate-pulse rounded-xl" />
        <div className="h-24 bg-stone-200/80 dark:bg-[#2E2925] animate-pulse rounded-xl" />
        <span className="sr-only">Cargando materias primas...</span>
      </div>
    );
  }

  if (error && materiasPrimas.length === 0) {
    return (
      <div
        role="alert"
        className="p-5 bg-red-50 dark:bg-[#3A1C19] border border-marca-tomate/35 dark:border-[#7A2F27] rounded-xl text-stone-900 dark:text-[#F5F2E4] space-y-3 my-4 shadow-sm"
      >
        <div className="flex items-center gap-2 text-marca-tomate dark:text-[#F7A399] font-semibold text-sm">
          <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
          <span>Error de conexión</span>
        </div>
        <p className="text-xs text-stone-700 dark:text-[#E5DDD4]">{error}</p>
        {onReintentar && (
          <button
            type="button"
            onClick={onReintentar}
            className="inline-flex items-center justify-center font-semibold rounded-lg transition-all duration-150 select-none px-3.5 py-2 text-xs bg-white dark:bg-[#24201D] text-marca-canela dark:text-marca-canelaClaro border border-marca-canela dark:border-marca-canelaClaro hover:bg-marca-canela/10 active:bg-marca-canela/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            Reintentar
          </button>
        )}
      </div>
    );
  }

  return (
    <section className="space-y-4" aria-label="Módulo de Materias Primas e Insumos">
      {error && materiasPrimas.length > 0 && (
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
          {onReintentar && (
            <button
              type="button"
              onClick={onReintentar}
              disabled={cargando}
              className="self-start sm:self-auto px-3 py-1.5 text-xs font-semibold rounded-lg bg-white dark:bg-[#24201D] text-marca-canela dark:text-marca-canelaClaro border border-marca-canela/50 dark:border-marca-canelaClaro/50 hover:bg-marca-canela/10 active:bg-marca-canela/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer shrink-0"
            >
              Reintentar
            </button>
          )}
        </div>
      )}

      {/* Cabecera unificada sin caja */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-titular text-2xl sm:text-3xl font-bold text-stone-900 dark:text-[#F5F2E4] tracking-tight">
            Materias Primas
          </h2>
          <p className="text-xs sm:text-sm text-stone-600 dark:text-[#B8AFA6] mt-0.5">
            {materiasPrimas.length} {materiasPrimas.length === 1 ? 'insumo registrado' : 'insumos registrados'}
          </p>
        </div>

        <button
          type="button"
          onClick={onAbrirNuevoModal}
          disabled={cargando}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-marca-tomate hover:bg-marca-tomate/90 active:bg-[#9f1f13] active:scale-[0.98] text-white font-bold text-sm shadow-sm transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-tomate dark:focus-visible:ring-marca-tomateClaro focus-visible:ring-offset-2 focus-visible:ring-offset-[#F3EFE0] dark:focus-visible:ring-offset-[#181513] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer shrink-0"
          aria-label="Registrar nueva materia prima"
        >
          <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5} aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
          </svg>
          <span>Nuevo Insumo</span>
        </button>
      </div>

      {/* 3 KPIs limpios (Para reponer es clicable para filtrar) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
        <div className={`${CLASE_TARJETA} col-span-2 sm:col-span-1 p-4`}>
          <span className="block text-xs font-semibold text-stone-600 dark:text-[#B8AFA6]">
            Dinero en insumos
          </span>
          <div className="font-titular text-xl sm:text-2xl font-bold text-stone-900 dark:text-[#F5F2E4] mt-1 truncate">
            {formatearMoneda(metricas.valorizado)}
          </div>
        </div>

        <div className={`${CLASE_TARJETA} p-4`}>
          <span className="block text-xs font-semibold text-stone-600 dark:text-[#B8AFA6]">
            En stock
          </span>
          <div className="font-titular text-xl sm:text-2xl font-bold text-[#465800] dark:text-[#C0D873] mt-1">
            {metricas.saludables}{' '}
            <span className="text-xs sm:text-sm font-normal text-stone-600 dark:text-[#B8AFA6]">
              / {metricas.total}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setSoloReponer((prev) => !prev)}
          aria-pressed={soloReponer}
          disabled={cargando}
          className={`${CLASE_TARJETA} p-4 text-left transition-all duration-150 cursor-pointer
            hover:border-marca-otono/70 hover:bg-stone-50 dark:hover:bg-[#2B2622]
            active:scale-[0.98]
            focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-otono focus-visible:ring-offset-2 focus-visible:ring-offset-[#F3EFE0] dark:focus-visible:ring-offset-[#181513]
            disabled:opacity-50 disabled:cursor-not-allowed
            ${soloReponer ? 'border-marca-otono ring-2 ring-marca-otono/35 dark:border-marca-otono' : ''}`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="block text-xs font-semibold text-stone-600 dark:text-[#B8AFA6]">
              Para reponer
            </span>
            {soloReponer && (
              <span className="text-[11px] font-bold text-marca-otono dark:text-[#FF9E6D]">
                Filtrado
              </span>
            )}
          </div>
          <div
            className={`font-titular text-xl sm:text-2xl font-bold mt-1 ${
              metricas.reponer > 0
                ? 'text-marca-otono dark:text-[#FF9E6D]'
                : 'text-stone-900 dark:text-[#F5F2E4]'
            }`}
          >
            {metricas.reponer}
          </div>
        </button>
      </div>

      {/* Buscador directo sin tarjeta contenedora */}
      <div className="relative w-full">
        <label htmlFor="buscador-materias-primas" className="sr-only">
          Buscar materia prima por nombre
        </label>
        <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-stone-500 dark:text-[#B8AFA6]">
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
        </div>
        <input
          id="buscador-materias-primas"
          type="search"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          placeholder="Buscar ingrediente..."
          className="w-full min-w-0 pl-10 pr-4 py-2.5 text-sm rounded-xl bg-white dark:bg-[#1A1715] text-stone-900 dark:text-[#F5F2E4] border border-stone-300 dark:border-[#4A413B] placeholder-stone-500 dark:placeholder-[#8E857D] shadow-sm transition-colors duration-150 hover:border-stone-400 dark:hover:border-[#63574F] active:border-marca-canela dark:active:border-marca-canelaClaro focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro focus-visible:border-marca-canela disabled:opacity-50 disabled:bg-stone-100 dark:disabled:bg-[#151210] disabled:cursor-not-allowed"
        />
      </div>

      {/* Listado de insumos o estado vacío */}
      {materiasFiltradas.length === 0 ? (
        <div className={`${CLASE_TARJETA} text-center py-10 px-6 flex flex-col items-center justify-center`}>
          <img
            src="/personajes/Recurso 8.svg"
            alt="Ilustración despensa"
            className="w-16 h-16 object-contain opacity-90 mb-3"
          />
          <h3 className="font-titular font-bold text-stone-900 dark:text-[#F5F2E4] text-base sm:text-lg">
            {busqueda || soloReponer
              ? 'No se encontraron insumos con ese filtro'
              : 'Todavía no hay materias primas registradas'}
          </h3>
          <p className="text-stone-600 dark:text-[#B8AFA6] text-xs sm:text-sm mt-1 max-w-sm">
            {busqueda || soloReponer
              ? 'Probá borrando el filtro para ver todos los insumos.'
              : 'Agregá los ingredientes para calcular los costos de tus recetas y controlar el stock.'}
          </p>
          {busqueda || soloReponer ? (
            <button
              type="button"
              onClick={() => {
                setBusqueda('');
                setSoloReponer(false);
              }}
              className="mt-4 px-3.5 py-2 text-xs font-semibold rounded-lg bg-stone-100 dark:bg-[#2E2925] hover:bg-stone-200 dark:hover:bg-[#3A332E] active:bg-stone-300 dark:active:bg-[#4A413B] active:scale-[0.98] text-stone-800 dark:text-[#F5F2E4] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              Ver todos los insumos
            </button>
          ) : (
            <button
              type="button"
              onClick={onAbrirNuevoModal}
              className="mt-4 inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-marca-tomate hover:bg-marca-tomate/90 active:bg-[#9f1f13] active:scale-[0.98] text-white font-bold text-sm shadow-sm transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-tomate dark:focus-visible:ring-marca-tomateClaro focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#24201D] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5} aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
              </svg>
              <span>Cargar primer insumo</span>
            </button>
          )}
        </div>
      ) : (
        <ul className="space-y-3" role="list">
          {materiasFiltradas.map((item) => {
            const estado = evaluarEstadoStock(item.stockActual, item.stockMinimo);
            const necesitaReposicion = estado === 'REPONER';

            const comprasInsumo = gastos
              .filter((g) => g.compraMateriaPrima?.materiaPrimaId === item.id)
              .map((g) => {
                const cantidad = Number(g.compraMateriaPrima?.cantidadComprada || 0);
                const nuevoCosto = g.compraMateriaPrima?.nuevoCostoUnitario;
                const costoCalculado =
                  nuevoCosto !== undefined && nuevoCosto !== null
                    ? Number(nuevoCosto)
                    : cantidad > 0
                    ? Math.round((Number(g.monto || 0) / cantidad) * 100) / 100
                    : item.costoUnitario;

                return {
                  id: g.id,
                  fecha: g.fecha,
                  fechaCreacion: g.fechaCreacion,
                  montoTotal: Number(g.monto || 0),
                  cantidadComprada: cantidad,
                  costoUnitario: costoCalculado,
                };
              })
              .sort(
                (a, b) =>
                  a.fecha.localeCompare(b.fecha) ||
                  (a.fechaCreacion || '').localeCompare(b.fechaCreacion || '') ||
                  a.id.localeCompare(b.id)
              );

            const comprasConVariacion = comprasInsumo.map((compra, index) => {
              let variacion: number | null = null;
              if (index > 0) {
                const anterior = comprasInsumo[index - 1].costoUnitario;
                if (anterior > 0) {
                  variacion = Math.round(((compra.costoUnitario - anterior) / anterior) * 1000) / 10;
                }
              }
              return { ...compra, variacion };
            });

            const cronologiaInversa = [...comprasConVariacion].reverse();
            const expandido = Boolean(historialExpandido[item.id]);

            return (
              <li
                key={item.id}
                className={`${CLASE_TARJETA} p-4 sm:p-5 transition-colors`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-titular font-bold text-stone-900 dark:text-[#F5F2E4] text-base sm:text-lg truncate">
                        {item.nombre}
                      </h3>
                      {necesitaReposicion && (
                        <span
                          className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-orange-50 dark:bg-[#3A2418] border border-marca-otono/40 text-marca-otono dark:text-[#FF9E6D] text-[11px] font-bold"
                          role="status"
                          aria-label="Stock bajo: requiere reposición"
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-marca-otono" aria-hidden="true" />
                          Reponer
                        </span>
                      )}
                    </div>

                    <div className="text-xs sm:text-sm text-stone-600 dark:text-[#B8AFA6] mt-1 flex items-center gap-2 flex-wrap">
                      <span>
                        Stock:{' '}
                        <strong
                          className={
                            necesitaReposicion
                              ? 'text-marca-tomate dark:text-marca-tomateClaro font-bold'
                              : 'text-stone-900 dark:text-[#F5F2E4] font-semibold'
                          }
                        >
                          {item.stockActual} {item.unidadMedida}
                        </strong>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        Mínimo: <strong className="text-stone-800 dark:text-[#E5DDD4]">{item.stockMinimo} {item.unidadMedida}</strong>
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-4 pt-3 sm:pt-0 border-t border-stone-200 dark:border-[#3A332E] sm:border-t-0 shrink-0">
                    <div className="text-left sm:text-right whitespace-nowrap">
                      <div className="font-titular text-lg sm:text-xl font-bold text-stone-900 dark:text-[#F5F2E4] tracking-tight">
                        {formatearMoneda(item.costoUnitario)}
                      </div>
                      <div className="text-xs text-stone-600 dark:text-[#B8AFA6]">
                        por {item.unidadMedida}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {onEditar && (
                        <button
                          type="button"
                          onClick={() => onEditar(item)}
                          disabled={cargando}
                          aria-label={`Editar ${item.nombre}`}
                          className="inline-flex items-center gap-1 px-3 py-1.5 min-h-[36px] rounded-lg bg-stone-100 dark:bg-[#2E2925] text-stone-800 dark:text-[#F5F2E4] border border-stone-300/80 dark:border-[#4A413B] text-xs font-semibold hover:bg-stone-200 dark:hover:bg-[#3A332E] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro disabled:opacity-50 disabled:cursor-not-allowed transition-all cursor-pointer"
                        >
                          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                          </svg>
                          <span>Editar</span>
                        </button>
                      )}

                      {onEliminar && (
                        <button
                          type="button"
                          onClick={() => onEliminar(item)}
                          disabled={cargando}
                          aria-label={`Eliminar ${item.nombre}`}
                          className="inline-flex items-center gap-1 px-3 py-1.5 min-h-[36px] rounded-lg bg-red-50 dark:bg-[#3A1C19] text-marca-tomate dark:text-[#F7A399] border border-marca-tomate/25 dark:border-[#7A2F27] text-xs font-semibold hover:bg-marca-tomate hover:text-white dark:hover:bg-marca-tomate dark:hover:text-white active:bg-red-800 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-tomate dark:focus-visible:ring-marca-tomateClaro disabled:opacity-50 disabled:cursor-not-allowed transition-all cursor-pointer"
                        >
                          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                          </svg>
                          <span>Eliminar</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Historial de Precios sin tarjeta anidada */}
                <div className="mt-3 pt-3 border-t border-stone-200 dark:border-[#3A332E] flex flex-col">
                  <button
                    type="button"
                    onClick={() => toggleHistorial(item.id)}
                    aria-expanded={expandido}
                    aria-controls={`historial-precios-${item.id}`}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-marca-canela dark:text-marca-canelaClaro hover:text-stone-900 dark:hover:text-[#F5F2E4] active:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro disabled:opacity-50 rounded px-1.5 py-1 transition-colors w-fit cursor-pointer"
                  >
                    <svg
                      className={`w-3.5 h-3.5 transition-transform duration-150 ${expandido ? 'rotate-90' : ''}`}
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth={2.5}
                      aria-hidden="true"
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                    </svg>
                    <span>
                      {expandido ? 'Ocultar historial de precios' : 'Historial de precios'} ({comprasInsumo.length})
                    </span>
                  </button>

                  {expandido && (
                    <div
                      id={`historial-precios-${item.id}`}
                      className="mt-2 pt-2 border-t border-stone-200 dark:border-[#3A332E] text-xs space-y-2 animate-fade-in"
                    >
                      {cronologiaInversa.length === 0 ? (
                        <p className="text-xs text-stone-600 dark:text-[#B8AFA6] py-1">
                          Todavía no hay compras registradas en Gastos para este insumo.
                        </p>
                      ) : (
                        <div className="divide-y divide-stone-200 dark:divide-[#3A332E]">
                          {cronologiaInversa.map((c) => (
                            <div key={c.id} className="py-2 flex items-center justify-between gap-3">
                              <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="font-bold text-stone-900 dark:text-[#F5F2E4] font-titular">
                                    {formatearMoneda(c.costoUnitario)}
                                  </span>
                                  <span className="text-stone-600 dark:text-[#B8AFA6]">
                                    por {item.unidadMedida}
                                  </span>
                                  {c.variacion !== null && (
                                    <span
                                      className={`inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-bold ${
                                        c.variacion > 0
                                          ? 'bg-red-50 dark:bg-[#3A1C19] text-marca-tomate dark:text-[#F7A399] border border-red-200 dark:border-[#7A2F27]'
                                          : c.variacion < 0
                                          ? 'bg-emerald-50 dark:bg-[#1B3326] text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                                          : 'bg-stone-100 dark:bg-[#2E2925] text-stone-700 dark:text-[#D7CFC7]'
                                      }`}
                                    >
                                      {c.variacion > 0 ? `+${c.variacion}%` : `${c.variacion}%`}
                                    </span>
                                  )}
                                  {c.variacion === null && (
                                    <span className="text-[11px] text-stone-600 dark:text-[#B8AFA6] font-medium">
                                      (Compra inicial)
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-stone-600 dark:text-[#B8AFA6] mt-0.5">
                                  {c.cantidadComprada} {item.unidadMedida} · Total: {formatearMoneda(c.montoTotal)}
                                </div>
                              </div>

                              <div className="text-[11px] font-medium text-stone-600 dark:text-[#B8AFA6] whitespace-nowrap text-right">
                                {formatearFechaArgentina(c.fecha)}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};
