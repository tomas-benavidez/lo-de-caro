import React, { useEffect, useRef, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';
import { Boton } from './Boton.tsx';

const INTERVALO_MINIMO_ACTUALIZACION_MS = 30_000;

export interface BannerActualizacionPwaProps {
  oculto?: boolean;
}

/**
 * Aviso discreto cuando existe una nueva versión del Service Worker lista para activar,
 * evitando recargas automáticas mientras se editan formularios.
 * Consulta actualizaciones al volver a primer plano, recuperar foco o reconectar.
 */
export const BannerActualizacionPwa: React.FC<BannerActualizacionPwaProps> = ({
  oculto = false,
}) => {
  const [actualizacionDisponible, setActualizacionDisponible] = useState(false);
  const [actualizando, setActualizando] = useState(false);
  const actualizarSwRef = useRef<((reloadPage?: boolean) => Promise<void>) | null>(null);

  useEffect(() => {
    let desmontado = false;
    let registroSw: ServiceWorkerRegistration | null = null;
    let ultimaVerificacion = 0;

    const verificarActualizacion = () => {
      if (desmontado || !registroSw) {
        return;
      }
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        return;
      }
      const ahora = Date.now();
      if (ahora - ultimaVerificacion < INTERVALO_MINIMO_ACTUALIZACION_MS) {
        return;
      }
      ultimaVerificacion = ahora;
      void registroSw.update().catch(() => {
        // Ignorar fallos transitorios de red al buscar actualizaciones
      });
    };

    const manejarCambioVisibilidad = () => {
      if (document.visibilityState === 'visible') {
        verificarActualizacion();
      }
    };

    const actualizarSW = registerSW({
      onNeedRefresh() {
        if (!desmontado) {
          setActualizacionDisponible(true);
        }
      },
      onRegisteredSW(_swScriptUrl, registro) {
        if (!desmontado && registro) {
          registroSw = registro;
        }
      },
    });
    actualizarSwRef.current = actualizarSW;

    document.addEventListener('visibilitychange', manejarCambioVisibilidad);
    window.addEventListener('focus', verificarActualizacion);
    window.addEventListener('online', verificarActualizacion);

    return () => {
      desmontado = true;
      document.removeEventListener('visibilitychange', manejarCambioVisibilidad);
      window.removeEventListener('focus', verificarActualizacion);
      window.removeEventListener('online', verificarActualizacion);
    };
  }, []);

  if (!actualizacionDisponible || oculto) {
    return null;
  }

  const handleActualizar = async () => {
    setActualizando(true);
    try {
      await actualizarSwRef.current?.(true);
    } finally {
      setActualizando(false);
    }
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-5 sm:max-w-sm z-40 bg-stone-900 dark:bg-[#24201D] text-marca-beige dark:text-[#F5F2E4] border border-marca-canela/50 dark:border-[#4A413B] rounded-2xl shadow-2xl px-4 py-3 flex items-center justify-between gap-3 animate-fade-in"
    >
      <div className="min-w-0">
        <p className="text-xs font-bold text-white dark:text-[#F5F2E4]">
          Nueva versión disponible
        </p>
        <p className="text-[11px] text-stone-300 dark:text-stone-300">
          Actualizá cuando termines tu carga actual.
        </p>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={() => setActualizacionDisponible(false)}
          disabled={actualizando}
          className="px-2.5 py-1.5 text-xs font-semibold rounded-lg text-stone-200 bg-transparent hover:text-white hover:bg-stone-800 dark:hover:bg-[#322C28] active:bg-stone-700 dark:active:bg-[#3E3732] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-beige dark:focus-visible:ring-marca-canelaClaro disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          Más tarde
        </button>
        <Boton
          type="button"
          variante="tomate"
          tamano="chico"
          onClick={handleActualizar}
          disabled={actualizando}
        >
          {actualizando ? 'Actualizando...' : 'Actualizar'}
        </Boton>
      </div>
    </div>
  );
};
