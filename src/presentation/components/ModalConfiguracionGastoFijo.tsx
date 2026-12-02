import React, { useState, useEffect, useRef } from 'react';
import { Boton } from './Boton.tsx';

export interface ModalConfiguracionGastoFijoProps {
  abierto: boolean;
  valorActual: number;
  onCerrar: () => void;
  onGuardar: (nuevoMonto: number) => void;
}

export const ModalConfiguracionGastoFijo: React.FC<ModalConfiguracionGastoFijoProps> = ({
  abierto,
  valorActual,
  onCerrar,
  onGuardar,
}) => {
  const [montoTexto, setMontoTexto] = useState('');
  const [errorValidacion, setErrorValidacion] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const abiertoPrevioRef = useRef(false);
  const onCerrarRef = useRef(onCerrar);

  useEffect(() => {
    onCerrarRef.current = onCerrar;
  }, [onCerrar]);

  useEffect(() => {
    if (abierto && !abiertoPrevioRef.current) {
      abiertoPrevioRef.current = true;
      setMontoTexto(valorActual > 0 ? valorActual.toString() : '');
      setErrorValidacion(null);
      const timer = setTimeout(() => inputRef.current?.focus(), 50);
      return () => clearTimeout(timer);
    }
    if (!abierto) {
      abiertoPrevioRef.current = false;
    }
  }, [abierto, valorActual]);

  useEffect(() => {
    if (!abierto) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopImmediatePropagation();
        onCerrarRef.current();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [abierto]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseFloat(montoTexto);
    if (montoTexto.trim() !== '' && (isNaN(parsed) || parsed < 0)) {
      setErrorValidacion('Ingresá un monto válido mayor o igual a $0.');
      return;
    }
    const montoFinal = isNaN(parsed) || parsed < 0 ? 0 : Math.round(parsed * 100) / 100;
    onGuardar(montoFinal);
    onCerrar();
  };

  if (!abierto) return null;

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
      aria-labelledby="titulo-modal-gasto-fijo"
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
          <h2 id="titulo-modal-gasto-fijo" className="font-titular font-bold text-stone-900 dark:text-[#F5F2E4] text-lg sm:text-xl leading-tight">
            Costo fijo por unidad
          </h2>

          <button
            type="button"
            onClick={onCerrar}
            aria-label="Cerrar modal de configuración"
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
            <label htmlFor="input-gasto-fijo-porcion" className="block text-xs font-semibold text-stone-800 dark:text-[#E7E0D6]">
              Monto fijo por unidad ($)
            </label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-500 dark:text-[#B8AFA6] font-bold text-sm">
                $
              </span>
              <input
                id="input-gasto-fijo-porcion"
                ref={inputRef}
                type="number"
                step="any"
                min="0"
                value={montoTexto}
                onChange={(e) => setMontoTexto(e.target.value)}
                placeholder="Ej. 500"
                className={`${estiloInput} pl-7 font-bold text-base`}
              />
            </div>
            <p className="text-[11px] text-stone-600 dark:text-[#B8AFA6] leading-relaxed">
              Se suma al costo de cada unidad en todas las recetas para calcular la ganancia real (gas, luz, envase básico o desgaste).
            </p>
          </div>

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
              Guardar configuración
            </Boton>
          </div>
        </form>
      </div>
    </div>
  );
};
