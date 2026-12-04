import React, { useState, useEffect, useMemo } from 'react';
import {
  Producto,
  CategoriaProducto,
  CATEGORIAS_PRODUCTO_BASE,
  formatearUnidadVenta,
} from '../../domain/models/producto.ts';
import {
  calcularCostoReceta,
  calcularMargenGanancia,
  clasificarMargen,
  formatearCantidadLegible,
} from '../../domain/services/calculadorCostos.ts';
import { Boton } from './Boton.tsx';

export interface ListaRecetasProps {
  productos: Producto[];
  cargando: boolean;
  error: string | null;
  gastoFijoPorcion?: number;
  onConfigurarGastoFijo?: () => void;
  onAbrirNuevoModal: () => void;
  onEditar?: (producto: Producto) => void;
  onDuplicar?: (producto: Producto) => void;
  onEliminar?: (producto: Producto) => void;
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
 * Listado, filtrado y costeo de recetas con precio, costo por unidad,
 * ganancia y fórmula de ingredientes desplegable.
 */
export const ListaRecetas: React.FC<ListaRecetasProps> = ({
  productos,
  cargando,
  error,
  gastoFijoPorcion = 0,
  onConfigurarGastoFijo,
  onAbrirNuevoModal,
  onEditar,
  onDuplicar,
  onEliminar,
  onReintentar,
}) => {
  const [busqueda, setBusqueda] = useState('');
  const [categoriaSeleccionada, setCategoriaSeleccionada] = useState<CategoriaProducto | 'Todas'>('Todas');
  const [recetasExpandidas, setRecetasExpandidas] = useState<Record<string, boolean>>({});

  const categoriasFiltro = useMemo<(CategoriaProducto | 'Todas')[]>(() => {
    const presentes = new Set<string>();
    for (const p of productos) {
      const cat = p.categoria.trim();
      if (cat) presentes.add(cat);
    }

    const basePresentes: string[] = [];
    const baseSet = new Set<string>(CATEGORIAS_PRODUCTO_BASE);
    for (const catBase of CATEGORIAS_PRODUCTO_BASE) {
      if (presentes.has(catBase)) {
        basePresentes.push(catBase);
      }
    }

    const personalizadas = Array.from(presentes)
      .filter((cat) => !baseSet.has(cat))
      .sort((a, b) => a.localeCompare(b, 'es', { sensitivity: 'base' }));

    return ['Todas', ...basePresentes, ...personalizadas];
  }, [productos]);

  // Si la categoría filtrada desaparece al eliminar o editar recetas, volver a 'Todas'
  useEffect(() => {
    if (
      categoriaSeleccionada !== 'Todas' &&
      !categoriasFiltro.includes(categoriaSeleccionada)
    ) {
      setCategoriaSeleccionada('Todas');
    }
  }, [categoriaSeleccionada, categoriasFiltro]);

  const toggleExpandir = (id: string) => {
    setRecetasExpandidas((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  const productosFiltrados = useMemo(() => {
    return productos.filter((producto) => {
      const coincideBusqueda =
        !busqueda.trim() ||
        producto.nombre.toLowerCase().includes(busqueda.trim().toLowerCase()) ||
        producto.ingredientes.some((ing) =>
          ing.nombreMateriaPrima.toLowerCase().includes(busqueda.trim().toLowerCase())
        );

      const coincideCategoria =
        categoriaSeleccionada === 'Todas' ||
        producto.categoria.trim() === categoriaSeleccionada;

      return coincideBusqueda && coincideCategoria;
    });
  }, [productos, busqueda, categoriaSeleccionada]);

  const recetasConCosteo = useMemo(() => {
    return productos.filter((p) => p.ingredientes.length > 0 && p.precioLista > 0);
  }, [productos]);

  const margenPromedio = useMemo(() => {
    if (recetasConCosteo.length === 0) return null;
    const sumaMargenes = recetasConCosteo.reduce((acc, p) => {
      const costo = calcularCostoReceta(p.ingredientes, gastoFijoPorcion);
      const { margenPorcentaje } = calcularMargenGanancia(p.precioLista, costo);
      return acc + margenPorcentaje;
    }, 0);
    return Math.round((sumaMargenes / recetasConCosteo.length) * 10) / 10;
  }, [recetasConCosteo, gastoFijoPorcion]);

  if (cargando && productos.length === 0) {
    return (
      <div className="space-y-4 py-4" role="status" aria-label="Cargando recetas y costos">
        <div className="h-14 bg-stone-200/80 dark:bg-[#2E2925] animate-pulse rounded-xl" />
        <div className="h-11 bg-stone-200/80 dark:bg-[#2E2925] animate-pulse rounded-xl" />
        <div className="h-32 bg-stone-200/80 dark:bg-[#2E2925] animate-pulse rounded-xl" />
        <div className="h-32 bg-stone-200/80 dark:bg-[#2E2925] animate-pulse rounded-xl" />
        <span className="sr-only">Cargando recetas y costos...</span>
      </div>
    );
  }

  if (error && productos.length === 0) {
    return (
      <div
        role="alert"
        className="p-5 bg-red-50 dark:bg-[#3A1C19] border border-marca-tomate/35 dark:border-[#7A2F27] rounded-xl text-stone-900 dark:text-[#F5F2E4] space-y-3 my-4"
      >
        <div className="flex items-center gap-2 text-marca-tomate dark:text-[#F7A399]">
          <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
          <p className="font-bold text-sm">Error al cargar recetas</p>
        </div>
        <p className="text-xs text-stone-700 dark:text-[#E5DDD4]">{error}</p>
        {onReintentar && (
          <Boton variante="secundario" tamano="chico" onClick={onReintentar}>
            Reintentar
          </Boton>
        )}
      </div>
    );
  }

  return (
    <section className="space-y-4" aria-label="Módulo de Recetas y Costeo">
      {error && productos.length > 0 && (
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
            Recetas
          </h2>
          <p className="text-xs sm:text-sm text-stone-600 dark:text-[#B8AFA6] mt-0.5">
            {productos.length} {productos.length === 1 ? 'receta' : 'recetas'}
            {margenPromedio !== null ? ` · Ganancia promedio ${margenPromedio}%` : ''}
          </p>
        </div>

        <button
          type="button"
          onClick={onAbrirNuevoModal}
          disabled={cargando}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-marca-tomate hover:bg-marca-tomate/90 active:bg-[#9f1f13] active:scale-[0.98] text-white font-bold rounded-lg shadow-sm transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-tomate dark:focus-visible:ring-marca-tomateClaro focus-visible:ring-offset-2 focus-visible:ring-offset-[#F3EFE0] dark:focus-visible:ring-offset-[#181513] disabled:opacity-50 disabled:cursor-not-allowed shrink-0 text-sm"
          aria-label="Registrar nueva receta de producto"
        >
          <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2.5} aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
          </svg>
          <span>Nueva Receta</span>
        </button>
      </div>

      {/* Barra fina de costo fijo por unidad */}
      <div className={`${CLASE_TARJETA} px-4 py-2.5 flex items-center justify-between gap-3 flex-wrap text-xs sm:text-sm`}>
        <div className="flex items-center gap-2 flex-wrap text-stone-700 dark:text-[#D7CFC7]">
          <span>
            Costo fijo por unidad:{' '}
            <strong className="font-titular text-stone-900 dark:text-[#F5F2E4]">
              {formatearMoneda(gastoFijoPorcion)}
            </strong>
          </span>
          {onConfigurarGastoFijo && (
            <>
              <span className="text-stone-400 dark:text-[#6E645B]" aria-hidden="true">·</span>
              <button
                type="button"
                onClick={onConfigurarGastoFijo}
                disabled={cargando}
                className="font-semibold text-marca-canela dark:text-marca-canelaClaro hover:underline active:opacity-80 rounded px-1 py-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                aria-label="Cambiar costo fijo por unidad"
              >
                Cambiar
              </button>
            </>
          )}
        </div>
      </div>

      {/* Buscador */}
      <div className="relative w-full">
        <label htmlFor="buscador-recetas" className="sr-only">
          Buscar receta o ingrediente
        </label>
        <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-stone-500 dark:text-[#B8AFA6]">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2} aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
        </div>
        <input
          id="buscador-recetas"
          type="search"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          placeholder="Buscar receta o ingrediente..."
          className="w-full min-w-0 pl-10 pr-4 py-2.5 text-sm rounded-xl bg-white dark:bg-[#1A1715] text-stone-900 dark:text-[#F5F2E4] border border-stone-300 dark:border-[#4A413B] placeholder-stone-500 dark:placeholder-[#8E857D] shadow-sm transition-colors duration-150 hover:border-stone-400 dark:hover:border-[#63574F] active:border-marca-canela dark:active:border-marca-canelaClaro focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro focus-visible:border-marca-canela disabled:opacity-50 disabled:bg-stone-100 dark:disabled:bg-[#151210] disabled:cursor-not-allowed"
        />
      </div>

      {/* Filtro por categorías */}
      <div
        className="flex space-x-2 overflow-x-auto pb-1 scrollbar-none"
        role="group"
        aria-label="Filtrar por categoría"
      >
        {categoriasFiltro.map((cat) => {
          const seleccionada = categoriaSeleccionada === cat;
          const cantidadEnCategoria =
            cat === 'Todas'
              ? productos.length
              : productos.filter((p) => p.categoria.trim() === cat).length;

          return (
            <button
              key={cat}
              type="button"
              disabled={cargando}
              onClick={() => setCategoriaSeleccionada(cat)}
              className={`px-3.5 py-2 min-h-[38px] text-xs font-semibold rounded-lg whitespace-nowrap transition-all duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-tomate dark:focus-visible:ring-marca-tomateClaro focus-visible:ring-offset-1 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${
                seleccionada
                  ? 'bg-marca-tomate text-white shadow-sm'
                  : 'bg-white dark:bg-[#24201D] text-stone-700 dark:text-[#D7CFC7] border border-stone-300/90 dark:border-[#3A332E] hover:bg-stone-100 dark:hover:bg-[#2E2925] active:bg-stone-200 dark:active:bg-[#3A332E]'
              }`}
              aria-pressed={seleccionada}
            >
              {cat} ({cantidadEnCategoria})
            </button>
          );
        })}
      </div>

      {/* Listado de recetas o estado vacío */}
      {productosFiltrados.length === 0 ? (
        <div className={`${CLASE_TARJETA} text-center py-10 px-4`}>
          <img
            src={busqueda || categoriaSeleccionada !== 'Todas' ? '/personajes/Recurso 10.svg' : '/personajes/Recurso 9.svg'}
            alt="Ilustración decorativa de cocina"
            className="w-20 h-20 mx-auto mb-3 opacity-90 object-contain"
          />
          <p className="text-stone-900 dark:text-[#F5F2E4] font-bold text-base">
            {busqueda || categoriaSeleccionada !== 'Todas'
              ? 'No se encontraron recetas con los filtros aplicados'
              : 'Todavía no hay recetas registradas'}
          </p>
          <p className="text-stone-600 dark:text-[#B8AFA6] text-xs sm:text-sm mt-1 max-w-md mx-auto">
            {busqueda || categoriaSeleccionada !== 'Todas'
              ? 'Probá modificando o limpiando los criterios de búsqueda.'
              : 'Cargá tus recetas con ingredientes y precio para ver el costo y la ganancia al instante.'}
          </p>
          {busqueda || categoriaSeleccionada !== 'Todas' ? (
            <button
              type="button"
              onClick={() => {
                setBusqueda('');
                setCategoriaSeleccionada('Todas');
              }}
              className="mt-4 px-3.5 py-2 text-xs font-semibold rounded-lg bg-stone-100 dark:bg-[#2E2925] hover:bg-stone-200 dark:hover:bg-[#3A332E] active:bg-stone-300 dark:active:bg-[#4A413B] active:scale-[0.98] text-stone-800 dark:text-[#F5F2E4] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              Limpiar filtros
            </button>
          ) : (
            <button
              type="button"
              onClick={onAbrirNuevoModal}
              className="mt-4 inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-bold rounded-lg bg-marca-tomate hover:bg-marca-tomate/90 active:bg-[#9f1f13] text-white shadow-sm transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-tomate dark:focus-visible:ring-marca-tomateClaro focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#24201D] active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2.5} aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
              </svg>
              <span>Cargar primera receta</span>
            </button>
          )}
        </div>
      ) : (
        <ul className="space-y-3.5" role="list">
          {productosFiltrados.map((producto) => {
            const tieneIngredientes = producto.ingredientes.length > 0;
            const costoMP = tieneIngredientes
              ? calcularCostoReceta(producto.ingredientes, 0)
              : 0;
            const costoProduccion = tieneIngredientes
              ? calcularCostoReceta(producto.ingredientes, gastoFijoPorcion)
              : 0;
            const { margenPesos, margenPorcentaje } = calcularMargenGanancia(
              producto.precioLista,
              costoProduccion
            );
            const estadoMargen = clasificarMargen(
              margenPorcentaje,
              margenPesos,
              tieneIngredientes ? costoProduccion : 0,
              producto.precioLista
            );
            const expandida = Boolean(recetasExpandidas[producto.id]);
            const unidadVentaLegible = formatearUnidadVenta(producto.unidadVenta);

            const precioSugerido =
              costoProduccion > 0 ? Math.round((costoProduccion / 0.6) * 100) / 100 : 0;

            return (
              <li
                key={producto.id}
                className={`${CLASE_TARJETA} p-4 sm:p-5 space-y-3.5`}
              >
                {/* Cabecera del producto */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap text-xs text-stone-600 dark:text-[#B8AFA6]">
                      <span className="font-semibold text-stone-800 dark:text-[#E5DDD4]">
                        {producto.categoria}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>1 {unidadVentaLegible}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {producto.ingredientes.length}{' '}
                        {producto.ingredientes.length === 1 ? 'insumo' : 'insumos'}
                      </span>
                    </div>
                    <h3 className="font-titular font-bold text-stone-900 dark:text-[#F5F2E4] text-lg sm:text-xl leading-snug">
                      {producto.nombre}
                    </h3>
                  </div>

                  <div className="flex items-center flex-wrap gap-2 shrink-0 self-start sm:self-center">
                    {onEditar && (
                      <button
                        type="button"
                        onClick={() => onEditar(producto)}
                        disabled={cargando}
                        aria-label={`Editar receta ${producto.nombre}`}
                        className="px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold text-stone-800 dark:text-[#F5F2E4] bg-stone-100 dark:bg-[#2E2925] border border-stone-300/80 dark:border-[#4A413B] hover:bg-stone-200 dark:hover:bg-[#3A332E] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro disabled:opacity-50 disabled:cursor-not-allowed transition-all cursor-pointer"
                      >
                        Editar
                      </button>
                    )}
                    {onDuplicar && (
                      <button
                        type="button"
                        onClick={() => onDuplicar(producto)}
                        disabled={cargando}
                        aria-label={`Duplicar receta ${producto.nombre}`}
                        className="px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold text-marca-canela dark:text-marca-canelaClaro bg-white dark:bg-[#24201D] border border-marca-canela/40 dark:border-marca-canelaClaro/40 hover:bg-marca-canela/10 dark:hover:bg-marca-canelaClaro/15 active:bg-marca-canela/20 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro disabled:opacity-50 disabled:cursor-not-allowed transition-all cursor-pointer"
                      >
                        Duplicar
                      </button>
                    )}
                    {onEliminar && (
                      <button
                        type="button"
                        onClick={() => onEliminar(producto)}
                        disabled={cargando}
                        aria-label={`Eliminar receta ${producto.nombre}`}
                        className="px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold text-marca-tomate dark:text-[#F7A399] bg-red-50 dark:bg-[#3A1C19] border border-marca-tomate/25 dark:border-[#7A2F27] hover:bg-marca-tomate hover:text-white dark:hover:bg-marca-tomate dark:hover:text-white active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-tomate dark:focus-visible:ring-marca-tomateClaro disabled:opacity-50 disabled:cursor-not-allowed transition-all cursor-pointer"
                      >
                        Eliminar
                      </button>
                    )}
                  </div>
                </div>

                {/* Franja de 3 columnas con divisores (sin tarjeta anidada) */}
                <div className="grid grid-cols-1 sm:grid-cols-3 pt-3 border-t border-stone-200 dark:border-[#3A332E] divide-y sm:divide-y-0 sm:divide-x divide-stone-200 dark:divide-[#3A332E] gap-y-3 sm:gap-y-0">
                  {/* Costo */}
                  <div className="pb-2 sm:pb-0 sm:pr-4 space-y-0.5">
                    <span className="block text-xs font-semibold text-stone-600 dark:text-[#B8AFA6]">
                      Costo
                    </span>
                    {tieneIngredientes ? (
                      <>
                        <div className="font-titular text-lg sm:text-xl font-bold text-stone-900 dark:text-[#F5F2E4]">
                          {formatearMoneda(costoProduccion)}
                        </div>
                        <span className="text-[11px] text-stone-600 dark:text-[#B8AFA6] block">
                          {formatearMoneda(costoMP)} ins. + {formatearMoneda(gastoFijoPorcion)} fijo
                        </span>
                      </>
                    ) : (
                      <span className="text-xs font-semibold text-amber-700 dark:text-amber-300 block pt-1">
                        Sin insumos cargados
                      </span>
                    )}
                  </div>

                  {/* Precio */}
                  <div className="py-2 sm:py-0 sm:px-4 space-y-0.5">
                    <span className="block text-xs font-semibold text-stone-600 dark:text-[#B8AFA6]">
                      Precio
                    </span>
                    <div className="font-titular text-lg sm:text-xl font-bold text-marca-tomate dark:text-marca-tomateClaro">
                      {formatearMoneda(producto.precioLista)}
                    </div>
                    {tieneIngredientes && precioSugerido > 0 && (
                      <span className="text-[11px] text-stone-600 dark:text-[#B8AFA6] block">
                        Sugerido (+40%): {formatearMoneda(precioSugerido)}
                      </span>
                    )}
                  </div>

                  {/* Ganancia */}
                  <div className="pt-2 sm:pt-0 sm:pl-4 space-y-0.5">
                    <span className="block text-xs font-semibold text-stone-600 dark:text-[#B8AFA6]">
                      Ganancia
                    </span>
                    {tieneIngredientes ? (
                      <div className="flex items-baseline gap-1.5 flex-wrap">
                        <span
                          className={`font-titular text-lg sm:text-xl font-bold ${
                            estadoMargen === 'PERDIDA'
                              ? 'text-marca-tomate dark:text-marca-tomateClaro'
                              : estadoMargen === 'ADVERTENCIA'
                              ? 'text-marca-otono dark:text-[#FF9E6D]'
                              : 'text-[#465800] dark:text-[#C0D873]'
                          }`}
                        >
                          {formatearMoneda(margenPesos)}
                        </span>
                        <span className="text-xs font-semibold text-stone-600 dark:text-[#B8AFA6]">
                          ({margenPorcentaje}%)
                        </span>
                      </div>
                    ) : (
                      <span className="text-xs font-semibold text-stone-600 dark:text-[#B8AFA6] block pt-1">
                        —
                      </span>
                    )}
                  </div>
                </div>

                {/* Advertencia única (sin duplicar badge + banner) */}
                {!tieneIngredientes && (
                  <p role="status" className="text-xs font-medium text-amber-800 dark:text-amber-300">
                    Sin insumos cargados — editá la receta para calcular su costo.
                  </p>
                )}
                {tieneIngredientes && estadoMargen === 'PERDIDA' && (
                  <p role="status" className="text-xs font-semibold text-marca-tomate dark:text-[#F7A399]">
                    En pérdida — el costo supera el precio de venta.
                  </p>
                )}
                {tieneIngredientes && estadoMargen === 'ADVERTENCIA' && (
                  <p role="status" className="text-xs font-medium text-marca-otono dark:text-[#FF9E6D]">
                    Margen bajo (menor al 30%) — conviene revisar el precio o los costos.
                  </p>
                )}

                {/* Acordeón de fórmula de ingredientes (sin tarjeta anidada) */}
                {producto.ingredientes.length > 0 && (
                  <div className="pt-1 border-t border-stone-200 dark:border-[#3A332E]">
                    <button
                      type="button"
                      onClick={() => toggleExpandir(producto.id)}
                      aria-expanded={expandida}
                      className="min-h-[38px] inline-flex items-center gap-1.5 text-xs font-semibold text-marca-canela dark:text-marca-canelaClaro hover:text-stone-900 dark:hover:text-[#F5F2E4] active:opacity-80 px-1.5 py-1 rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <svg
                        className={`w-4 h-4 transition-transform duration-150 ${expandida ? 'rotate-90' : ''}`}
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                        aria-hidden="true"
                      >
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7" />
                      </svg>
                      <span>
                        {expandida
                          ? 'Ocultar ingredientes'
                          : `Ver ingredientes (${producto.ingredientes.length})`}
                      </span>
                    </button>

                    {expandida && (
                      <div className="mt-2 pt-2 border-t border-stone-200 dark:border-[#3A332E] space-y-1.5 text-xs">
                        <div className="divide-y divide-stone-200 dark:divide-[#3A332E]">
                          {producto.ingredientes.map((ing) => {
                            const subtotal = ing.cantidad * ing.costoUnitario;
                            return (
                              <div
                                key={ing.id || ing.materiaPrimaId}
                                className="flex justify-between items-center py-1.5 gap-2"
                              >
                                <div className="min-w-0">
                                  <span className="font-semibold text-stone-900 dark:text-[#F5F2E4]">
                                    {ing.nombreMateriaPrima}
                                  </span>
                                  <span className="text-stone-600 dark:text-[#B8AFA6] ml-1.5">
                                    ({formatearCantidadLegible(ing.cantidad, ing.unidadMedida)} a{' '}
                                    {formatearMoneda(ing.costoUnitario)}/{ing.unidadMedida})
                                  </span>
                                </div>
                                <span className="font-semibold text-stone-900 dark:text-[#F5F2E4] shrink-0">
                                  {formatearMoneda(subtotal)}
                                </span>
                              </div>
                            );
                          })}
                        </div>

                        <div className="flex justify-between items-center pt-2 border-t border-stone-200 dark:border-[#3A332E] font-medium text-stone-700 dark:text-[#D7CFC7]">
                          <span>Subtotal insumos</span>
                          <span>{formatearMoneda(costoMP)}</span>
                        </div>

                        {gastoFijoPorcion > 0 && (
                          <div className="flex justify-between items-center text-stone-700 dark:text-[#D7CFC7]">
                            <span>Costo fijo por unidad</span>
                            <span>+{formatearMoneda(gastoFijoPorcion)}</span>
                          </div>
                        )}

                        <div className="flex justify-between items-center pt-1.5 font-bold text-stone-900 dark:text-[#F5F2E4] border-t border-stone-300 dark:border-[#4A413B]">
                          <span>Costo total</span>
                          <span className="text-sm font-bold text-marca-tomate dark:text-marca-tomateClaro">
                            {formatearMoneda(costoProduccion)}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};
