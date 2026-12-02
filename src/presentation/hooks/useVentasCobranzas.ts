import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Venta,
  NuevaVentaInput,
  EditarVentaInput,
  ResumenFinancieroVentas,
} from '../../domain/models/venta.ts';
import {
  Cliente,
  NuevoClienteInput,
  PagoCliente,
  RegistroPagoClienteInput,
  EditarPagoClienteInput,
} from '../../domain/models/cliente.ts';
import { Producto } from '../../domain/models/producto.ts';
import { calcularResumenFinanciero } from '../../domain/services/ventaServicio.ts';
import {
  VentaRepositorio,
  ventaRepositorio as ventaRepoDefault,
} from '../../infrastructure/repositories/ventaRepositorio.ts';
import {
  ClienteRepositorio,
  clienteRepositorio as clienteRepoDefault,
} from '../../infrastructure/repositories/clienteRepositorio.ts';

export interface UseVentasCobranzasResultado {
  ventas: Venta[];
  clientes: Cliente[];
  pagosClientes: PagoCliente[];
  resumen: ResumenFinancieroVentas;
  cargando: boolean;
  error: string | null;
  recargar: () => Promise<void>;
  registrarVenta: (input: NuevaVentaInput, productos?: Producto[]) => Promise<Venta>;
  editarVenta: (id: string, input: EditarVentaInput, productos?: Producto[]) => Promise<Venta>;
  anularVenta: (id: string) => Promise<void>;
  crearCliente: (input: NuevoClienteInput) => Promise<Cliente>;
  actualizarCliente: (id: string, input: NuevoClienteInput) => Promise<Cliente>;
  eliminarCliente: (id: string) => Promise<void>;
  cobrarDeudaCliente: (input: RegistroPagoClienteInput) => Promise<Cliente>;
  editarPagoCliente: (id: string, input: EditarPagoClienteInput) => Promise<void>;
  eliminarPagoCliente: (id: string) => Promise<void>;
}

/**
 * Hook de aplicación para orquestar las ventas de mostrador, cobranzas y cuentas corrientes.
 */
export function useVentasCobranzas(
  ventaRepo: VentaRepositorio = ventaRepoDefault,
  clienteRepo: ClienteRepositorio = clienteRepoDefault
): UseVentasCobranzasResultado {
  const [ventas, setVentas] = useState<Venta[]>([]);
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [pagosClientes, setPagosClientes] = useState<PagoCliente[]>([]);
  const [cargando, setCargando] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const sincronizarDatos = useCallback(async () => {
    const [ventasDatos, clientesDatos, pagosDatos] = await Promise.all([
      ventaRepo.listar(),
      clienteRepo.listar(),
      ventaRepo.listarPagosClientes(),
    ]);
    setVentas(ventasDatos);
    setClientes(clientesDatos);
    setPagosClientes(pagosDatos);
    return { ventasDatos, clientesDatos, pagosDatos };
  }, [ventaRepo, clienteRepo]);

  const recargar = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      await sincronizarDatos();
    } catch (err) {
      const mensaje =
        err instanceof Error ? err.message : 'Error al cargar datos de ventas y clientes.';
      setError(mensaje);
    } finally {
      setCargando(false);
    }
  }, [sincronizarDatos]);

  const registrarVenta = useCallback(
    async (input: NuevaVentaInput, productos: Producto[] = []): Promise<Venta> => {
      const nuevaVenta = await ventaRepo.registrarVenta(input, productos);
      const { ventasDatos } = await sincronizarDatos();
      return ventasDatos.find((v) => v.id === nuevaVenta.id) || nuevaVenta;
    },
    [ventaRepo, sincronizarDatos]
  );

  const editarVenta = useCallback(
    async (id: string, input: EditarVentaInput, productos: Producto[] = []): Promise<Venta> => {
      const ventaActualizada = await ventaRepo.editarVenta(id, input, productos);
      const { ventasDatos } = await sincronizarDatos();
      return ventasDatos.find((v) => v.id === id) || ventaActualizada;
    },
    [ventaRepo, sincronizarDatos]
  );

  const anularVenta = useCallback(
    async (id: string): Promise<void> => {
      await ventaRepo.anularVenta(id);
      await sincronizarDatos();
    },
    [ventaRepo, sincronizarDatos]
  );

  const crearCliente = useCallback(
    async (input: NuevoClienteInput): Promise<Cliente> => {
      const nuevoCliente = await clienteRepo.crear(input);
      setClientes((prev) =>
        [...prev, nuevoCliente].sort((a, b) => a.nombreApellido.localeCompare(b.nombreApellido))
      );
      return nuevoCliente;
    },
    [clienteRepo]
  );

  const actualizarCliente = useCallback(
    async (id: string, input: NuevoClienteInput): Promise<Cliente> => {
      const clienteActualizado = await clienteRepo.actualizar(id, input);
      setClientes((prev) =>
        prev
          .map((c) => (c.id === id ? clienteActualizado : c))
          .sort((a, b) => a.nombreApellido.localeCompare(b.nombreApellido))
      );
      setVentas((prev) =>
        prev.map((v) =>
          v.clienteId === id
            ? { ...v, nombreCliente: clienteActualizado.nombreApellido }
            : v
        )
      );
      setPagosClientes((prev) =>
        prev.map((p) =>
          p.clienteId === id
            ? { ...p, nombreCliente: clienteActualizado.nombreApellido }
            : p
        )
      );
      return clienteActualizado;
    },
    [clienteRepo]
  );

  const eliminarCliente = useCallback(
    async (id: string): Promise<void> => {
      await clienteRepo.eliminar(id);
      setClientes((prev) => prev.filter((c) => c.id !== id));
    },
    [clienteRepo]
  );

  const cobrarDeudaCliente = useCallback(
    async (input: RegistroPagoClienteInput): Promise<Cliente> => {
      const resultado = await ventaRepo.cobrarDeudaCliente(input);
      const { clientesDatos } = await sincronizarDatos();
      const clienteActualizado = clientesDatos.find((c) => c.id === input.clienteId);
      if (!clienteActualizado) {
        return {
          id: input.clienteId,
          nombreApellido: 'Cliente',
          saldoPendiente: resultado.saldoPendiente,
        };
      }
      return clienteActualizado;
    },
    [ventaRepo, sincronizarDatos]
  );

  const editarPagoCliente = useCallback(
    async (id: string, input: EditarPagoClienteInput): Promise<void> => {
      await ventaRepo.editarPagoCliente(id, input);
      await sincronizarDatos();
    },
    [ventaRepo, sincronizarDatos]
  );

  const eliminarPagoCliente = useCallback(
    async (id: string): Promise<void> => {
      await ventaRepo.eliminarPagoCliente(id);
      await sincronizarDatos();
    },
    [ventaRepo, sincronizarDatos]
  );

  const resumen = useMemo(() => {
    return calcularResumenFinanciero(ventas, clientes);
  }, [ventas, clientes]);

  useEffect(() => {
    recargar();
  }, [recargar]);

  return {
    ventas,
    clientes,
    pagosClientes,
    resumen,
    cargando,
    error,
    recargar,
    registrarVenta,
    editarVenta,
    anularVenta,
    crearCliente,
    actualizarCliente,
    eliminarCliente,
    cobrarDeudaCliente,
    editarPagoCliente,
    eliminarPagoCliente,
  };
}
