import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

export type Tema = 'claro' | 'oscuro';

export const CLAVE_TEMA_STORAGE = 'lo_de_caro_tema';
const COLOR_TEMA_CLARO = '#A6613A';
const COLOR_TEMA_OSCURO = '#181513';

export interface ValorContextoTema {
  tema: Tema;
  esOscuro: boolean;
  alternarTema: () => void;
  establecerTema: (tema: Tema) => void;
}

export interface ProveedorTemaProps {
  children: React.ReactNode;
}

const ContextoTema = createContext<ValorContextoTema | null>(null);

function obtenerTemaInicial(): Tema {
  if (typeof window === 'undefined') {
    return 'claro';
  }

  try {
    const guardado = window.localStorage.getItem(CLAVE_TEMA_STORAGE);
    if (guardado === 'oscuro' || guardado === 'claro') {
      return guardado;
    }
  } catch {
    // Ignorar errores de acceso a localStorage
  }

  if (typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'oscuro' : 'claro';
  }

  return 'claro';
}

function aplicarTemaAlDom(tema: Tema): void {
  if (typeof document === 'undefined') {
    return;
  }

  const esOscuro = tema === 'oscuro';
  document.documentElement.classList.toggle('dark', esOscuro);

  const metaTema = document.querySelector('meta[name="theme-color"]');
  if (metaTema) {
    metaTema.setAttribute('content', esOscuro ? COLOR_TEMA_OSCURO : COLOR_TEMA_CLARO);
  }
}

function guardarTemaEnStorage(tema: Tema): void {
  if (typeof window === 'undefined') {
    return;
  }

  try {
    window.localStorage.setItem(CLAVE_TEMA_STORAGE, tema);
  } catch {
    // Ignorar errores de acceso a localStorage
  }
}

/**
 * Proveedor global de tema claro/oscuro sincronizado con localStorage y meta theme-color.
 */
export const ProveedorTema: React.FC<ProveedorTemaProps> = ({ children }) => {
  const [tema, setTema] = useState<Tema>(obtenerTemaInicial);

  useEffect(() => {
    aplicarTemaAlDom(tema);
  }, [tema]);

  const establecerTema = useCallback((nuevoTema: Tema) => {
    setTema(nuevoTema);
    guardarTemaEnStorage(nuevoTema);
    aplicarTemaAlDom(nuevoTema);
  }, []);

  const alternarTema = useCallback(() => {
    setTema((actual) => {
      const siguiente: Tema = actual === 'oscuro' ? 'claro' : 'oscuro';
      guardarTemaEnStorage(siguiente);
      aplicarTemaAlDom(siguiente);
      return siguiente;
    });
  }, []);

  const valor = useMemo<ValorContextoTema>(
    () => ({
      tema,
      esOscuro: tema === 'oscuro',
      alternarTema,
      establecerTema,
    }),
    [tema, alternarTema, establecerTema]
  );

  return React.createElement(ContextoTema.Provider, { value: valor }, children);
};

/**
 * Hook para leer y cambiar el tema activo.
 * Funciona dentro de ProveedorTema y también de forma aislada en tests unitarios.
 */
export function useTema(): ValorContextoTema {
  const contexto = useContext(ContextoTema);
  const [temaLocal, setTemaLocal] = useState<Tema>(obtenerTemaInicial);

  useEffect(() => {
    if (!contexto) {
      aplicarTemaAlDom(temaLocal);
    }
  }, [contexto, temaLocal]);

  const establecerTemaLocal = useCallback((nuevoTema: Tema) => {
    setTemaLocal(nuevoTema);
    guardarTemaEnStorage(nuevoTema);
    aplicarTemaAlDom(nuevoTema);
  }, []);

  const alternarTemaLocal = useCallback(() => {
    setTemaLocal((actual) => {
      const siguiente: Tema = actual === 'oscuro' ? 'claro' : 'oscuro';
      guardarTemaEnStorage(siguiente);
      aplicarTemaAlDom(siguiente);
      return siguiente;
    });
  }, []);

  if (contexto) {
    return contexto;
  }

  return {
    tema: temaLocal,
    esOscuro: temaLocal === 'oscuro',
    alternarTema: alternarTemaLocal,
    establecerTema: establecerTemaLocal,
  };
}
