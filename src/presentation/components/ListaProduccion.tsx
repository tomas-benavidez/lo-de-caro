import React, { useState, useMemo } from 'react';
import { LoteProduccion } from '../../domain/models/loteProduccion.ts';
import { Producto } from '../../domain/models/producto.ts';
import { clasificarStockCongelado } from '../../domain/services/produccionServicio.ts';
import { formatearFechaArgentina } from '../../domain/utils/fechas.ts';

export interface ListaProduccionProps {
  lotes: LoteProduccion[];
  productos: Producto[];
  cargando: boolean;
  error: string | null;
  onAbrirNuevoModal: () => void;
  onCocinarProducto?: (productoId: string) => void;
  onAjustarStock?: (producto: Producto) => void;
  onEditarLote?: (lote: LoteProduccion) => void;
  onEliminarLote?: (lote: LoteProduccion) => void;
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
 * Vista de producción con stock en freezer e historial de cocina.
 */
export const ListaProduccion: React.FC<ListaProduccionProps> = ({
  lotes,
  productos,
  cargando,
  error,
  onAbrirNuevoModal,
  onCocinarProducto,
  onAjustarStock,
  onEditarLote,
  onEliminarLote,
  onReintentar,
}) => {
  const [vistaActiva, setVistaActiva] = useState<'freezer' | 'historial'>('freezer');
  const [filtroStock, setFiltroStock] = useState<'todos' | 'reponer' | 'ok'>('todos');
  const [busqueda, setBusqueda] = useState('');

  const productosMap = useMemo(() => {
    const mapa = new Map<string, Producto>();
    for (const p of productos) {
      mapa.set(p.id, p);
    }
    return mapa;
  }, [productos]);

  const productosFiltrados = useMemo(() => {
    return productos.filter((p) => {
      const coincideBusqueda =
        !busqueda.trim() ||
        p.nombre.toLowerCase().includes(busqueda.trim().toLowerCase()) ||
        p.categoria.toLowerCase().includes(busqueda.trim().toLowerCase());

      const estado = clasificarStockCongelado(p.stockActual, p.stockMinimo);
      const coincideEstado =
        filtroStock === 'todos' ||
        (filtroStock === 'reponer' && (estado === 'SIN_STOCK' || estado === 'REPONER')) ||
        (filtroStock === 'ok' && estado === 'SALUDABLE');

      return coincideBusqueda && coincideEstado;
    });
  }, [productos, busqueda, filtroStock]);

  const lotesFiltrados = useMemo(() => {
    return lotes.filter((l) => {
      if (!busqueda.trim()) return true;
      const q = busqueda.trim().toLowerCase();
      return (
        l.nombreProducto.toLowerCase().includes(q) ||
        (l.categoria && l.categoria.toLowerCase().includes(q)) ||
        (l.observaciones && l.observaciones.toLowerCase().includes(q)) ||
        l.fecha.includes(q)
      );
    });
  }, [lotes, busqueda]);

  const resumenFreezer = useMemo(() => {
    let sinStock = 0;
    let reponer = 0;
    let saludables = 0;
    for (const p of productos) {
      const estado = clasificarStockCongelado(p.stockActual, p.stockMinimo);
      if (estado === 'SIN_STOCK') sinStock++;
      else if (estado === 'REPONER') reponer++;
      else saludables++;
    }
    return { sinStock, reponer, saludables, totalCriticos: sinStock + reponer };
  }, [productos]);

  if (cargando && lotes.length === 0 && productos.length === 0) {
    return (
      <div className="space-y-4 py-4" role="status" aria-label="Cargando datos de producción">
        <div className="h-14 bg-stone-200/80 dark:bg-[#2E2925] animate-pulse rounded-xl" />
        <div className="h-11 bg-stone-200/80 dark:bg-[#2E2925] animate-pulse rounded-xl" />
        <div className="h-32 bg-stone-200/80 dark:bg-[#2E2925] animate-pulse rounded-xl" />
        <div className="h-32 bg-stone-200/80 dark:bg-[#2E2925] animate-pulse rounded-xl" />
        <span className="sr-only">Cargando datos de producción y freezer...</span>
      </div>
    );
  }

  if (error && lotes.length === 0 && productos.length === 0) {
    return (
      <div
        role="alert"
        className="p-5 bg-red-50 dark:bg-[#3A1C19] border border-marca-tomate/35 dark:border-[#7A2F27] rounded-xl text-stone-900 dark:text-[#F5F2E4] space-y-3 my-4 shadow-sm"
      >
        <div className="flex items-center gap-2 text-marca-tomate dark:text-[#F7A399] font-semibold text-sm">
          <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
          <span className="font-bold">Error al cargar producción y freezer</span>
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
    <section className="space-y-4" aria-label="Módulo de Producción y Stock de Congelados">
      {error && (lotes.length > 0 || productos.length > 0) && (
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
            Producción
          </h2>
          <p className="text-xs sm:text-sm text-stone-600 dark:text-[#B8AFA6] mt-0.5 flex items-center gap-1.5 flex-wrap">
            <span>{productos.length} productos</span>
            <span aria-hidden="true">·</span>
            <span className={resumenFreezer.totalCriticos > 0 ? 'text-marca-otono dark:text-[#FF9E6D] font-semibold' : ''}>
              {resumenFreezer.totalCriticos > 0
                ? `${resumenFreezer.totalCriticos} por reponer`
                : 'Freezer al día'}
            </span>
          </p>
        </div>

        <button
          type="button"
          onClick={onAbrirNuevoModal}
          disabled={cargando}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-marca-tomate hover:bg-marca-tomate/90 active:bg-[#9f1f13] active:scale-[0.98] text-white font-bold text-sm shadow-sm transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-tomate dark:focus-visible:ring-marca-tomateClaro focus-visible:ring-offset-2 focus-visible:ring-offset-[#F3EFE0] dark:focus-visible:ring-offset-[#181513] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer shrink-0"
          aria-label="Registrar nueva producción culinaria"
        >
          <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5} aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
          </svg>
          <span>Registrar Producción</span>
        </button>
      </div>

      {/* Selector de sub-vistas */}
      <div className="flex bg-stone-200/80 dark:bg-[#24201D] border border-stone-300/90 dark:border-[#3A332E] rounded-xl p-1 gap-1">
        <button
          type="button"
          onClick={() => setVistaActiva('freezer')}
          aria-pressed={vistaActiva === 'freezer'}
          className={`flex-1 py-2 px-3 text-xs sm:text-sm font-semibold rounded-lg transition-all duration-150 inline-flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${
            vistaActiva === 'freezer'
              ? 'bg-marca-canela text-white shadow-sm'
              : 'text-stone-700 dark:text-[#D7CFC7] hover:bg-white/80 dark:hover:bg-[#2E2925] active:scale-[0.99]'
          }`}
        >
          <span>En freezer ({productos.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setVistaActiva('historial')}
          aria-pressed={vistaActiva === 'historial'}
          className={`flex-1 py-2 px-3 text-xs sm:text-sm font-semibold rounded-lg transition-all duration-150 inline-flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${
            vistaActiva === 'historial'
              ? 'bg-marca-canela text-white shadow-sm'
              : 'text-stone-700 dark:text-[#D7CFC7] hover:bg-white/80 dark:hover:bg-[#2E2925] active:scale-[0.99]'
          }`}
        >
          <span>Historial de cocina ({lotes.length})</span>
        </button>
      </div>

      {/* Buscador y filtros sin tarjeta contenedora */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 min-w-0">
          <label htmlFor="buscador-produccion" className="sr-only">
            Buscar producto en freezer o historial de cocina
          </label>
          <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-stone-500 dark:text-[#B8AFA6]">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          </div>
          <input
            id="buscador-produccion"
            name="buscador-produccion"
            type="search"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder={
              vistaActiva === 'freezer'
                ? 'Buscar producto en freezer...'
                : 'Buscar por plato, fecha o nota...'
            }
            className="w-full min-w-0 pl-10 pr-4 py-2.5 text-sm rounded-xl bg-white dark:bg-[#1A1715] text-stone-900 dark:text-[#F5F2E4] border border-stone-300 dark:border-[#4A413B] placeholder-stone-500 dark:placeholder-[#8E857D] shadow-sm transition-colors duration-150 hover:border-stone-400 dark:hover:border-[#63574F] active:border-marca-canela dark:active:border-marca-canelaClaro focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro focus-visible:border-marca-canela disabled:opacity-50 disabled:bg-stone-100 dark:disabled:bg-[#151210] disabled:cursor-not-allowed"
          />
        </div>

        {vistaActiva === 'freezer' && (
          <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none py-0.5 shrink-0" role="toolbar" aria-label="Filtros de estado de freezer">
            <button
              type="button"
              onClick={() => setFiltroStock('todos')}
              aria-pressed={filtroStock === 'todos'}
              className={`min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-lg transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${
                filtroStock === 'todos'
                  ? 'bg-stone-900 dark:bg-[#F5F2E4] text-white dark:text-stone-900 shadow-sm'
                  : 'bg-white dark:bg-[#24201D] text-stone-700 dark:text-[#D7CFC7] border border-stone-300/90 dark:border-[#3A332E] hover:bg-stone-100 dark:hover:bg-[#2E2925] active:bg-stone-200'
              }`}
            >
              Todos ({productos.length})
            </button>

            <button
              type="button"
              onClick={() => setFiltroStock('reponer')}
              aria-pressed={filtroStock === 'reponer'}
              className={`min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-lg transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-otono disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${
                filtroStock === 'reponer'
                  ? 'bg-marca-otono text-white shadow-sm font-bold'
                  : 'bg-white dark:bg-[#24201D] text-stone-800 dark:text-[#F5F2E4] border border-stone-300/90 dark:border-[#3A332E] hover:bg-stone-100 dark:hover:bg-[#2E2925] active:bg-stone-200'
              }`}
            >
              Por reponer ({resumenFreezer.totalCriticos})
            </button>

            <button
              type="button"
              onClick={() => setFiltroStock('ok')}
              aria-pressed={filtroStock === 'ok'}
              className={`min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-lg transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${
                filtroStock === 'ok'
                  ? 'bg-[#C0D873] text-stone-900 shadow-sm font-bold border border-[#a3be4a]'
                  : 'bg-white dark:bg-[#24201D] text-stone-700 dark:text-[#D7CFC7] border border-stone-300/90 dark:border-[#3A332E] hover:bg-stone-100 dark:hover:bg-[#2E2925] active:bg-stone-200'
              }`}
            >
              Al día ({resumenFreezer.saludables})
            </button>
          </div>
        )}
      </div>

      {/* VISTA 1: EN FREEZER */}
      {vistaActiva === 'freezer' && (
        <section className="space-y-3" aria-label="Listado de productos congelados en freezer">
          {productosFiltrados.length === 0 ? (
            <div className={`${CLASE_TARJETA} text-center py-10 px-6 flex flex-col items-center justify-center`}>
              <img
                src="/personajes/Recurso 7.svg"
                alt="Ilustración freezer Lo de Caro"
                className="w-16 h-16 object-contain opacity-90 mb-3"
              />
              <h3 className="font-titular font-bold text-stone-900 dark:text-[#F5F2E4] text-base sm:text-lg">
                {busqueda || filtroStock !== 'todos'
                  ? 'No se encontraron productos con ese filtro'
                  : 'Todavía no hay productos en el freezer'}
              </h3>
              <p className="text-stone-600 dark:text-[#B8AFA6] text-xs sm:text-sm mt-1 max-w-md">
                {busqueda || filtroStock !== 'todos'
                  ? 'Probá limpiando los filtros para ver todo el catálogo.'
                  : 'Creá tus recetas y registrá tandas de cocina para llevar el control del freezer.'}
              </p>
              {busqueda || filtroStock !== 'todos' ? (
                <button
                  type="button"
                  onClick={() => {
                    setBusqueda('');
                    setFiltroStock('todos');
                  }}
                  className="mt-4 px-3.5 py-2 text-xs font-semibold rounded-lg bg-stone-100 dark:bg-[#2E2925] hover:bg-stone-200 dark:hover:bg-[#3A332E] active:bg-stone-300 dark:active:bg-[#4A413B] active:scale-[0.98] text-stone-800 dark:text-[#F5F2E4] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  Ver todos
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
                  <span>Cocinar primera tanda</span>
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {productosFiltrados.map((prod) => {
                const estado = clasificarStockCongelado(prod.stockActual, prod.stockMinimo);
                const esSinStock = estado === 'SIN_STOCK';
                const esReponer = estado === 'REPONER';
                const tieneReceta = prod.ingredientes && prod.ingredientes.length > 0;

                return (
                  <div
                    key={prod.id}
                    className={`${CLASE_TARJETA} p-4 sm:p-5 flex flex-col justify-between gap-3.5 ${
                      esSinStock
                        ? 'border-marca-tomate/50 dark:border-marca-tomateClaro/50'
                        : esReponer
                        ? 'border-marca-otono/50'
                        : ''
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <h3 className="font-titular font-bold text-stone-900 dark:text-[#F5F2E4] text-lg leading-tight truncate">
                            {prod.nombre}
                          </h3>
                          <div className="flex items-center gap-2 mt-1 flex-wrap text-xs text-stone-600 dark:text-[#B8AFA6]">
                            <span className="font-semibold text-stone-700 dark:text-[#D7CFC7]">
                              {prod.categoria}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>Por {prod.unidadVenta}</span>
                          </div>
                        </div>

                        {(esSinStock || esReponer) && (
                          <span
                            className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold ${
                              esSinStock
                                ? 'bg-marca-tomate text-white'
                                : 'bg-orange-50 dark:bg-[#3A2418] text-marca-otono dark:text-[#FF9E6D] border border-marca-otono/40'
                            }`}
                          >
                            {esSinStock ? 'Sin stock' : 'Reponer'}
                          </span>
                        )}
                      </div>

                      {/* Stock en freezer (divisor plano sin caja anidada) */}
                      <div className="mt-3 pt-3 border-t border-stone-200 dark:border-[#3A332E] flex items-baseline justify-between gap-2">
                        <div>
                          <span className="text-xs font-semibold text-stone-600 dark:text-[#B8AFA6] block">
                            En freezer
                          </span>
                          <div className="flex items-baseline gap-1.5 mt-0.5">
                            <span className="font-titular text-2xl sm:text-3xl font-bold text-stone-900 dark:text-[#F5F2E4] tracking-tight leading-none">
                              {prod.stockActual}
                            </span>
                            <span className="text-xs font-semibold text-stone-600 dark:text-[#B8AFA6]">
                              {prod.unidadVenta}
                            </span>
                          </div>
                        </div>

                        <div className="text-right">
                          <span className="text-xs text-stone-600 dark:text-[#B8AFA6] block">
                            Mínimo
                          </span>
                          <span className="text-xs font-bold text-stone-800 dark:text-[#E5DDD4]">
                            {prod.stockMinimo} {prod.unidadVenta}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pt-3 border-t border-stone-200 dark:border-[#3A332E]">
                      {onAjustarStock && (
                        <button
                          type="button"
                          onClick={() => onAjustarStock(prod)}
                          disabled={cargando}
                          className="flex-1 min-h-[40px] px-3 py-2 text-xs font-semibold text-stone-800 dark:text-[#F5F2E4] bg-stone-100 dark:bg-[#2E2925] hover:bg-stone-200 dark:hover:bg-[#3A332E] active:scale-[0.98] border border-stone-300/80 dark:border-[#4A413B] rounded-lg transition-all duration-150 inline-flex items-center justify-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                          aria-label={`Ajustar stock de ${prod.nombre}`}
                        >
                          <span>Ajustar stock</span>
                        </button>
                      )}

                      {onCocinarProducto && (
                        tieneReceta ? (
                          <button
                            type="button"
                            onClick={() => onCocinarProducto(prod.id)}
                            disabled={cargando}
                            className="flex-1 min-h-[40px] px-3.5 py-2 text-xs font-bold text-white bg-marca-tomate hover:bg-marca-tomate/90 active:bg-[#9f1f13] active:scale-[0.98] rounded-lg shadow-sm transition-all duration-150 inline-flex items-center justify-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-tomate dark:focus-visible:ring-marca-tomateClaro disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                            aria-label={`Cocinar tanda de ${prod.nombre}`}
                          >
                            <span>Cocinar tanda</span>
                          </button>
                        ) : (
                          <span
                            className="flex-1 min-h-[40px] px-2 py-2 text-xs text-stone-600 dark:text-[#B8AFA6] border border-dashed border-stone-300 dark:border-[#4A413B] rounded-lg inline-flex items-center justify-center text-center select-none"
                            title="Definí los ingredientes en la solapa Recetas antes de cocinar"
                          >
                            Sin receta cargada
                          </span>
                        )
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* VISTA 2: HISTORIAL DE COCINA */}
      {vistaActiva === 'historial' && (
        <section className="space-y-3" aria-label="Historial de tandas cocinadas">
          {lotesFiltrados.length === 0 ? (
            <div className={`${CLASE_TARJETA} text-center py-10 px-6 flex flex-col items-center justify-center`}>
              <img
                src="/personajes/Recurso 8.svg"
                alt="Ilustración obrador Lo de Caro"
                className="w-16 h-16 object-contain opacity-90 mb-3"
              />
              <h3 className="font-titular font-bold text-stone-900 dark:text-[#F5F2E4] text-base sm:text-lg">
                {busqueda
                  ? 'No se encontraron lotes para esa búsqueda'
                  : 'Todavía no hay tandas cocinadas registradas'}
              </h3>
              <p className="text-stone-600 dark:text-[#B8AFA6] text-xs sm:text-sm mt-1 max-w-md">
                {busqueda
                  ? 'Verificá el texto ingresado o limpiá el buscador.'
                  : 'Cada vez que cocines y asientes una tanda, quedará registrada acá.'}
              </p>
              {!busqueda && (
                <button
                  type="button"
                  onClick={onAbrirNuevoModal}
                  className="mt-4 inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-marca-tomate hover:bg-marca-tomate/90 active:bg-[#9f1f13] active:scale-[0.98] text-white font-bold text-sm shadow-sm transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-tomate dark:focus-visible:ring-marca-tomateClaro focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#24201D] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5} aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                  </svg>
                  <span>Registrar primera tanda</span>
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {lotesFiltrados.map((lote) => {
                const prodAsociado = productosMap.get(lote.productoId);
                const tieneIngredientes = Boolean(
                  prodAsociado && prodAsociado.ingredientes && prodAsociado.ingredientes.length > 0
                );

                const costoUnitarioMP =
                  tieneIngredientes && prodAsociado
                    ? prodAsociado.ingredientes.reduce((sum, ing) => sum + ing.cantidad * ing.costoUnitario, 0)
                    : 0;
                const costoTotalLote = Math.round(costoUnitarioMP * lote.cantidadElaborada * 100) / 100;

                return (
                  <div
                    key={lote.id}
                    className={`${CLASE_TARJETA} p-4 sm:p-5 flex flex-col justify-between gap-3`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap text-xs text-stone-600 dark:text-[#B8AFA6]">
                          <span className="font-bold text-marca-canela dark:text-marca-canelaClaro">
                            {formatearFechaArgentina(lote.fecha)}
                          </span>
                          {lote.categoria && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-medium">{lote.categoria}</span>
                            </>
                          )}
                        </div>

                        <h3 className="font-titular font-bold text-stone-900 dark:text-[#F5F2E4] text-lg leading-tight truncate">
                          {lote.nombreProducto}
                        </h3>

                        <div className="flex items-baseline gap-2 pt-0.5 flex-wrap text-xs">
                          <span className="text-stone-600 dark:text-[#B8AFA6]">Cantidad cocinada:</span>
                          <span className="font-titular font-bold text-stone-900 dark:text-[#F5F2E4] text-base">
                            +{lote.cantidadElaborada} {lote.unidadVenta}
                          </span>
                          {costoTotalLote > 0 && (
                            <>
                              <span className="text-stone-400 dark:text-[#6E645B]" aria-hidden="true">·</span>
                              <span className="text-stone-600 dark:text-[#B8AFA6]">Costo insumos:</span>
                              <span className="font-bold text-marca-tomate dark:text-marca-tomateClaro">
                                {formatearMoneda(costoTotalLote)}
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      {(onEditarLote || onEliminarLote) && (
                        <div className="flex items-center gap-2 shrink-0 self-start sm:self-center">
                          {onEditarLote && (
                            <button
                              type="button"
                              onClick={() => onEditarLote(lote)}
                              disabled={cargando}
                              className="min-h-[36px] px-3 py-1.5 text-xs font-semibold text-stone-800 dark:text-[#F5F2E4] bg-stone-100 dark:bg-[#2E2925] hover:bg-stone-200 dark:hover:bg-[#3A332E] active:scale-[0.98] border border-stone-300/80 dark:border-[#4A413B] rounded-lg transition-all duration-150 inline-flex items-center justify-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                              aria-label={`Editar lote de ${lote.nombreProducto} del ${formatearFechaArgentina(lote.fecha)}`}
                            >
                              <span>Editar</span>
                            </button>
                          )}
                          {onEliminarLote && (
                            <button
                              type="button"
                              onClick={() => onEliminarLote(lote)}
                              disabled={cargando}
                              className="min-h-[36px] px-3 py-1.5 text-xs font-semibold text-marca-tomate dark:text-[#F7A399] bg-red-50 dark:bg-[#3A1C19] hover:bg-marca-tomate hover:text-white dark:hover:bg-marca-tomate dark:hover:text-white active:scale-[0.98] border border-marca-tomate/25 dark:border-[#7A2F27] rounded-lg transition-all duration-150 inline-flex items-center justify-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-tomate dark:focus-visible:ring-marca-tomateClaro disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                              aria-label={`Anular lote de ${lote.nombreProducto} del ${formatearFechaArgentina(lote.fecha)}`}
                            >
                              <span>Anular</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    {tieneIngredientes && prodAsociado && (
                      <div className="pt-2.5 border-t border-stone-200 dark:border-[#3A332E] text-xs text-stone-600 dark:text-[#B8AFA6]">
                        <span className="font-semibold text-stone-800 dark:text-[#E5DDD4]">Insumos usados: </span>
                        {prodAsociado.ingredientes
                          .map((ing) => {
                            const cantTotal = Math.round(ing.cantidad * lote.cantidadElaborada * 10000) / 10000;
                            return `${ing.nombreMateriaPrima} (${cantTotal} ${ing.unidadMedida})`;
                          })
                          .join(' · ')}
                      </div>
                    )}

                    {lote.observaciones && (
                      <div className="pt-2 border-t border-stone-200 dark:border-[#3A332E] text-xs text-stone-600 dark:text-[#B8AFA6] italic">
                        “{lote.observaciones}”
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </section>
  );
};
