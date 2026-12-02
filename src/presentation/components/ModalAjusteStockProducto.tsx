import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Producto,
  MotivoAjusteStock,
  AjusteStockProductoInput,
} from '../../domain/models/producto.ts';
import { calcularVariacionAjusteStock } from '../../domain/services/produccionServicio.ts';
import { useBorradorFormulario } from '../hooks/useBorradorFormulario.ts';
import { Boton } from './Boton.tsx';

export interface ModalAjusteStockProductoProps {
  abierto: boolean;
  producto: Producto | null;
  onCerrar: () => void;
  onGuardar: (input: AjusteStockProductoInput) => Promise<void>;
}

interface BorradorAjusteStock {
  nuevoStock: string;
  motivo: MotivoAjusteStock;
  observaciones: string;
}

const MOTIVOS_AJUSTE: { id: MotivoAjusteStock; label: string; descripcion: string }[] = [
  {
    id: 'Consumo personal',
    label: 'Consumo personal / familiar',
    descripcion: 'Almuerzo o cena propia retirada del freezer',
  },
  {
    id: 'Regalo / Degustación',
    label: 'Regalo / Degustación',
    descripcion: 'Obsequios a clientes, amigos o muestras comerciales',
  },
  {
    id: 'Merma / Rotura',
    label: 'Merma / Rotura / Descarte',
    descripcion: 'Paquetes dañados, roturas o descarte en freezer',
  },
  {
    id: 'Ajuste de inventario',
    label: 'Ajuste de inventario (Conteo físico)',
    descripcion: 'Corrección manual tras recuento físico de bandejas',
  },
];

/**
 * Modal accesible para ajustar manualmente el stock físico de productos congelados en freezer.
 * No altera materias primas de la alacena.
 * Cumple estrictamente con los 5 estados obligatorios en cada control de UI.
 */
