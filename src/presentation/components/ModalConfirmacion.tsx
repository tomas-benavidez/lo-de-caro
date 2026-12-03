import React, { useEffect, useRef } from 'react';
import { Boton } from './Boton.tsx';

export interface ModalConfirmacionProps {
  abierto: boolean;
  titulo: string;
  mensaje: string;
  textoConfirmar?: string;
  textoCancelar?: string;
  confirmando?: boolean;
  error?: string | null;
  onConfirmar: () => void | Promise<void>;
  onCancelar: () => void;
}

/**
 * Modal accesible de confirmación destructiva.
 * Implementa role="dialog", foco inicial en Cancelar para prevenir eliminaciones accidentales,
 * cierre con Escape y botón de confirmación con variante 'peligro'.
 */
export const ModalConfirmacion: React.FC<ModalConfirmacionProps> = ({
  abierto,
  titulo,
  mensaje,
  textoConfirmar = 'Eliminar definitivamente',
  textoCancelar = 'Cancelar',
  confirmando = false,
  error = null,
  onConfirmar,
  onCancelar,
}) => {
  const botonCancelarRef = useRef<HTMLButtonElement>(null);
  const abiertoPrevioRef = useRef(false);
  const onCancelarRef = useRef(onCancelar);

  useEffect(() => {
    onCancelarRef.current = onCancelar;
  }, [onCancelar]);

  // Foco inicial en Cancelar solo al abrir el modal (false -> true)
  useEffect(() => {
    if (abierto && !abiertoPrevioRef.current) {
      const timer = setTimeout(() => botonCancelarRef.current?.focus(), 50);
      abiertoPrevioRef.current = true;
      return () => clearTimeout(timer);
    }
    if (!abierto) {
      abiertoPrevioRef.current = false;
    }
  }, [abierto]);

  // Manejo separado de tecla Escape
  useEffect(() => {
    if (!abierto) return;
    const manejarKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !confirmando) {
        onCancelarRef.current();
      }
    };
    window.addEventListener('keydown', manejarKeyDown);
    return () => window.removeEventListener('keydown', manejarKeyDown);
  }, [abierto, confirmando]);

  if (!abierto) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-stone-900/60 dark:bg-black/75 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-confirmacion-titulo"
      aria-describedby="modal-confirmacion-mensaje"
      onClick={(e) => {
        if (e.target === e.currentTarget && !confirmando) {
          onCancelarRef.current();
        }
      }}
    >
      <div
        className="relative w-full sm:max-w-md bg-white dark:bg-[#24201D] rounded-2xl shadow-2xl border border-stone-300 dark:border-[#3A332E] overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Franja superior con acento en gradiente de marca */}
        <div className="h-1 w-full bg-gradient-to-r from-marca-tomate via-marca-canela to-marca-otono shrink-0" />

        {/* Cabecera */}
        <div className="px-5 py-3.5 border-b border-stone-200 dark:border-[#3A332E] flex items-center justify-between gap-3 bg-stone-50 dark:bg-[#1E1A17] shrink-0">
          <h2 id="modal-confirmacion-titulo" className="font-titular font-bold text-stone-900 dark:text-[#F5F2E4] text-lg sm:text-xl leading-tight">
            {titulo}
          </h2>

          <button
            type="button"
            onClick={onCancelar}
            disabled={confirmando}
            aria-label="Cerrar modal de confirmación"
            className="min-h-[40px] min-w-[40px] shrink-0 flex items-center justify-center rounded-xl text-stone-600 dark:text-[#B8AFA6] hover:text-stone-900 dark:hover:text-[#F5F2E4] hover:bg-stone-200/70 dark:hover:bg-[#2F2A26] active:bg-stone-300/70 dark:active:bg-[#3A332E] active:scale-95 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro disabled:opacity-50 disabled:pointer-events-none"
          >
            <span className="text-xl leading-none font-bold" aria-hidden="true">&times;</span>
          </button>
        </div>

        {/* Contenido */}
        <div className="p-5 space-y-4">
          {error && (
            <div
              role="alert"
              className="p-3 bg-red-50 dark:bg-red-950/40 border border-marca-tomate/40 dark:border-marca-tomateClaro/40 rounded-xl text-xs text-marca-tomate dark:text-red-200 font-medium"
            >
              {error}
            </div>
          )}

          <p id="modal-confirmacion-mensaje" className="text-sm text-stone-800 dark:text-[#E7E0D6] leading-relaxed">
            {mensaje}
          </p>

          <p className="text-xs text-stone-600 dark:text-[#B8AFA6]">
            Esta acción no se puede deshacer.
          </p>

          {/* Acciones */}
          <div className="pt-3 border-t border-stone-200 dark:border-[#3A332E] flex items-center justify-end gap-2.5">
            <Boton
              ref={botonCancelarRef}
              type="button"
              variante="cancelar"
              tamano="mediano"
              disabled={confirmando}
              onClick={onCancelar}
            >
              {textoCancelar}
            </Boton>

            <Boton
              type="button"
              variante="peligro"
              tamano="mediano"
              disabled={confirmando}
              onClick={onConfirmar}
            >
              {confirmando ? 'Eliminando...' : textoConfirmar}
            </Boton>
          </div>
        </div>
      </div>
    </div>
  );
};
