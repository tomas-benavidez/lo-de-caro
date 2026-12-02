import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  ClienteRepositorio,
  mapearFilaACliente,
  ClienteFila,
} from '../../src/infrastructure/repositories/clienteRepositorio.ts';

describe('ClienteRepositorio & Mapeadores', () => {
  describe('mapearFilaACliente', () => {
    it('mapea una fila snake_case de Postgres a la entidad Cliente camelCase', () => {
      const fila: ClienteFila = {
        id: 'c-1',
        nombre_apellido: 'Verónica Molina',
        telefono: '1122334455',
        saldo_pendiente: 4500,
        created_at: '2026-10-10T10:00:00Z',
      };

      const cliente = mapearFilaACliente(fila);
      expect(cliente.id).toBe('c-1');
      expect(cliente.nombreApellido).toBe('Verónica Molina');
      expect(cliente.telefono).toBe('1122334455');
      expect(cliente.saldoPendiente).toBe(4500);
      expect(cliente.fechaCreacion).toBe('2026-10-10T10:00:00Z');
    });

    it('asigna 0 como saldo pendiente si viene nulo', () => {
      const fila: ClienteFila = {
        id: 'c-2',
        nombre_apellido: 'Nehuén',
        telefono: null,
        saldo_pendiente: null,
        created_at: '2026-10-10T11:00:00Z',
      };

      const cliente = mapearFilaACliente(fila);
      expect(cliente.saldoPendiente).toBe(0);
      expect(cliente.telefono).toBeNull();
    });
  });

  describe('Métodos del Repositorio con Mock de Supabase', () => {
    let mockSupabase: {
      from: ReturnType<typeof vi.fn>;
      rpc: ReturnType<typeof vi.fn>;
    };
    let repo: ClienteRepositorio;

    beforeEach(() => {
      mockSupabase = {
        from: vi.fn(),
        rpc: vi.fn(),
      };
      repo = new ClienteRepositorio(mockSupabase as unknown as never);
    });

    it('debe listar clientes ordenados alfabéticamente', async () => {
      const mockOrder = vi.fn().mockResolvedValue({
        data: [
          { id: '1', nombre_apellido: 'Ana', telefono: '123', saldo_pendiente: 0, created_at: '2026-10-10' },
          { id: '2', nombre_apellido: 'Beto', telefono: '456', saldo_pendiente: 500, created_at: '2026-10-10' },
        ],
        error: null,
      });

      const mockSelect = vi.fn().mockReturnValue({ order: mockOrder });
      mockSupabase.from.mockReturnValue({ select: mockSelect });

      const clientes = await repo.listar();
      expect(clientes).toHaveLength(2);
      expect(clientes[0].nombreApellido).toBe('Ana');
      expect(mockOrder).toHaveBeenCalledWith('nombre_apellido', { ascending: true });
    });

    it('debe crear un nuevo cliente con saldo 0', async () => {
      const mockSingle = vi.fn().mockResolvedValue({
        data: { id: 'new-id', nombre_apellido: 'Carlos', telefono: '789', saldo_pendiente: 0 },
        error: null,
      });
      const mockSelect = vi.fn().mockReturnValue({ single: mockSingle });
      const mockInsert = vi.fn().mockReturnValue({ select: mockSelect });
      mockSupabase.from.mockReturnValue({ insert: mockInsert });

      const creado = await repo.crear({ nombreApellido: 'Carlos', telefono: '789' });
      expect(creado.id).toBe('new-id');
      expect(creado.nombreApellido).toBe('Carlos');
      expect(mockInsert).toHaveBeenCalledWith({
        nombre_apellido: 'Carlos',
        telefono: '789',
        saldo_pendiente: 0,
      });
    });

    it('debe delegar registrarPagoDeuda a la RPC cobrar_deuda_cliente y retornar el cliente actualizado', async () => {
      mockSupabase.rpc.mockResolvedValueOnce({
        data: { pago_id: 'p-1', saldo_pendiente: 2000, ventas_saldadas_ids: [] },
        error: null,
      });

      const mockSingleFetch = vi.fn().mockResolvedValue({
        data: { id: 'c-1', nombre_apellido: 'Ana', telefono: null, saldo_pendiente: 2000 },
        error: null,
      });
      mockSupabase.from.mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({ single: mockSingleFetch }),
        }),
      });

      const actualizado = await repo.registrarPagoDeuda({
        clienteId: 'c-1',
        monto: 3000,
        metodoPago: 'Transferencia',
        fecha: '2026-10-15',
        observaciones: 'Transferencia MP',
      });

      expect(mockSupabase.rpc).toHaveBeenCalledWith('cobrar_deuda_cliente', {
        p_cliente_id: 'c-1',
        p_monto: 3000,
        p_metodo_pago: 'Transferencia',
        p_fecha: '2026-10-15',
        p_observaciones: 'Transferencia MP',
      });
      expect(actualizado.saldoPendiente).toBe(2000);
    });

    it('debe rechazar montos menores o iguales a cero en registrarPagoDeuda', async () => {
      await expect(
        repo.registrarPagoDeuda({
          clienteId: 'c-1',
          monto: 0,
          metodoPago: 'Efectivo',
        })
      ).rejects.toThrow('El monto a abonar debe ser mayor a cero.');

      await expect(
        repo.registrarPagoDeuda({
          clienteId: 'c-1',
          monto: -500,
          metodoPago: 'Efectivo',
        })
      ).rejects.toThrow('El monto a abonar debe ser mayor a cero.');
    });

    it('debe actualizar los datos de un cliente existente', async () => {
      const mockSingle = vi.fn().mockResolvedValue({
        data: {
          id: 'c-1',
          nombre_apellido: 'Verónica M.',
          telefono: '1199887766',
          saldo_pendiente: 1500,
        },
        error: null,
      });
      const mockSelect = vi.fn().mockReturnValue({ single: mockSingle });
      const mockEq = vi.fn().mockReturnValue({ select: mockSelect });
      const mockUpdate = vi.fn().mockReturnValue({ eq: mockEq });
      mockSupabase.from.mockReturnValue({ update: mockUpdate });

      const actualizado = await repo.actualizar('c-1', {
        nombreApellido: 'Verónica M.',
        telefono: '1199887766',
      });

      expect(actualizado.id).toBe('c-1');
      expect(actualizado.nombreApellido).toBe('Verónica M.');
      expect(mockUpdate).toHaveBeenCalledWith({
        nombre_apellido: 'Verónica M.',
        telefono: '1199887766',
      });
      expect(mockEq).toHaveBeenCalledWith('id', 'c-1');
    });

    it('debe rechazar actualizar con nombre vacío', async () => {
      await expect(
        repo.actualizar('c-1', { nombreApellido: '   ', telefono: '123' })
      ).rejects.toThrow('El nombre y apellido del cliente es obligatorio.');
    });

    it('debe eliminar un cliente por su id cuando tiene saldo pendiente 0', async () => {
      const mockSingleFetch = vi.fn().mockResolvedValue({
        data: { id: 'c-1', saldo_pendiente: 0 },
        error: null,
      });
      const mockEqSelect = vi.fn().mockReturnValue({ single: mockSingleFetch });
      const mockSelect = vi.fn().mockReturnValue({ eq: mockEqSelect });

      const mockEqDelete = vi.fn().mockResolvedValue({ error: null });
      const mockDelete = vi.fn().mockReturnValue({ eq: mockEqDelete });

      mockSupabase.from.mockReturnValue({
        select: mockSelect,
        delete: mockDelete,
      });

      await repo.eliminar('c-1');

      expect(mockDelete).toHaveBeenCalled();
      expect(mockEqDelete).toHaveBeenCalledWith('id', 'c-1');
    });

    it('debe bloquear la eliminación de un cliente si tiene saldo_pendiente mayor a cero', async () => {
      const mockSingleFetch = vi.fn().mockResolvedValue({
        data: { id: 'c-1', saldo_pendiente: 4500 },
        error: null,
      });
      const mockEqSelect = vi.fn().mockReturnValue({ single: mockSingleFetch });
      const mockSelect = vi.fn().mockReturnValue({ eq: mockEqSelect });
      const mockDelete = vi.fn();

      mockSupabase.from.mockReturnValue({
        select: mockSelect,
        delete: mockDelete,
      });

      await expect(repo.eliminar('c-1')).rejects.toThrow(
        /No se puede eliminar el cliente porque tiene un saldo pendiente de \$4500\.00/
      );
      expect(mockDelete).not.toHaveBeenCalled();
    });

    it('debe propagar error si falla la eliminación de un cliente', async () => {
      const mockSingleFetch = vi.fn().mockResolvedValue({
        data: { id: 'c-1', saldo_pendiente: 0 },
        error: null,
      });
      const mockEqSelect = vi.fn().mockReturnValue({ single: mockSingleFetch });
      const mockSelect = vi.fn().mockReturnValue({ eq: mockEqSelect });

      const mockEqDelete = vi.fn().mockResolvedValue({
        error: { message: 'Fallo de foreign key' },
      });
      const mockDelete = vi.fn().mockReturnValue({ eq: mockEqDelete });

      mockSupabase.from.mockReturnValue({
        select: mockSelect,
        delete: mockDelete,
      });

      await expect(repo.eliminar('c-1')).rejects.toThrow(
        'Error al eliminar cliente: Fallo de foreign key'
      );
    });
  });
});
