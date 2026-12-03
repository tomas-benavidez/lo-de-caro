import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Producto } from '../../domain/models/producto.ts';
import { MateriaPrima } from '../../domain/models/materiaPrima.ts';
import { LoteProduccion } from '../../domain/models/loteProduccion.ts';
import { NuevoLoteProduccionInput } from '../../infrastructure/repositories/loteProduccionRepositorio.ts';
import { calcularConsumoIngredientes } from '../../domain/services/produccionServicio.ts';
import { obtenerFechaHoyLocal } from '../../domain/utils/fechas.ts';
import { useBorradorFormulario } from '../hooks/useBorradorFormulario.ts';
import { Boton } from './Boton.tsx';
import { SelectorBuscable, OpcionSelector } from './SelectorBuscable.tsx';

export interface ModalRegistroProduccionProps {
  abierto: boolean;
  productoIdInicial?: string | null;
  loteAEditar?: LoteProduccion | null;
  productos: Producto[];
  materiasPrimas: MateriaPrima[];
  onCerrar: () => void;
  onGuardar: (
    lote: NuevoLoteProduccionInput,
    ingredientes: Producto['ingredientes']
  ) => Promise<void>;
}

interface BorradorProduccion {
  productoSeleccionadoId: string;
  cantidadElaborada: string;
  fecha: string;
  observaciones: string;
  confirmarStockInsuficiente: boolean;
}

/**
 * Modal accesible para registrar una tanda de producción cocinada.
 * Descuenta automáticamente materias primas de la receta y suma unidades al freezer.
 * Cumple estrictamente con los 5 estados en cada control interactivo.
 */
