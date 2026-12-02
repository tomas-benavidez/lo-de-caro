import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Gasto,
  NuevoGastoInput,
  EditarGastoInput,
  ResumenGastos,
} from '../../domain/models/gasto.ts';
import { MateriaPrima } from '../../domain/models/materiaPrima.ts';
import { calcularResumenGastos } from '../../domain/services/gastoServicio.ts';
import {
  GastoRepositorio,
  gastoRepositorio as gastoRepoDefault,
} from '../../infrastructure/repositories/gastoRepositorio.ts';

export interface UseGastosResultado {
  gastos: Gasto[];
  resumen: ResumenGastos;
  cargando: boolean;
  error: string | null;
  recargar: () => Promise<void>;
  registrarGasto: (input: NuevoGastoInput, materiaPrima?: MateriaPrima) => Promise<Gasto>;
  editarGasto: (id: string, input: EditarGastoInput, materiaPrima?: MateriaPrima) => Promise<Gasto>;
  eliminarGasto: (id: string, materiaPrima?: MateriaPrima) => Promise<void>;
}

/**
 * Hook de aplicación para orquestar el libro diario de gastos y compras operativas.
 */
export function useGastos(
  gastoRepo: GastoRepositorio = gastoRepoDefault
): UseGastosResultado {
  const [gastos, setGastos] = useState<Gasto[]>([]);
  const [cargando, setCargando] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const recargar = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      const datos = await gastoRepo.listar();
      setGastos(datos);
    } catch (err) {
      const mensaje =
        err instanceof Error ? err.message : 'Error al cargar el libro diario de gastos.';
      setError(mensaje);
    } finally {
      setCargando(false);
    }
  }, [gastoRepo]);

  useEffect(() => {
    recargar();
  }, [recargar]);

  const resumen = useMemo(() => {
    return calcularResumenGastos(gastos);
  }, [gastos]);

  const registrarGasto = useCallback(
    async (input: NuevoGastoInput, materiaPrima?: MateriaPrima): Promise<Gasto> => {
      const nuevoGasto = await gastoRepo.registrarGasto(input, materiaPrima);
      setGastos((prev) =>
        [nuevoGasto, ...prev].sort(
          (a, b) =>
            b.fecha.localeCompare(a.fecha) ||
            (b.fechaCreacion || '').localeCompare(a.fechaCreacion || '')
        )
      );
      return nuevoGasto;
    },
    [gastoRepo]
  );

  const editarGasto = useCallback(
    async (id: string, input: EditarGastoInput, materiaPrima?: MateriaPrima): Promise<Gasto> => {
      const gastoActualizado = await gastoRepo.editarGasto(id, input, materiaPrima);
      setGastos((prev) =>
        prev
          .map((g) => (g.id === id ? gastoActualizado : g))
          .sort(
            (a, b) =>
              b.fecha.localeCompare(a.fecha) ||
              (b.fechaCreacion || '').localeCompare(a.fechaCreacion || '')
          )
      );
      return gastoActualizado;
    },
    [gastoRepo]
  );

  const eliminarGasto = useCallback(
    async (id: string, materiaPrima?: MateriaPrima): Promise<void> => {
      await gastoRepo.eliminarGasto(id, materiaPrima);
      setGastos((prev) => prev.filter((g) => g.id !== id));
    },
    [gastoRepo]
  );

  return {
    gastos,
    resumen,
    cargando,
    error,
    recargar,
    registrarGasto,
    editarGasto,
    eliminarGasto,
  };
}
