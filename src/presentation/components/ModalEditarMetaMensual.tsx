import React, { useState, useEffect, useRef } from 'react';
import { Boton } from './Boton.tsx';
import { formatearMesLegible } from '../../domain/services/finanzaServicio.ts';

export interface ModalEditarMetaMensualProps {
  abierto: boolean;
  periodo: string; // 'YYYY-MM' o 'TODOS'
  valorActual: number;
  onCerrar: () => void;
  onGuardar: (nuevoMonto: number, periodo: string, guardarComoDefault?: boolean) => void;
}

/**
 * Modal accesible para editar la meta de retiro mensual de Caro.
 * Implementa trampa de foco accesible (WAI-ARIA), restauración de foco,
 * presets rápidos y validación defensiva.
 */
export const ModalEditarMetaMensual: React.FC<ModalEditarMetaMensualProps> = ({
  abierto,
  periodo,
  valorActual,
  onCerrar,
  onGuardar,
}) => {
  const [montoTexto, setMontoTexto] = useState('');
  const [aplicarComoDefault, setAplicarComoDefault] = useState(false);
  const [errorValidacion, setErrorValidacion] = useState<string | null>(null);

  const modalRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const ultimoFocoActivoRef = useRef<HTMLElement | null>(null);
  const abiertoPrevioRef = useRef(false);
  const onCerrarRef = useRef(onCerrar);

  useEffect(() => {
    onCerrarRef.current = onCerrar;
  }, [onCerrar]);

  // Inicialización solo al abrir (false -> true) y restauración de foco al cerrar
  useEffect(() => {
    if (abierto && !abiertoPrevioRef.current) {
      abiertoPrevioRef.current = true;
      ultimoFocoActivoRef.current = document.activeElement as HTMLElement | null;
      setMontoTexto(valorActual > 0 ? valorActual.toString() : '300000');
      setAplicarComoDefault(false);
      setErrorValidacion(null);
      const timer = setTimeout(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      }, 60);
      return () => clearTimeout(timer);
    }
    if (!abierto && abiertoPrevioRef.current) {
      abiertoPrevioRef.current = false;
      if (ultimoFocoActivoRef.current && typeof ultimoFocoActivoRef.current.focus === 'function') {
        ultimoFocoActivoRef.current.focus();
      }
    }
  }, [abierto, valorActual]);

  // Trampa de foco accesible (WAI-ARIA) y tecla Escape
  useEffect(() => {
    if (!abierto) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        onCerrarRef.current();
        return;
      }

      if (e.key === 'Tab' && modalRef.current) {
        const elementosInteractivos = modalRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );

        if (elementosInteractivos.length === 0) return;

        const primerElemento = elementosInteractivos[0];
        const ultimoElemento = elementosInteractivos[elementosInteractivos.length - 1];

        if (e.shiftKey) {
          if (document.activeElement === primerElemento) {
            e.preventDefault();
            ultimoElemento.focus();
          }
        } else {
          if (document.activeElement === ultimoElemento) {
            e.preventDefault();
            primerElemento.focus();
          }
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [abierto]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const limpio = montoTexto.trim();
    if (!limpio) {
      setErrorValidacion('Por favor ingresá un monto para tu objetivo mensual.');
      inputRef.current?.focus();
      return;
    }
    const parsed = parseFloat(limpio);
    if (isNaN(parsed) || parsed <= 0) {
      setErrorValidacion('Ingresá un monto objetivo válido mayor a $0.');
      inputRef.current?.focus();
      return;
    }
    const montoFinal = Math.round(parsed);
    onGuardar(montoFinal, periodo, aplicarComoDefault);
    onCerrar();
  };

  const seleccionarPreset = (preset: number) => {
    setMontoTexto(preset.toString());
    setErrorValidacion(null);
    inputRef.current?.focus();
  };

  if (!abierto) return null;

  const estiloInput =
    'w-full bg-white border border-stone-300 rounded-xl p-2.5 text-sm text-stone-900 placeholder:text-stone-400 ' +
    'hover:border-marca-canela active:border-marca-canela ' +
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela focus-visible:border-marca-canela ' +
    'disabled:bg-stone-100 disabled:opacity-50 disabled:cursor-not-allowed ' +
    'transition-all duration-150';

  const textoPeriodo =
    periodo === 'TODOS'
      ? 'Meta Mensual de Referencia General'
      : `Meta para ${formatearMesLegible(periodo)}`;

  return (
    <div
      className="fixed inset-0 z-50 bg-stone-900/50 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-modal-meta-mensual"
      ref={modalRef}
      onClick={(e) => {
        if (e.target === e.currentTarget) onCerrar();
      }}
    >
      <div
        className="relative w-full max-w-sm bg-white/95 backdrop-blur-md rounded-2xl shadow-2xl border border-marca-canela/25 overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Franja superior con acento en gradiente de marca */}
        <div className="h-1.5 w-full bg-gradient-to-r from-marca-tomate via-marca-canela to-marca-otono shrink-0" />

        {/* Cabecera */}
        <div className="px-5 py-4 border-b border-stone-200/80 flex items-center justify-between bg-stone-50/80 shrink-0 relative">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-marca-canela/10 border border-marca-canela/20 flex items-center justify-center text-marca-canela shrink-0">
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
              </svg>
            </div>
            <div>
              <h2 id="titulo-modal-meta-mensual" className="font-titular font-bold text-stone-900 text-lg sm:text-xl">
                Objetivo de Retiro Mensual
              </h2>
              <p className="text-xs text-stone-500">{textoPeriodo}</p>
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
            onClick={onCerrar}
            aria-label="Cerrar modal de meta mensual"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center text-stone-400 hover:text-stone-700 hover:bg-stone-200/60 active:bg-stone-200 active:scale-95 rounded-xl transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela disabled:opacity-50 disabled:pointer-events-none"
          >
            <span className="text-xl leading-none font-bold" aria-hidden="true">&times;</span>
          </button>
        </div>

        {/* Formulario */}
        <form onSubmit={handleSubmit} className="p-4 space-y-4">
          {errorValidacion && (
            <div
              role="alert"
              className="p-3 bg-red-50 border border-marca-tomate/40 rounded-xl text-xs text-marca-tomate font-medium"
            >
              {errorValidacion}
            </div>
          )}

          <div className="space-y-1.5">
            <label
              htmlFor="input-meta-mensual"
              className="block text-xs font-bold text-stone-700"
            >
              Monto objetivo mensual en pesos ($)
            </label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400 font-bold text-sm">
                $
              </span>
              <input
                id="input-meta-mensual"
                ref={inputRef}
                type="number"
                step="1000"
                min="0"
                value={montoTexto}
                onChange={(e) => {
                  setMontoTexto(e.target.value);
                  if (errorValidacion) setErrorValidacion(null);
                }}
                placeholder="Ej. 300000"
                className={`${estiloInput} pl-7 font-bold text-base`}
              />
            </div>

            {/* Presets rápidos */}
            <div className="pt-1">
              <span className="text-[10px] font-semibold text-stone-500 block mb-1">
                Atajos rápidos:
              </span>
              <div className="flex flex-wrap gap-1.5">
                {[300000, 350000, 400000, 500000].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => seleccionarPreset(preset)}
                    className="text-[11px] font-semibold px-2 py-1 rounded bg-stone-100 text-stone-700 border border-stone-200 hover:bg-stone-200 hover:border-stone-300 active:bg-stone-300 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                  >
                    ${preset.toLocaleString('es-AR')}
                  </button>
                ))}
              </div>
            </div>

            <p className="text-[11px] text-stone-500 leading-relaxed pt-1">
              Ajustá tu meta para reflejar tus expectativas o la temporada. El porcentaje de avance
              se recalculará automáticamente frente a tu ganancia neta.
            </p>
          </div>

          {/* Opción para guardar también como default general */}
          {periodo !== 'TODOS' && (
            <div className="pt-2 border-t border-stone-200/80">
              <label className="flex items-start gap-2 cursor-pointer group">
                <input
                  type="checkbox"
                  checked={aplicarComoDefault}
                  onChange={(e) => setAplicarComoDefault(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded border-stone-300 text-marca-canela focus-visible:ring-2 focus-visible:ring-marca-canela disabled:cursor-not-allowed"
                />
                <span className="text-xs text-stone-700 group-hover:text-stone-900 leading-tight">
                  Guardar también como objetivo mensual base para futuros meses
                </span>
              </label>
            </div>
          )}

          <div className="pt-3 border-t border-stone-200/80 flex items-center justify-end gap-2.5">
            <Boton
              type="button"
              variante="cancelar"
              tamano="mediano"
              onClick={onCerrar}
            >
              Cancelar
            </Boton>
            <Boton
              type="submit"
              variante="tomate"
              tamano="mediano"
            >
              Guardar Objetivo
            </Boton>
          </div>
        </form>
      </div>
    </div>
  );
};