export const ModalRegistroProduccion: React.FC<ModalRegistroProduccionProps> = ({
  abierto,
  productoIdInicial = null,
  loteAEditar = null,
  productos,
  materiasPrimas,
  onCerrar,
  onGuardar,
}) => {
  // Productos que tienen al menos un ingrediente en su receta
  const productosConReceta = useMemo(() => {
    return productos.filter((p) => p.ingredientes && p.ingredientes.length > 0);
  }, [productos]);

  const [productoSeleccionadoId, setProductoSeleccionadoId] = useState<string>('');
  const [cantidadElaborada, setCantidadElaborada] = useState<string>('5');
  const [fecha, setFecha] = useState<string>('');
  const [observaciones, setObservaciones] = useState<string>('');
  const [confirmarStockInsuficiente, setConfirmarStockInsuficiente] = useState<boolean>(false);

  const [guardando, setGuardando] = useState<boolean>(false);
  const [errorValidacion, setErrorValidacion] = useState<string | null>(null);
  const [claveInicializada, setClaveInicializada] = useState<string | null>(null);

  const onCerrarRef = useRef(onCerrar);
  const snapshotInicialRef = useRef<string>('');

  const claveBorrador = loteAEditar
    ? `produccion_${loteAEditar.id}`
    : `produccion_${productoIdInicial || 'nuevo'}`;
  const {
    borradorRestaurado,
    leerBorrador,
    guardarBorrador,
    limpiarBorrador,
    marcarBorradorRestaurado,
  } = useBorradorFormulario<BorradorProduccion>(claveBorrador);

  useEffect(() => {
    onCerrarRef.current = onCerrar;
  }, [onCerrar]);

  const handleCerrarYLimpiar = () => {
    if (guardando) return;
    limpiarBorrador();
    onCerrarRef.current();
  };

  const handleCerrarYLimpiarRef = useRef(handleCerrarYLimpiar);
  useEffect(() => {
    handleCerrarYLimpiarRef.current = handleCerrarYLimpiar;
  });

  // Inicialización de valores solo al abrir (false -> true) o cambiar clave
  useEffect(() => {
    if (!abierto) {
      setClaveInicializada(null);
      marcarBorradorRestaurado(false);
      return;
    }

    if (claveInicializada === claveBorrador) return;

    const borrador = leerBorrador();
    const productoPorDefecto = loteAEditar
      ? loteAEditar.productoId
      : productoIdInicial && productosConReceta.some((p) => p.id === productoIdInicial)
      ? productoIdInicial
      : productosConReceta.length > 0
      ? productosConReceta[0].id
      : '';

    const iniciales: BorradorProduccion = borrador ?? (
      loteAEditar
        ? {
            productoSeleccionadoId: loteAEditar.productoId,
            cantidadElaborada: String(loteAEditar.cantidadElaborada),
            fecha: loteAEditar.fecha || obtenerFechaHoyLocal(),
            observaciones: loteAEditar.observaciones || '',
            confirmarStockInsuficiente: false,
          }
        : {
            productoSeleccionadoId: productoPorDefecto,
            cantidadElaborada: '5',
            fecha: obtenerFechaHoyLocal(),
            observaciones: '',
            confirmarStockInsuficiente: false,
          }
    );

    setErrorValidacion(null);
    setProductoSeleccionadoId(iniciales.productoSeleccionadoId);
    setCantidadElaborada(iniciales.cantidadElaborada);
    setFecha(iniciales.fecha || obtenerFechaHoyLocal());
    setObservaciones(iniciales.observaciones);
    setConfirmarStockInsuficiente(Boolean(iniciales.confirmarStockInsuficiente));
    marcarBorradorRestaurado(Boolean(borrador));
    snapshotInicialRef.current = JSON.stringify(iniciales);
    setClaveInicializada(claveBorrador);

    const timer = setTimeout(() => {
      document.getElementById('select-producto-prod')?.focus();
    }, 50);
    return () => clearTimeout(timer);
  }, [
    abierto,
    productoIdInicial,
    loteAEditar,
    claveInicializada,
    claveBorrador,
    leerBorrador,
    marcarBorradorRestaurado,
    productosConReceta,
  ]);

  // Completar producto inicial si las recetas terminan de cargar después de abrir
  useEffect(() => {
    if (!abierto || claveInicializada !== claveBorrador) return;
    if (!productoSeleccionadoId && productosConReceta.length > 0) {
      const elegido =
        productoIdInicial && productosConReceta.some((p) => p.id === productoIdInicial)
          ? productoIdInicial
          : productosConReceta[0].id;
      setProductoSeleccionadoId(elegido);
    }
  }, [abierto, claveInicializada, claveBorrador, productoSeleccionadoId, productoIdInicial, productosConReceta]);

  // Persistir borrador mientras el usuario edita
  useEffect(() => {
    if (!abierto || claveInicializada !== claveBorrador) return;
    const actual: BorradorProduccion = {
      productoSeleccionadoId,
      cantidadElaborada,
      fecha,
      observaciones,
      confirmarStockInsuficiente,
    };
    if (JSON.stringify(actual) === snapshotInicialRef.current) return;
    guardarBorrador(actual);
  }, [
    abierto,
    claveInicializada,
    claveBorrador,
    productoSeleccionadoId,
    cantidadElaborada,
    fecha,
    observaciones,
    confirmarStockInsuficiente,
    guardarBorrador,
  ]);

  // Manejo separado de la tecla Escape para accesibilidad
  useEffect(() => {
    if (!abierto) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !guardando) {
        handleCerrarYLimpiarRef.current();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [abierto, guardando]);

  const handleDescartarBorrador = () => {
    limpiarBorrador();
    const productoPorDefecto = loteAEditar
      ? loteAEditar.productoId
      : productoIdInicial && productosConReceta.some((p) => p.id === productoIdInicial)
      ? productoIdInicial
      : productosConReceta.length > 0
      ? productosConReceta[0].id
      : '';
    const defaults: BorradorProduccion = loteAEditar
      ? {
          productoSeleccionadoId: loteAEditar.productoId,
          cantidadElaborada: String(loteAEditar.cantidadElaborada),
          fecha: loteAEditar.fecha || obtenerFechaHoyLocal(),
          observaciones: loteAEditar.observaciones || '',
          confirmarStockInsuficiente: false,
        }
      : {
          productoSeleccionadoId: productoPorDefecto,
          cantidadElaborada: '5',
          fecha: obtenerFechaHoyLocal(),
          observaciones: '',
          confirmarStockInsuficiente: false,
        };
    setProductoSeleccionadoId(defaults.productoSeleccionadoId);
    setCantidadElaborada(defaults.cantidadElaborada);
    setFecha(defaults.fecha);
    setObservaciones(defaults.observaciones);
    setConfirmarStockInsuficiente(defaults.confirmarStockInsuficiente);
    setErrorValidacion(null);
    snapshotInicialRef.current = JSON.stringify(defaults);
    document.getElementById('select-producto-prod')?.focus();
  };

  // Producto actualmente seleccionado
  const productoSeleccionado = useMemo(() => {
    return productos.find((p) => p.id === productoSeleccionadoId) || null;
  }, [productos, productoSeleccionadoId]);

  // Cantidad numérica procesada
  const cantidadNumerica = useMemo(() => {
    const parsed = parseFloat(cantidadElaborada);
    return isNaN(parsed) || parsed < 0 ? 0 : parsed;
  }, [cantidadElaborada]);

  const esEdicionMismoProducto = Boolean(
    loteAEditar && productoSeleccionado && productoSeleccionado.id === loteAEditar.productoId
  );

  // Simulador de consumo de ingredientes en vivo (con delta neto cuando se edita un lote)
  const resumenConsumo = useMemo(() => {
    if (!productoSeleccionado) return null;

    if (!loteAEditar) {
      return calcularConsumoIngredientes(
        productoSeleccionado.id,
        productoSeleccionado.ingredientes,
        cantidadNumerica,
        materiasPrimas
      );
    }

    // Consumo previo del lote editado (snapshot inmutable si existe, o receta actual del producto previo)
    const mapaConsumoPrevio = new Map<string, number>();
    if (loteAEditar.consumosSnapshot && loteAEditar.consumosSnapshot.length > 0) {
      for (const snap of loteAEditar.consumosSnapshot) {
        mapaConsumoPrevio.set(
          snap.materiaPrimaId,
          (mapaConsumoPrevio.get(snap.materiaPrimaId) ?? 0) + Number(snap.cantidadTotal || 0)
        );
      }
    } else {
      const productoPrevio = productos.find((p) => p.id === loteAEditar.productoId);
      if (productoPrevio) {
        for (const ing of productoPrevio.ingredientes) {
          const prevTotal =
            Math.round(Number(ing.cantidad || 0) * loteAEditar.cantidadElaborada * 10000) / 10000;
          mapaConsumoPrevio.set(
            ing.materiaPrimaId,
            (mapaConsumoPrevio.get(ing.materiaPrimaId) ?? 0) + prevTotal
          );
        }
      }
    }

    const mapaMaterias = new Map<string, MateriaPrima>(materiasPrimas.map((m) => [m.id, m]));

    if (esEdicionMismoProducto) {
      const ingredientes = productoSeleccionado.ingredientes.map((item) => {
        const materia = mapaMaterias.get(item.materiaPrimaId);
        const stockActual = materia ? Number(materia.stockActual) : 0;
        const requeridaPorUnidad = Number(item.cantidad) || 0;
        const consumoNuevo =
          Math.round(requeridaPorUnidad * cantidadNumerica * 10000) / 10000;
        const consumoPrevio = mapaConsumoPrevio.get(item.materiaPrimaId) ?? 0;
        const deltaNeto = Math.round((consumoNuevo - consumoPrevio) * 10000) / 10000;
        const remanente = Math.round((stockActual - deltaNeto) * 10000) / 10000;
        const insuficiente = deltaNeto > 0 && remanente < 0;

        return {
          materiaPrimaId: item.materiaPrimaId,
          nombreMateriaPrima: item.nombreMateriaPrima || materia?.nombre || 'Insumo',
          cantidadRequeridaPorUnidad: requeridaPorUnidad,
          cantidadTotalConsumida: deltaNeto,
          unidadMedida: item.unidadMedida || materia?.unidadMedida || 'u',
          stockActualDisponible: stockActual,
          stockRemanenteProyectado: remanente,
          insuficiente,
        };
      });

      return {
        productoId: productoSeleccionado.id,
        cantidadElaborada: cantidadNumerica,
        ingredientes,
        hayStockInsuficiente: ingredientes.some((i) => i.insuficiente),
      };
    }

    // Si cambió de producto al editar, reponemos virtualmente el consumo previo antes de simular el nuevo plato
    const materiasConRestitucion = materiasPrimas.map((mp) => {
      const restituir = mapaConsumoPrevio.get(mp.id) ?? 0;
      return restituir > 0
        ? { ...mp, stockActual: Math.round((mp.stockActual + restituir) * 10000) / 10000 }
        : mp;
    });

    return calcularConsumoIngredientes(
      productoSeleccionado.id,
      productoSeleccionado.ingredientes,
      cantidadNumerica,
      materiasConRestitucion
    );
  }, [productoSeleccionado, cantidadNumerica, materiasPrimas, loteAEditar, productos, esEdicionMismoProducto]);

  const opcionesRecetas = useMemo<OpcionSelector[]>(
    () =>
      productosConReceta.map((p) => ({
        id: p.id,
        etiqueta: p.nombre,
        detalle: `${p.categoria} · En freezer: ${p.stockActual} ${p.unidadVenta}`,
      })),
    [productosConReceta]
  );

  if (!abierto) return null;

  const handleSumarCantidad = (delta: number) => {
    const actual = parseFloat(cantidadElaborada) || 0;
    const nueva = Math.max(1, actual + delta);
    setCantidadElaborada(nueva.toString());
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorValidacion(null);

    if (!productoSeleccionadoId) {
      setErrorValidacion('Por favor seleccioná el plato que vas a cocinar.');
      return;
    }

    if (!cantidadNumerica || cantidadNumerica <= 0) {
      setErrorValidacion('La cantidad elaborada debe ser mayor a cero.');
      return;
    }

    if (!productoSeleccionado || productoSeleccionado.ingredientes.length === 0) {
      setErrorValidacion('Este producto no tiene ingredientes cargados en su receta.');
      return;
    }

    if (resumenConsumo?.hayStockInsuficiente && !confirmarStockInsuficiente) {
      setErrorValidacion(
        'Uno o más insumos no tienen stock suficiente. Marcá la casilla de confirmación si deseás registrar el lote de todos modos.'
      );
      return;
    }

    setGuardando(true);
    try {
      await onGuardar(
        {
          productoId: productoSeleccionadoId,
          cantidadElaborada: cantidadNumerica,
          fecha: fecha || obtenerFechaHoyLocal(),
          observaciones: observaciones.trim() || undefined,
        },
        productoSeleccionado.ingredientes
      );
      limpiarBorrador();
      onCerrarRef.current();
    } catch (err) {
      const mensaje =
        err instanceof Error ? err.message : 'Error al registrar el lote de producción.';
      setErrorValidacion(mensaje);
    } finally {
      setGuardando(false);
    }
  };

  const estiloInput =
    'w-full bg-white dark:bg-[#1A1715] border border-stone-300 dark:border-[#4A413B] rounded-xl p-2.5 text-sm text-stone-900 dark:text-[#F5F2E4] placeholder:text-stone-400 dark:placeholder:text-stone-500 ' +
    'hover:border-stone-400 dark:hover:border-[#63574F] active:border-marca-canela dark:active:border-marca-canelaClaro ' +
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro focus-visible:border-marca-canela dark:focus-visible:border-marca-canelaClaro ' +
    'disabled:bg-stone-100 dark:disabled:bg-[#151210] disabled:text-stone-400 dark:disabled:text-stone-600 disabled:border-stone-200 dark:disabled:border-[#2E2824] disabled:cursor-not-allowed ' +
    'transition-colors duration-150';

  return (
    <div
      className="fixed inset-0 z-50 bg-stone-900/60 dark:bg-black/75 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-modal-produccion"
      onClick={(e) => {
        if (e.target === e.currentTarget && !guardando) handleCerrarYLimpiar();
      }}
    >
      <div
        className="relative w-full max-w-lg bg-white dark:bg-[#24201D] rounded-2xl shadow-2xl border border-stone-300 dark:border-[#3A332E] overflow-hidden flex flex-col max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Franja superior con acento en gradiente de marca */}
        <div className="h-1 w-full bg-gradient-to-r from-marca-tomate via-marca-canela to-marca-otono shrink-0" />

        {/* Cabecera del Modal */}
        <div className="px-5 py-3.5 border-b border-stone-200 dark:border-[#3A332E] flex items-center justify-between gap-3 bg-stone-50 dark:bg-[#1E1A17] shrink-0">
          <h2 id="titulo-modal-produccion" className="font-titular font-bold text-stone-900 dark:text-[#F5F2E4] text-lg sm:text-xl leading-tight">
            {loteAEditar ? 'Editar Lote de Producción' : 'Cocinar Lote de Producción'}
          </h2>

          <button
            type="button"
            onClick={handleCerrarYLimpiar}
            disabled={guardando}
            aria-label="Cerrar modal"
            className="min-h-[40px] min-w-[40px] shrink-0 flex items-center justify-center text-stone-600 dark:text-[#B8AFA6] hover:text-stone-900 dark:hover:text-[#F5F2E4] hover:bg-stone-200/70 dark:hover:bg-[#2F2A26] active:bg-stone-300/70 dark:active:bg-[#3A332E] active:scale-95 rounded-xl transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro disabled:opacity-50 disabled:pointer-events-none"
          >
            <span className="text-xl leading-none font-bold" aria-hidden="true">&times;</span>
          </button>
        </div>

        {/* Cuerpo del Formulario */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
          {borradorRestaurado && (
            <div className="flex items-center justify-between gap-2 px-3 py-2 bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700/60 rounded-xl text-xs text-amber-900 dark:text-amber-200">
              <span className="font-medium">Borrador restaurado</span>
              <button
                type="button"
                onClick={handleDescartarBorrador}
                disabled={guardando}
                className="px-2.5 py-1 rounded-lg font-semibold text-marca-tomate dark:text-marca-tomateClaro bg-white dark:bg-[#24201D] border border-marca-tomate/30 dark:border-marca-tomateClaro/40 hover:bg-red-50 dark:hover:bg-red-950/40 active:bg-red-100 dark:active:bg-red-950/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-tomate dark:focus-visible:ring-marca-tomateClaro disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                Descartar
              </button>
            </div>
          )}

          {errorValidacion && (
            <div
              role="alert"
              className="p-3 bg-red-50 dark:bg-red-950/40 border border-marca-tomate/40 dark:border-marca-tomateClaro/40 rounded-xl text-xs text-marca-tomate dark:text-red-200 font-medium space-y-1"
            >
              <p className="font-bold">Atención requerida:</p>
              <p>{errorValidacion}</p>
            </div>
          )}

          {/* 1. Selector de Producto */}
          <div className="min-w-0">
            <label
              htmlFor="select-producto-prod"
              className="block text-xs font-semibold text-stone-800 dark:text-[#E7E0D6] mb-1"
            >
              Plato a Elaborar *
            </label>
            {productosConReceta.length === 0 ? (
              <div className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700/60 rounded-xl text-xs text-amber-900 dark:text-amber-200">
                No hay productos con receta creada. Primero creá una receta en la solapa &ldquo;Recetas&rdquo;.
              </div>
            ) : (
              <SelectorBuscable
                id="select-producto-prod"
                opciones={opcionesRecetas}
                valor={productoSeleccionadoId}
                onChange={setProductoSeleccionadoId}
                disabled={guardando}
                tituloMovil="Elegir receta"
                placeholderBusqueda="Buscar receta..."
              />
            )}
          </div>

          {/* 2. Cantidad elaborada con botones de ajuste rápido */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="input-cantidad" className="text-xs font-semibold text-stone-800 dark:text-[#E7E0D6]">
                Cantidad a Cocinar{' '}
                {productoSeleccionado && `(${productoSeleccionado.unidadVenta})`} *
              </label>
              <span className="text-[11px] text-stone-600 dark:text-[#B8AFA6]">Ajuste rápido:</span>
            </div>

            <div className="flex items-center gap-2">
              <input
                id="input-cantidad"
                name="cantidadElaborada"
                type="number"
                min="0.1"
                step="any"
                value={cantidadElaborada}
                onChange={(e) => setCantidadElaborada(e.target.value)}
                disabled={guardando}
                placeholder="Ej. 10"
                className={`${estiloInput} text-base font-bold text-center flex-1 min-w-0`}
                required
              />

              <div className="flex gap-1 shrink-0">
                {[1, 5, 10].map((num) => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => handleSumarCantidad(num)}
                    disabled={guardando}
                    className="min-h-[44px] min-w-[44px] px-2 py-1 text-xs font-bold bg-white dark:bg-[#1A1715] hover:bg-stone-100 dark:hover:bg-[#2F2A26] active:bg-stone-200 dark:active:bg-[#3A332E] border border-stone-300 dark:border-[#4A413B] rounded-xl text-stone-800 dark:text-[#F5F2E4] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    +{num}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 3. Fecha y Observaciones */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="min-w-0">
              <label htmlFor="input-fecha" className="block text-xs font-semibold text-stone-800 dark:text-[#E7E0D6] mb-1">
                Fecha de Elaboración *
              </label>
              <input
                id="input-fecha"
                name="fecha"
                type="date"
                value={fecha}
                onChange={(e) => setFecha(e.target.value)}
                disabled={guardando}
                className={`${estiloInput} dark:[color-scheme:dark]`}
                required
              />
            </div>

            <div className="min-w-0">
              <label htmlFor="input-notas" className="block text-xs font-semibold text-stone-800 dark:text-[#E7E0D6] mb-1">
                Observaciones (opcional)
              </label>
              <input
                id="input-notas"
                name="observaciones"
                type="text"
                value={observaciones}
                onChange={(e) => setObservaciones(e.target.value)}
                disabled={guardando}
                placeholder="Ej. Rindió 2 unidades extra"
                className={estiloInput}
              />
            </div>
          </div>

          {/* 4. Simulador en Vivo de Insumos a Consumir */}
          {resumenConsumo && resumenConsumo.ingredientes.length > 0 && (
            <div className="bg-stone-50 dark:bg-[#1E1A17] rounded-xl border border-stone-200 dark:border-[#3A332E] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between border-b border-stone-200 dark:border-[#3A332E] pb-2">
                <span className="text-xs font-bold text-stone-900 dark:text-[#F5F2E4]">
                  {esEdicionMismoProducto
                    ? 'Variación neta de insumos (edición)'
                    : 'Insumos a descontar según receta'}
                </span>
                <span className="text-[11px] text-stone-600 dark:text-[#B8AFA6]">
                  {esEdicionMismoProducto && loteAEditar
                    ? `Dif. lote: ${
                        cantidadNumerica - loteAEditar.cantidadElaborada >= 0 ? '+' : ''
                      }${Math.round((cantidadNumerica - loteAEditar.cantidadElaborada) * 10000) / 10000}`
                    : `${resumenConsumo.ingredientes.length} insumos`}
                </span>
              </div>

              <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                {resumenConsumo.ingredientes.map((ing) => (
                  <div
                    key={ing.materiaPrimaId}
                    className={`flex items-center justify-between p-2.5 rounded-xl text-xs border ${
                      ing.insuficiente
                        ? 'bg-red-50 dark:bg-red-950/40 border-marca-tomate/40 dark:border-marca-tomateClaro/40 text-stone-900 dark:text-[#F5F2E4]'
                        : 'bg-white dark:bg-[#24201D] border-stone-200 dark:border-[#3A332E] text-stone-800 dark:text-[#E7E0D6]'
                    }`}
                  >
                    <div className="min-w-0 pr-2">
                      <p className="font-semibold text-stone-900 dark:text-[#F5F2E4] truncate">{ing.nombreMateriaPrima}</p>
                      <p className="text-[11px] text-stone-600 dark:text-[#B8AFA6]">
                        Por unidad: {ing.cantidadRequeridaPorUnidad} {ing.unidadMedida} • En alacena:{' '}
                        {ing.stockActualDisponible} {ing.unidadMedida}
                      </p>
                    </div>

                    <div className="text-right shrink-0">
                      <span
                        className={`font-bold ${
                          ing.insuficiente
                            ? 'text-marca-tomate dark:text-marca-tomateClaro'
                            : ing.cantidadTotalConsumida < 0
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-stone-900 dark:text-[#F5F2E4]'
                        }`}
                      >
                        {ing.cantidadTotalConsumida < 0
                          ? `+${Math.abs(ing.cantidadTotalConsumida)}`
                          : ing.cantidadTotalConsumida === 0
                          ? '0'
                          : `-${ing.cantidadTotalConsumida}`}{' '}
                        {ing.unidadMedida}
                      </span>
                      <p
                        className={`text-[10px] font-medium ${
                          ing.insuficiente
                            ? 'text-marca-tomate dark:text-marca-tomateClaro font-bold'
                            : 'text-stone-600 dark:text-[#B8AFA6]'
                        }`}
                      >
                        {ing.insuficiente
                          ? `Faltan ${Math.abs(ing.stockRemanenteProyectado)} ${ing.unidadMedida}`
                          : `Quedan ${ing.stockRemanenteProyectado} ${ing.unidadMedida}`}
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              {/* Advertencia si hay stock insuficiente */}
              {resumenConsumo.hayStockInsuficiente && (
                <div className="pt-2 border-t border-stone-200 dark:border-[#3A332E] space-y-2">
                  <div className="p-2.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700/60 rounded-xl text-xs text-amber-900 dark:text-amber-200 space-y-0.5">
                    <p className="font-bold">Stock de insumos ajustado</p>
                    <p className="text-[11px]">
                      Uno o más ingredientes no alcanzan en la alacena. Si ya cocinaste el lote, podés confirmar igual para asentar el freezer.
                    </p>
                  </div>

                  <label
                    htmlFor="checkbox-confirmar-stock"
                    className="flex items-center gap-2 cursor-pointer pt-1 text-xs text-stone-800 dark:text-[#E7E0D6] font-medium"
                  >
                    <input
                      id="checkbox-confirmar-stock"
                      name="confirmarStockInsuficiente"
                      type="checkbox"
                      checked={confirmarStockInsuficiente}
                      onChange={(e) => setConfirmarStockInsuficiente(e.target.checked)}
                      disabled={guardando}
                      className="rounded border-stone-300 dark:border-[#4A413B] bg-white dark:bg-[#1A1715] text-marca-canela hover:border-stone-400 dark:hover:border-[#63574F] active:border-marca-canela focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro disabled:opacity-50 disabled:cursor-not-allowed h-4 w-4 transition-colors"
                    />
                    <span>Confirmo que cociné el lote a pesar del stock negativo proyectado</span>
                  </label>
                </div>
              )}
            </div>
          )}

          {/* Botones de Acción */}
          <div className="pt-3 border-t border-stone-200 dark:border-[#3A332E] flex items-center justify-end gap-2.5 shrink-0">
            <Boton
              type="button"
              variante="cancelar"
              tamano="mediano"
              onClick={handleCerrarYLimpiar}
              disabled={guardando}
            >
              Cancelar
            </Boton>
            <Boton
              type="submit"
              variante="tomate"
              tamano="mediano"
              disabled={guardando || productosConReceta.length === 0}
            >
              {guardando ? 'Guardando...' : loteAEditar ? 'Guardar Cambios' : 'Asentar Producción'}
            </Boton>
          </div>
        </form>
      </div>
    </div>
  );
};
