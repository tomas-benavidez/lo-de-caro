import { useState, useCallback } from 'react';

const PREFIJO_BORRADOR = 'lo_de_caro_borrador_';
const TTL_BORRADOR_MS = 24 * 60 * 60 * 1000;

interface BorradorAlmacenado<T> {
  datos: T;
  guardadoEn: number;
}

function obtenerStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
    if (typeof localStorage !== 'undefined') {
      return localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Lee un borrador persistido en localStorage validando su TTL de 24 horas.
 */
export function leerBorradorAlmacenado<T>(clave: string): T | null {
  const storage = obtenerStorage();
  if (!storage) return null;

  const claveCompleta = `${PREFIJO_BORRADOR}${clave}`;
  try {
    const raw = storage.getItem(claveCompleta);
    if (!raw) return null;

    const parsed = JSON.parse(raw) as Partial<BorradorAlmacenado<T>>;
    if (
      !parsed ||
      typeof parsed.guardadoEn !== 'number' ||
      !('datos' in parsed) ||
      Date.now() - parsed.guardadoEn > TTL_BORRADOR_MS
    ) {
      storage.removeItem(claveCompleta);
      return null;
    }
    return parsed.datos as T;
  } catch {
    try {
      storage.removeItem(claveCompleta);
    } catch {
      // Ignorar errores de almacenamiento en modo privado o bloqueado
    }
    return null;
  }
}

/**
 * Guarda un borrador de formulario en localStorage con marca temporal.
 */
export function guardarBorradorAlmacenado<T>(clave: string, datos: T): void {
  const storage = obtenerStorage();
  if (!storage) return;

  try {
    const payload: BorradorAlmacenado<T> = {
      datos,
      guardadoEn: Date.now(),
    };
    storage.setItem(`${PREFIJO_BORRADOR}${clave}`, JSON.stringify(payload));
  } catch {
    // Ignorar errores de cuota o modo privado
  }
}

/**
 * Elimina un borrador específico de localStorage.
 */
export function limpiarBorradorAlmacenado(clave: string): void {
  const storage = obtenerStorage();
  if (!storage) return;

  try {
    storage.removeItem(`${PREFIJO_BORRADOR}${clave}`);
  } catch {
    // Ignorar errores de almacenamiento
  }
}

/**
 * Elimina todos los borradores de formularios de Lo de Caro (usar al cerrar sesión).
 */
export function limpiarTodosLosBorradores(): void {
  const storage = obtenerStorage();
  if (!storage) return;

  try {
    const clavesAEliminar: string[] = [];
    for (let i = 0; i < storage.length; i += 1) {
      const clave = storage.key(i);
      if (clave && clave.startsWith(PREFIJO_BORRADOR)) {
        clavesAEliminar.push(clave);
      }
    }
    clavesAEliminar.forEach((clave) => storage.removeItem(clave));
  } catch {
    // Ignorar errores de almacenamiento
  }
}

export interface UseBorradorFormularioResultado<T> {
  borradorRestaurado: boolean;
  leerBorrador: () => T | null;
  guardarBorrador: (datos: T) => void;
  limpiarBorrador: () => void;
  marcarBorradorRestaurado: (restaurado: boolean) => void;
}

/**
 * Hook liviano para persistir borradores de formularios en localStorage con TTL de 24h.
 * Los borradores se limpian únicamente ante cancelación explícita, guardado exitoso o cierre de sesión.
 */
export function useBorradorFormulario<T>(clave: string): UseBorradorFormularioResultado<T> {
  const [borradorRestaurado, setBorradorRestaurado] = useState(false);

  const leerBorrador = useCallback((): T | null => {
    return leerBorradorAlmacenado<T>(clave);
  }, [clave]);

  const guardarBorrador = useCallback(
    (datos: T): void => {
      guardarBorradorAlmacenado<T>(clave, datos);
    },
    [clave]
  );

  const limpiarBorrador = useCallback((): void => {
    limpiarBorradorAlmacenado(clave);
    setBorradorRestaurado(false);
  }, [clave]);

  const marcarBorradorRestaurado = useCallback((restaurado: boolean): void => {
    setBorradorRestaurado(restaurado);
  }, []);

  return {
    borradorRestaurado,
    leerBorrador,
    guardarBorrador,
    limpiarBorrador,
    marcarBorradorRestaurado,
  };
}
