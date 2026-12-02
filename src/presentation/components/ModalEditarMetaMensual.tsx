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
    'w-full bg-white dark:bg-[#1A1715] border border-stone-300 dark:border-[#4A413B] rounded-xl p-2.5 text-sm text-stone-900 dark:text-[#F5F2E4] placeholder:text-stone-400 dark:placeholder:text-stone-500 ' +
    'hover:border-stone-400 dark:hover:border-[#63574F] active:border-marca-canela dark:active:border-marca-canelaClaro ' +
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro focus-visible:border-marca-canela dark:focus-visible:border-marca-canelaClaro ' +
    'disabled:bg-stone-100 dark:disabled:bg-[#151210] disabled:text-stone-400 dark:disabled:text-stone-600 disabled:border-stone-200 dark:disabled:border-[#2E2824] disabled:cursor-not-allowed ' +
    'transition-colors duration-150';

  const textoPeriodo =
    periodo === 'TODOS'
      ? 'Objetivo general de referencia'
      : `Objetivo para ${formatearMesLegible(periodo)}`;

  return (
    <div
      className="fixed inset-0 z-50 bg-stone-900/60 dark:bg-black/75 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-modal-meta-mensual"
      ref={modalRef}
      onClick={(e) => {
        if (e.target === e.currentTarget) onCerrar();
      }}
    >
      <div
        className="relative w-full max-w-sm bg-white dark:bg-[#24201D] rounded-2xl shadow-2xl border border-stone-300 dark:border-[#3A332E] overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Franja superior con acento en gradiente de marca */}
        <div className="h-1 w-full bg-gradient-to-r from-marca-tomate via-marca-canela to-marca-otono shrink-0" />

        {/* Cabecera */}
        <div className="px-5 py-3.5 border-b border-stone-200 dark:border-[#3A332E] flex items-center justify-between gap-3 bg-stone-50 dark:bg-[#1E1A17] shrink-0">
          <div className="min-w-0">
            <h2 id="titulo-modal-meta-mensual" className="font-titular font-bold text-stone-900 dark:text-[#F5F2E4] text-lg sm:text-xl leading-tight">
              Objetivo del mes
            </h2>
            <p className="text-xs text-stone-600 dark:text-[#B8AFA6] mt-0.5 truncate">{textoPeriodo}</p>
          </div>

          <button
            type="button"
            onClick={onCerrar}
            aria-label="Cerrar modal de meta mensual"
            className="min-h-[40px] min-w-[40px] shrink-0 flex items-center justify-center text-stone-600 dark:text-[#B8AFA6] hover:text-stone-900 dark:hover:text-[#F5F2E4] hover:bg-stone-200/70 dark:hover:bg-[#2F2A26] active:bg-stone-300/70 dark:active:bg-[#3A332E] active:scale-95 rounded-xl transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro disabled:opacity-50 disabled:pointer-events-none"
          >
            <span className="text-xl leading-none font-bold" aria-hidden="true">&times;</span>
          </button>
        </div>

        {/* Formulario */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {errorValidacion && (
            <div
              role="alert"
              className="p-3 bg-red-50 dark:bg-red-950/40 border border-marca-tomate/40 dark:border-marca-tomateClaro/40 rounded-xl text-xs text-marca-tomate dark:text-red-200 font-medium"
            >
              {errorValidacion}
            </div>
          )}

          <div className="space-y-1.5">
            <label
              htmlFor="input-meta-mensual"
              className="block text-xs font-semibold text-stone-800 dark:text-[#E7E0D6]"
            >
              Monto objetivo del mes ($)
            </label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-500 dark:text-[#B8AFA6] font-bold text-sm">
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
              <span className="text-[11px] font-semibold text-stone-600 dark:text-[#B8AFA6] block mb-1.5">
                Atajos rápidos:
              </span>
              <div className="flex flex-wrap gap-1.5">
                {[300000, 350000, 400000, 500000].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => seleccionarPreset(preset)}
                    className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-stone-100 dark:bg-[#1E1A17] text-stone-800 dark:text-[#E7E0D6] border border-stone-300 dark:border-[#4A413B] hover:bg-stone-200 dark:hover:bg-[#2F2A26] hover:border-stone-400 dark:hover:border-[#63574F] active:bg-stone-300 dark:active:bg-[#3A332E] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                  >
                    ${preset.toLocaleString('es-AR')}
                  </button>
                ))}
              </div>
            </div>

            <p className="text-[11px] text-stone-600 dark:text-[#B8AFA6] leading-relaxed pt-1">
              El avance del mes se calcula frente a tu ganancia neta.
            </p>
          </div>

          {/* Opción para guardar también como default general */}
          {periodo !== 'TODOS' && (
            <div className="pt-2 border-t border-stone-200 dark:border-[#3A332E]">
              <label className="flex items-start gap-2 cursor-pointer group">
                <input
                  type="checkbox"
                  checked={aplicarComoDefault}
                  onChange={(e) => setAplicarComoDefault(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded border-stone-300 dark:border-[#4A413B] bg-white dark:bg-[#1A1715] text-marca-canela hover:border-stone-400 dark:hover:border-[#63574F] active:border-marca-canela focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro disabled:opacity-50 disabled:cursor-not-allowed"
                />
                <span className="text-xs text-stone-700 dark:text-[#D5CCC3] group-hover:text-stone-900 dark:group-hover:text-[#F5F2E4] leading-tight">
                  Usar también como objetivo base para próximos meses
                </span>
              </label>
            </div>
          )}

          <div className="pt-3 border-t border-stone-200 dark:border-[#3A332E] flex items-center justify-end gap-2.5">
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
              Guardar objetivo
            </Boton>
          </div>
        </form>
      </div>
    </div>
  );
};