export const ModalAjusteStockProducto: React.FC<ModalAjusteStockProductoProps> = ({
  abierto,
  producto,
  onCerrar,
  onGuardar,
}) => {
  const [nuevoStock, setNuevoStock] = useState<string>('0');
  const [motivo, setMotivo] = useState<MotivoAjusteStock>('Consumo personal');
  const [observaciones, setObservaciones] = useState<string>('');
  const [guardando, setGuardando] = useState<boolean>(false);
  const [errorValidacion, setErrorValidacion] = useState<string | null>(null);
  const [claveInicializada, setClaveInicializada] = useState<string | null>(null);

  const inputStockRef = useRef<HTMLInputElement>(null);
  const elementoPrevioRef = useRef<HTMLElement | null>(null);
  const onCerrarRef = useRef(onCerrar);
  const snapshotInicialRef = useRef<string>('');

  const productoId = producto?.id ?? null;
  const claveBorrador = `ajuste_stock_${productoId || 'sin_id'}`;
  const {
    borradorRestaurado,
    leerBorrador,
    guardarBorrador,
    limpiarBorrador,
    marcarBorradorRestaurado,
  } = useBorradorFormulario<BorradorAjusteStock>(claveBorrador);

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

  // Inicialización de valores solo al abrir o cambiar producto.id y restauración de foco
  useEffect(() => {
    if (!abierto || !producto) {
      if (claveInicializada !== null) {
        setClaveInicializada(null);
      }
      marcarBorradorRestaurado(false);
      if (!abierto && elementoPrevioRef.current) {
        elementoPrevioRef.current.focus();
        elementoPrevioRef.current = null;
      }
      return;
    }

    if (claveInicializada === claveBorrador) return;

    elementoPrevioRef.current = document.activeElement as HTMLElement | null;
    const borrador = leerBorrador();
    const iniciales: BorradorAjusteStock = borrador ?? {
      nuevoStock: producto.stockActual.toString(),
      motivo: 'Consumo personal',
      observaciones: '',
    };

    setNuevoStock(iniciales.nuevoStock);
    setMotivo(iniciales.motivo);
    setObservaciones(iniciales.observaciones);
    setErrorValidacion(null);
    setGuardando(false);
    marcarBorradorRestaurado(Boolean(borrador));
    snapshotInicialRef.current = JSON.stringify(iniciales);
    setClaveInicializada(claveBorrador);

    const timer = setTimeout(() => {
      if (inputStockRef.current) {
        inputStockRef.current.focus();
        inputStockRef.current.select();
      }
    }, 50);
    return () => clearTimeout(timer);
  }, [abierto, productoId, claveInicializada, claveBorrador, leerBorrador, marcarBorradorRestaurado, producto]);

  // Persistir borrador mientras el usuario edita
  useEffect(() => {
    if (!abierto || !producto || claveInicializada !== claveBorrador) return;
    const actual: BorradorAjusteStock = { nuevoStock, motivo, observaciones };
    if (JSON.stringify(actual) === snapshotInicialRef.current) return;
    guardarBorrador(actual);
  }, [abierto, producto, claveInicializada, claveBorrador, nuevoStock, motivo, observaciones, guardarBorrador]);

  // Cierre accesible con tecla Escape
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
    if (!producto) return;
    limpiarBorrador();
    const defaults: BorradorAjusteStock = {
      nuevoStock: producto.stockActual.toString(),
      motivo: 'Consumo personal',
      observaciones: '',
    };
    setNuevoStock(defaults.nuevoStock);
    setMotivo(defaults.motivo);
    setObservaciones(defaults.observaciones);
    setErrorValidacion(null);
    snapshotInicialRef.current = JSON.stringify(defaults);
    inputStockRef.current?.focus();
  };

  // Cálculo numérico y diferencia visual en tiempo real
  const nuevoStockNum = useMemo(() => {
    const parseado = parseFloat(nuevoStock);
    return isNaN(parseado) ? null : parseado;
  }, [nuevoStock]);

  const esValido = nuevoStockNum !== null && nuevoStockNum >= 0 && Number.isFinite(nuevoStockNum);

  const diferencia = useMemo(() => {
    if (!producto || nuevoStockNum === null) return 0;
    return calcularVariacionAjusteStock(producto.stockActual, nuevoStockNum);
  }, [producto, nuevoStockNum]);

  // Modificación rápida táctil
  const aplicarAjusteRelativo = (delta: number) => {
    if (!producto) return;
    const base = nuevoStockNum !== null && nuevoStockNum >= 0 ? nuevoStockNum : producto.stockActual;
    const siguiente = Math.max(0, Math.round((base + delta) * 1000) / 1000);
    setNuevoStock(siguiente.toString());
    setErrorValidacion(null);
  };

  if (!abierto || !producto) {
    return null;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (guardando) return;
    setErrorValidacion(null);

    if (nuevoStockNum === null || nuevoStockNum < 0 || !Number.isFinite(nuevoStockNum)) {
      setErrorValidacion('El stock físico no puede ser negativo.');
      inputStockRef.current?.focus();
      return;
    }

    setGuardando(true);
    try {
      await onGuardar({
        nuevoStock: nuevoStockNum,
        motivo,
        observaciones: observaciones.trim() || undefined,
      });
      limpiarBorrador();
      onCerrarRef.current();
    } catch (err) {
      const mensaje = err instanceof Error ? err.message : 'Error al guardar el ajuste de stock.';
      setErrorValidacion(mensaje);
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-stone-900/60 dark:bg-black/75 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-modal-ajuste-stock"
      aria-describedby="descripcion-modal-ajuste-stock"
      onClick={(e) => {
        if (e.target === e.currentTarget && !guardando) handleCerrarYLimpiar();
      }}
    >
      <div
        className="relative w-full sm:max-w-md bg-white dark:bg-[#24201D] rounded-2xl shadow-2xl border border-stone-300 dark:border-[#3A332E] overflow-hidden flex flex-col max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Franja superior con acento en gradiente de marca */}
        <div className="h-1 w-full bg-gradient-to-r from-marca-tomate via-marca-canela to-marca-otono shrink-0" />

        {/* Encabezado */}
        <div className="px-5 py-3.5 border-b border-stone-200 dark:border-[#3A332E] flex items-center justify-between gap-3 bg-stone-50 dark:bg-[#1E1A17] shrink-0">
          <div className="min-w-0">
            <h2
              id="titulo-modal-ajuste-stock"
              className="font-titular font-bold text-stone-900 dark:text-[#F5F2E4] text-lg sm:text-xl leading-tight"
            >
              Ajustar stock
            </h2>
            <p id="descripcion-modal-ajuste-stock" className="text-xs text-stone-600 dark:text-[#B8AFA6] mt-0.5 truncate">
              {producto.nombre} · {producto.categoria}
            </p>
          </div>

          <button
            type="button"
            onClick={handleCerrarYLimpiar}
            disabled={guardando}
            aria-label="Cerrar modal de ajuste de stock"
            className="min-h-[40px] min-w-[40px] shrink-0 flex items-center justify-center text-stone-600 dark:text-[#B8AFA6] hover:text-stone-900 dark:hover:text-[#F5F2E4] hover:bg-stone-200/70 dark:hover:bg-[#2F2A26] active:bg-stone-300/70 dark:active:bg-[#3A332E] active:scale-95 rounded-xl transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro disabled:opacity-50 disabled:pointer-events-none"
          >
            <span className="text-xl leading-none font-bold" aria-hidden="true">&times;</span>
          </button>
        </div>

        {/* Formulario */}
        <form onSubmit={handleSubmit} className="p-5 overflow-y-auto space-y-4">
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
              <p className="font-bold">Atención:</p>
              <p>{errorValidacion}</p>
            </div>
          )}

          {/* Banner de Aislamiento de Materias Primas */}
          <div className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700/60 rounded-xl text-xs text-amber-900 dark:text-amber-200 space-y-1">
            <p className="font-bold">Aviso de inventario</p>
            <p className="leading-relaxed text-[11px]">
              Actualiza <strong>solo el stock en freezer</strong>.{' '}
              <strong>No descuenta ni repone insumos</strong> en la alacena porque el plato ya fue cocinado.
            </p>
          </div>

          {/* Tarjeta de Stock Actual vs Nuevo */}
          <div className="bg-stone-50 dark:bg-[#1E1A17] border border-stone-200 dark:border-[#3A332E] rounded-xl p-3 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="text-stone-600 dark:text-[#B8AFA6] font-medium">Stock actual en freezer:</span>
              <span className="font-bold text-stone-900 dark:text-[#F5F2E4]">
                {producto.stockActual} {producto.unidadVenta}
              </span>
            </div>

            {/* Input de nuevo stock */}
            <div className="space-y-1.5">
              <label
                htmlFor="input-nuevo-stock-fisico"
                className="block text-xs font-semibold text-stone-800 dark:text-[#E7E0D6]"
              >
                Nuevo stock físico contado: <span className="text-marca-tomate dark:text-marca-tomateClaro">*</span>
              </label>
              <div className="flex items-center gap-2">
                <input
                  ref={inputStockRef}
                  id="input-nuevo-stock-fisico"
                  name="nuevoStockFisico"
                  type="number"
                  min="0"
                  step="any"
                  value={nuevoStock}
                  onChange={(e) => {
                    setNuevoStock(e.target.value);
                    setErrorValidacion(null);
                  }}
                  disabled={guardando}
                  required
                  placeholder="0"
                  className="flex-1 min-w-0 px-3 py-2 text-base font-bold bg-white dark:bg-[#1A1715] text-stone-900 dark:text-[#F5F2E4] placeholder:text-stone-400 dark:placeholder:text-stone-500 border border-stone-300 dark:border-[#4A413B] rounded-xl shadow-sm transition-colors hover:border-stone-400 dark:hover:border-[#63574F] active:border-marca-canela dark:active:border-marca-canelaClaro focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro focus-visible:border-marca-canela dark:focus-visible:border-marca-canelaClaro disabled:opacity-50 disabled:bg-stone-100 dark:disabled:bg-[#151210] disabled:cursor-not-allowed text-center"
                />
                <span className="text-xs font-semibold text-stone-600 dark:text-[#B8AFA6] shrink-0">
                  {producto.unidadVenta}
                </span>
              </div>
              {nuevoStockNum !== null && nuevoStockNum < 0 && (
                <p className="text-[11px] font-semibold text-marca-tomate dark:text-marca-tomateClaro">
                  El stock físico no puede ser menor a 0.
                </p>
              )}
              {nuevoStock.trim() === '' && (
                <p className="text-[11px] font-medium text-stone-600 dark:text-[#B8AFA6]">
                  Ingresá la cantidad física de unidades en freezer.
                </p>
              )}
            </div>

            {/* Botones de ajuste rápido (-5, -1, +1, +5) */}
            <div className="space-y-1">
              <span className="text-[11px] text-stone-600 dark:text-[#B8AFA6] font-medium">Ajuste rápido:</span>
              <div className="grid grid-cols-4 gap-1.5">
                {[
                  { valor: -5, etiqueta: '-5' },
                  { valor: -1, etiqueta: '-1' },
                  { valor: +1, etiqueta: '+1' },
                  { valor: +5, etiqueta: '+5' },
                ].map((btn) => (
                  <button
                    key={btn.etiqueta}
                    type="button"
                    onClick={() => aplicarAjusteRelativo(btn.valor)}
                    disabled={guardando || (btn.valor < 0 && (nuevoStockNum ?? 0) <= 0)}
                    className="min-h-[44px] py-1.5 px-2 text-xs font-bold rounded-xl border border-stone-300 dark:border-[#4A413B] bg-white dark:bg-[#1A1715] text-stone-800 dark:text-[#F5F2E4] hover:bg-stone-100 dark:hover:bg-[#2F2A26] hover:border-stone-400 dark:hover:border-[#63574F] active:bg-stone-200 dark:active:bg-[#3A332E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                    aria-label={`Ajustar ${btn.etiqueta} ${producto.unidadVenta}`}
                  >
                    {btn.etiqueta}
                  </button>
                ))}
              </div>
            </div>

            {/* Diferencia */}
            <div className="pt-2 border-t border-stone-200 dark:border-[#3A332E] flex items-center justify-between text-xs gap-2">
              <span className="text-stone-600 dark:text-[#B8AFA6] font-medium">Variación de inventario:</span>
              {nuevoStockNum === null ? (
                <span className="text-marca-tomate dark:text-marca-tomateClaro font-semibold bg-red-50 dark:bg-red-950/40 border border-marca-tomate/30 dark:border-marca-tomateClaro/40 px-2 py-0.5 rounded text-[11px]">
                  Número inválido
                </span>
              ) : nuevoStockNum < 0 ? (
                <span className="text-marca-tomate dark:text-marca-tomateClaro font-bold bg-red-50 dark:bg-red-950/40 border border-marca-tomate/40 dark:border-marca-tomateClaro/40 px-2 py-0.5 rounded text-[11px]">
                  Inválido (no puede ser negativo)
                </span>
              ) : diferencia === 0 ? (
                <span className="font-semibold text-stone-700 dark:text-[#E7E0D6] bg-stone-200/80 dark:bg-[#2F2A26] px-2 py-0.5 rounded text-[11px]">
                  Sin cambios (0 {producto.unidadVenta})
                </span>
              ) : diferencia > 0 ? (
                <span className="font-bold text-emerald-800 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-950/60 px-2 py-0.5 rounded text-[11px]">
                  +{diferencia} {producto.unidadVenta} (Aumento)
                </span>
              ) : (
                <span className="font-bold text-white bg-marca-tomate px-2 py-0.5 rounded text-[11px]">
                  {diferencia} {producto.unidadVenta} (Retiro / Salida)
                </span>
              )}
            </div>
          </div>

          {/* Selector de Motivo Obligatorio */}
          <div className="space-y-1.5 min-w-0">
            <label htmlFor="selector-motivo-ajuste" className="block text-xs font-semibold text-stone-800 dark:text-[#E7E0D6]">
              Motivo del ajuste: <span className="text-marca-tomate dark:text-marca-tomateClaro">*</span>
            </label>
            <select
              id="selector-motivo-ajuste"
              name="motivoAjuste"
              value={motivo}
              onChange={(e) => setMotivo(e.target.value as MotivoAjusteStock)}
              disabled={guardando}
              className="w-full px-3 py-2.5 text-xs bg-white dark:bg-[#1A1715] text-stone-900 dark:text-[#F5F2E4] border border-stone-300 dark:border-[#4A413B] rounded-xl shadow-sm transition-colors hover:border-stone-400 dark:hover:border-[#63574F] active:border-marca-canela dark:active:border-marca-canelaClaro focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro focus-visible:border-marca-canela dark:focus-visible:border-marca-canelaClaro disabled:opacity-50 disabled:bg-stone-100 dark:disabled:bg-[#151210] disabled:cursor-not-allowed"
            >
              {MOTIVOS_AJUSTE.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          {/* Campo Opcional de Observaciones */}
          <div className="space-y-1.5">
            <label
              htmlFor="textarea-observaciones-ajuste"
              className="block text-xs font-semibold text-stone-800 dark:text-[#E7E0D6]"
            >
              Observaciones adicionales (opcional):
            </label>
            <textarea
              id="textarea-observaciones-ajuste"
              name="observacionesAjuste"
              rows={2}
              value={observaciones}
              onChange={(e) => setObservaciones(e.target.value)}
              disabled={guardando}
              placeholder="ej. Degustación para evento, almuerzo familiar del domingo..."
              className="w-full px-3 py-2 text-xs bg-white dark:bg-[#1A1715] text-stone-900 dark:text-[#F5F2E4] border border-stone-300 dark:border-[#4A413B] rounded-xl shadow-sm transition-colors placeholder:text-stone-400 dark:placeholder:text-stone-500 hover:border-stone-400 dark:hover:border-[#63574F] active:border-marca-canela dark:active:border-marca-canelaClaro focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro focus-visible:border-marca-canela dark:focus-visible:border-marca-canelaClaro disabled:opacity-50 disabled:bg-stone-100 dark:disabled:bg-[#151210] disabled:cursor-not-allowed resize-none"
            />
          </div>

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
              disabled={guardando || !esValido}
            >
              {guardando ? 'Guardando...' : 'Confirmar Ajuste'}
            </Boton>
          </div>
        </form>
      </div>
    </div>
  );
};
