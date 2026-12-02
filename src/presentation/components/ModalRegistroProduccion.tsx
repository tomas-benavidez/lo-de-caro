import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Producto } from '../../domain/models/producto.ts';
import { MateriaPrima } from '../../domain/models/materiaPrima.ts';
import { LoteProduccion } from '../../domain/models/loteProduccion.ts';
import { NuevoLoteProduccionInput } from '../../infrastructure/repositories/loteProduccionRepositorio.ts';
import { calcularConsumoIngredientes } from '../../domain/services/produccionServicio.ts';
import { obtenerFechaHoyLocal } from '../../domain/utils/fechas.ts';
import { useBorradorFormulario } from '../hooks/useBorradorFormulario.ts';
import { Boton } from './Boton.tsx';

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

  const selectorProductoRef = useRef<HTMLSelectElement>(null);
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
      selectorProductoRef.current?.focus();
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
    selectorProductoRef.current?.focus();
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
    'w-full bg-white border border-stone-300 rounded-xl p-2.5 text-sm text-stone-900 placeholder:text-stone-400 ' +
    'hover:border-marca-canela active:border-marca-canela ' +
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela focus-visible:border-marca-canela ' +
    'disabled:bg-stone-100 disabled:opacity-50 disabled:cursor-not-allowed ' +
    'transition-all duration-150';

  return (
    <div
      className="fixed inset-0 z-50 bg-stone-900/50 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-modal-produccion"
      onClick={(e) => {
        if (e.target === e.currentTarget && !guardando) handleCerrarYLimpiar();
      }}
    >
      <div
        className="relative w-full max-w-lg bg-white/95 backdrop-blur-md rounded-2xl shadow-2xl border border-marca-canela/25 overflow-hidden flex flex-col max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Franja superior con acento en gradiente de marca */}
        <div className="h-1.5 w-full bg-gradient-to-r from-marca-tomate via-marca-canela to-marca-otono shrink-0" />

        {/* Cabecera del Modal */}
        <div className="px-5 py-4 border-b border-stone-200/80 flex items-center justify-between bg-stone-50/80 shrink-0 relative">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-marca-canela/10 border border-marca-canela/20 flex items-center justify-center text-marca-canela shrink-0">
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
              </svg>
            </div>
            <div>
              <h2 id="titulo-modal-produccion" className="font-titular font-bold text-stone-900 text-lg sm:text-xl">
                {loteAEditar ? 'Editar Lote de Producción' : 'Cocinar Lote de Producción'}
              </h2>
              <p className="text-xs text-stone-500">
                {loteAEditar
                  ? 'Modificá cantidad, fecha o plato y recalculá automáticamente el stock'
                  : 'Descuenta materias primas y suma producto al freezer'}
              </p>
            </div>
          </div>

          {/* Detalle decorativo sutil de marca */}
          <img
            src="/personajes/Recurso 7.svg"
            alt=""
            aria-hidden="true"
            className="absolute right-14 top-3 w-8 h-8 opacity-15 pointer-events-none select-none hidden sm:block"
          />

          <button
            type="button"
            onClick={handleCerrarYLimpiar}
            disabled={guardando}
            aria-label="Cerrar modal"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center text-stone-400 hover:text-stone-700 hover:bg-stone-200/60 active:bg-stone-200 active:scale-95 rounded-xl transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela disabled:opacity-50 disabled:pointer-events-none"
          >
            <span className="text-xl leading-none font-bold" aria-hidden="true">&times;</span>
          </button>
        </div>

        {/* Cuerpo del Formulario */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 space-y-4">
          {borradorRestaurado && (
            <div className="flex items-center justify-between gap-2 px-3 py-1.5 bg-amber-50 border border-amber-300/80 rounded-lg text-xs text-amber-900">
              <span className="font-medium">Borrador restaurado</span>
              <button
                type="button"
                onClick={handleDescartarBorrador}
                disabled={guardando}
                className="px-2 py-0.5 rounded font-semibold text-marca-tomate bg-white border border-marca-tomate/30 hover:bg-red-50 active:bg-red-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-tomate disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                Descartar
              </button>
            </div>
          )}

          {errorValidacion && (
            <div
              role="alert"
              className="p-3 bg-red-50 border border-marca-tomate/40 rounded-xl text-xs text-marca-tomate font-medium space-y-1"
            >
              <p className="font-bold">Atención requerida:</p>
              <p>{errorValidacion}</p>
            </div>
          )}

          {/* 1. Selector de Producto */}
          <div>
            <label
              htmlFor="selector-producto"
              className="block text-xs font-bold text-stone-700 mb-1"
            >
              Plato a Elaborar *
            </label>
            {productosConReceta.length === 0 ? (
              <div className="p-3 bg-orange-50 border border-marca-otono/30 rounded-lg text-xs text-stone-700">
                No hay productos con receta creada. Primero creá una receta en la solapa "Recetas".
              </div>
            ) : (
              <select
                id="selector-producto"
                name="productoId"
                ref={selectorProductoRef}
                value={productoSeleccionadoId}
                onChange={(e) => setProductoSeleccionadoId(e.target.value)}
                disabled={guardando}
                className={estiloInput}
                required
              >
                <option value="" disabled>
                  Seleccionar plato...
                </option>
                {productosConReceta.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nombre} ({p.categoria}) — Stock actual: {p.stockActual} {p.unidadVenta}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* 2. Cantidad elaborada con botones de ajuste rápido */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="input-cantidad" className="text-xs font-bold text-stone-700">
                Cantidad a Cocinar{' '}
                {productoSeleccionado && `(${productoSeleccionado.unidadVenta})`} *
              </label>
              <span className="text-[11px] text-stone-500">Ajuste rápido:</span>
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
                className={`${estiloInput} text-base font-bold text-center flex-1`}
                required
              />

              <div className="flex gap-1 shrink-0">
                {[1, 5, 10].map((num) => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => handleSumarCantidad(num)}
                    disabled={guardando}
                    className="min-h-[44px] min-w-[44px] px-2 py-1 text-xs font-bold bg-white hover:bg-stone-100 active:bg-stone-200 border border-stone-300 rounded-lg text-stone-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    +{num}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 3. Fecha y Observaciones */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="input-fecha" className="block text-xs font-bold text-stone-700 mb-1">
                Fecha de Elaboración *
              </label>
              <input
                id="input-fecha"
                name="fecha"
                type="date"
                value={fecha}
                onChange={(e) => setFecha(e.target.value)}
                disabled={guardando}
                className={estiloInput}
                required
              />
            </div>

            <div>
              <label htmlFor="input-notas" className="block text-xs font-bold text-stone-700 mb-1">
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

          {/* 4. Simulador en Vivo de Materias Primas a Consumir */}
          {resumenConsumo && resumenConsumo.ingredientes.length > 0 && (
            <div className="bg-white rounded-xl border border-stone-200 p-3.5 space-y-2.5 shadow-sm">
              <div className="flex items-center justify-between border-b border-stone-100 pb-2">
                <span className="text-xs font-bold text-stone-800">
                  {esEdicionMismoProducto
                    ? 'Variación neta de insumos (edición)'
                    : 'Insumos a descontar según receta'}
                </span>
                <span className="text-[11px] text-stone-500">
                  {esEdicionMismoProducto && loteAEditar
                    ? `Dif. lote: ${
                        cantidadNumerica - loteAEditar.cantidadElaborada >= 0 ? '+' : ''
                      }${Math.round((cantidadNumerica - loteAEditar.cantidadElaborada) * 10000) / 10000}`
                    : `${resumenConsumo.ingredientes.length} materias primas`}
                </span>
              </div>

              <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                {resumenConsumo.ingredientes.map((ing) => (
                  <div
                    key={ing.materiaPrimaId}
                    className={`flex items-center justify-between p-2 rounded-lg text-xs ${
                      ing.insuficiente
                        ? 'bg-red-50 border border-marca-tomate/30 text-stone-900'
                        : 'bg-stone-50 border border-stone-100 text-stone-800'
                    }`}
                  >
                    <div>
                      <p className="font-semibold text-stone-900">{ing.nombreMateriaPrima}</p>
                      <p className="text-[11px] text-stone-500">
                        Por unidad: {ing.cantidadRequeridaPorUnidad} {ing.unidadMedida} • En alacena:{' '}
                        {ing.stockActualDisponible} {ing.unidadMedida}
                      </p>
                    </div>

                    <div className="text-right shrink-0">
                      <span
                        className={`font-bold ${
                          ing.insuficiente
                            ? 'text-marca-tomate'
                            : ing.cantidadTotalConsumida < 0
                            ? 'text-emerald-700'
                            : 'text-stone-900'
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
                          ing.insuficiente ? 'text-marca-tomate font-bold' : 'text-stone-500'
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
                <div className="pt-2 border-t border-stone-100 space-y-2">
                  <div className="p-2.5 bg-orange-50 border border-marca-otono/30 rounded-lg text-xs text-stone-800 flex items-start gap-2">
                    <span className="text-marca-otono font-bold text-sm leading-none">⚠️</span>
                    <div>
                      <p className="font-bold text-stone-900">Stock de insumos ajustado</p>
                      <p className="text-[11px] text-stone-600">
                        Uno o más ingredientes no alcanzan en la alacena. Si ya cocinaste el lote en
                        la realidad, podés forzar la confirmación para asentar el freezer.
                      </p>
                    </div>
                  </div>

                  <label
                    htmlFor="checkbox-confirmar-stock"
                    className="flex items-center gap-2 cursor-pointer pt-1 text-xs text-stone-800 font-medium"
                  >
                    <input
                      id="checkbox-confirmar-stock"
                      name="confirmarStockInsuficiente"
                      type="checkbox"
                      checked={confirmarStockInsuficiente}
                      onChange={(e) => setConfirmarStockInsuficiente(e.target.checked)}
                      disabled={guardando}
                      className="rounded border-stone-300 text-marca-canela hover:border-marca-canela active:border-marca-canela focus:ring-marca-canela focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela disabled:opacity-50 disabled:cursor-not-allowed h-4 w-4 transition-colors"
                    />
                    <span>Confirmo que cociné el lote a pesar del stock negativo proyectado</span>
                  </label>
                </div>
              )}
            </div>
          )}

          {/* Botones de Acción */}
          <div className="pt-3 border-t border-stone-200/80 flex items-center justify-end gap-2.5 shrink-0">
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
