import { useState, useEffect, useCallback } from 'react';
import {
  LoteProduccion,
  EditarLoteProduccionInput,
} from '../../domain/models/loteProduccion.ts';
import { RecetaIngredienteItem } from '../../domain/models/producto.ts';
import {
  LoteProduccionRepositorio,
  loteProduccionRepositorio as repositorioPorDefecto,
  NuevoLoteProduccionInput,
} from '../../infrastructure/repositories/loteProduccionRepositorio.ts';

export interface UseProduccionResultado {
  lotes: LoteProduccion[];
  cargando: boolean;
  error: string | null;
  recargar: () => Promise<void>;
  registrarProduccion: (
    input: NuevoLoteProduccionInput,
    ingredientes: RecetaIngredienteItem[]
  ) => Promise<LoteProduccion>;
  editarLote: (id: string, input: EditarLoteProduccionInput) => Promise<LoteProduccion>;
  eliminarLote: (id: string) => Promise<void>;
}

/**
 * Hook de aplicación para gestionar los lotes de producción elaborados y sincronización de stock.
 */
export function useProduccion(
  repositorio: LoteProduccionRepositorio = repositorioPorDefecto
): UseProduccionResultado {
  const [lotes, setLotes] = useState<LoteProduccion[]>([]);
  const [cargando, setCargando] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const recargar = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      const datos = await repositorio.listarLotes();
      setLotes(datos);
    } catch (err) {
      const mensaje =
        err instanceof Error ? err.message : 'Error desconocido al cargar lotes de producción.';
      setError(mensaje);
    } finally {
      setCargando(false);
    }
  }, [repositorio]);

  const registrarProduccion = useCallback(
    async (
      input: NuevoLoteProduccionInput,
      ingredientes: RecetaIngredienteItem[]
    ): Promise<LoteProduccion> => {
      const nuevoLote = await repositorio.registrarProduccion(input, ingredientes);
      setLotes((previos) =>
        [nuevoLote, ...previos].sort(
          (a, b) =>
            b.fecha.localeCompare(a.fecha) ||
            (b.fechaCreacion || '').localeCompare(a.fechaCreacion || '')
        )
      );
      return nuevoLote;
    },
    [repositorio]
  );

  const editarLote = useCallback(
    async (id: string, input: EditarLoteProduccionInput): Promise<LoteProduccion> => {
      const loteActualizado = await repositorio.editarLote(id, input);
      setLotes((previos) =>
        previos
          .map((item) => (item.id === id ? loteActualizado : item))
          .sort(
            (a, b) =>
              b.fecha.localeCompare(a.fecha) ||
              (b.fechaCreacion || '').localeCompare(a.fechaCreacion || '')
          )
      );
      return loteActualizado;
    },
    [repositorio]
  );

  const eliminarLote = useCallback(
    async (id: string): Promise<void> => {
      await repositorio.eliminarLote(id);
      setLotes((previos) => previos.filter((item) => item.id !== id));
    },
    [repositorio]
  );

  useEffect(() => {
    recargar();
  }, [recargar]);

  return {
    lotes,
    cargando,
    error,
    recargar,
    registrarProduccion,
    editarLote,
    eliminarLote,
  };
}
