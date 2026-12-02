import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  GastoRepositorio,
  mapearFilaAGasto,
  GastoFila,
} from '../../src/infrastructure/repositories/gastoRepositorio.ts';
import { NuevoGastoInput, EditarGastoInput } from '../../src/domain/models/gasto.ts';

describe('GastoRepositorio & Mapeadores', () => {
  describe('mapearFilaAGasto', () => {
    it('mapea correctamente una fila nativa de Postgres a la entidad de dominio', () => {
      const fila: GastoFila = {
        id: 'g-100',
        fecha: '2026-10-10',
        concepto: 'Garrafa 10kg',
        categoria: 'Servicios',
        monto: 15000,
        metodo_pago: 'Efectivo',
        materia_prima_id: null,
        created_at: '2026-10-10T12:00:00Z',
      };

      const gasto = mapearFilaAGasto(fila);

      expect(gasto.id).toBe('g-100');
      expect(gasto.fecha).toBe('2026-10-10');
      expect(gasto.concepto).toBe('Garrafa 10kg');
      expect(gasto.categoria).toBe('Servicios');
      expect(gasto.monto).toBe(15000);
      expect(gasto.metodoPago).toBe('Efectivo');
      expect(gasto.compraMateriaPrima).toBeUndefined();
    });

    it('mapea una compra de materia prima desde columnas nativas y join materias_primas', () => {
      const fila: GastoFila = {
        id: 'g-101',
        fecha: '2026-10-11',
        concepto: 'Compra Harina 0000',
        categoria: 'Materia Prima',
        monto: 25000,
        metodo_pago: 'Transferencia',
        materia_prima_id: 'mp-1',
        cantidad_comprada: 25,
        actualizar_costo_unitario: true,
        costo_unitario_nuevo: 1000,
        materias_primas: {
          nombre: 'Harina 0000',
          unidad_medida: 'kg',
        },
        created_at: '2026-10-11T12:00:00Z',
      };

      const gasto = mapearFilaAGasto(fila);

      expect(gasto.concepto).toBe('Compra Harina 0000');
      expect(gasto.metodoPago).toBe('Transferencia');
      expect(gasto.compraMateriaPrima).toEqual({
        materiaPrimaId: 'mp-1',
        nombreMateriaPrima: 'Harina 0000',
        cantidadComprada: 25,
        unidadMedida: 'kg',
        actualizarCostoUnitario: true,
        nuevoCostoUnitario: 1000,
      });
    });
  });

  describe('Métodos del Repositorio con Mock de Supabase (RPCs)', () => {
    let mockSupabase: {
      from: ReturnType<typeof vi.fn>;
      rpc: ReturnType<typeof vi.fn>;
    };
    let repo: GastoRepositorio;

    beforeEach(() => {
      mockSupabase = {
        from: vi.fn(),
        rpc: vi.fn(),
      };
      repo = new GastoRepositorio(mockSupabase as unknown as never);
    });

    it('debe listar gastos con join de materias_primas ordenados descendentemente', async () => {
      const filasMock: GastoFila[] = [
        {
          id: 'g-1',
          fecha: '2026-10-11',
          concepto: 'Cajas',
          categoria: 'Packaging',
          monto: 30000,
          metodo_pago: 'Transferencia',
          created_at: '2026-10-11T10:00:00Z',
        },
      ];

      const order2 = vi.fn().mockResolvedValue({ data: filasMock, error: null });
      const order1 = vi.fn().mockReturnValue({ order: order2 });
      const select = vi.fn().mockReturnValue({ order: order1 });
      mockSupabase.from.mockReturnValue({ select });

      const gastos = await repo.listar();

      expect(mockSupabase.from).toHaveBeenCalledWith('gastos');
      expect(select).toHaveBeenCalledWith('*, materias_primas(nombre, unidad_medida)');
      expect(order1).toHaveBeenCalledWith('fecha', { ascending: false });
      expect(order2).toHaveBeenCalledWith('created_at', { ascending: false });
      expect(gastos).toHaveLength(1);
      expect(gastos[0].metodoPago).toBe('Transferencia');
    });

    it('debe registrar un gasto operativo estándar vía RPC registrar_gasto', async () => {
      const input: NuevoGastoInput = {
        concepto: 'Factura Luz',
        categoria: 'Servicios',
        monto: 18500,
        metodoPago: 'Transferencia',
        fecha: '2026-10-11',
      };

      mockSupabase.rpc.mockResolvedValueOnce({ data: 'g-200', error: null });
      mockSupabase.from.mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({
              data: {
                id: 'g-200',
                fecha: '2026-10-11',
                concepto: 'Factura Luz',
                categoria: 'Servicios',
                monto: 18500,
                metodo_pago: 'Transferencia',
              },
              error: null,
            }),
          }),
        }),
      });

      const resultado = await repo.registrarGasto(input);

      expect(mockSupabase.rpc).toHaveBeenCalledWith('registrar_gasto', {
        p_fecha: '2026-10-11',
        p_concepto: 'Factura Luz',
        p_categoria: 'Servicios',
        p_monto: 18500,
        p_metodo_pago: 'Transferencia',
        p_materia_prima_id: null,
        p_cantidad_comprada: null,
        p_actualizar_costo: false,
      });
      expect(resultado.id).toBe('g-200');
      expect(resultado.metodoPago).toBe('Transferencia');
    });

    it('debe registrar una compra de Materia Prima vía RPC registrar_gasto', async () => {
      const input: NuevoGastoInput = {
        concepto: 'Compra 25kg Harina',
        categoria: 'Materia Prima',
        monto: 25000,
        metodoPago: 'Efectivo',
        fecha: '2026-10-11',
        compraMateriaPrima: {
          materiaPrimaId: 'mp-1',
          cantidadComprada: 25,
          actualizarCostoUnitario: true,
        },
      };

      mockSupabase.rpc.mockResolvedValueOnce({ data: 'g-300', error: null });
      mockSupabase.from.mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({
              data: {
                id: 'g-300',
                fecha: '2026-10-11',
                concepto: 'Compra 25kg Harina',
                categoria: 'Materia Prima',
                monto: 25000,
                metodo_pago: 'Efectivo',
                materia_prima_id: 'mp-1',
                cantidad_comprada: 25,
                actualizar_costo_unitario: true,
                costo_unitario_nuevo: 1000,
                materias_primas: { nombre: 'Harina 0000', unidad_medida: 'kg' },
              },
              error: null,
            }),
          }),
        }),
      });

      const resultado = await repo.registrarGasto(input);

      expect(mockSupabase.rpc).toHaveBeenCalledWith('registrar_gasto', {
        p_fecha: '2026-10-11',
        p_concepto: 'Compra 25kg Harina',
        p_categoria: 'Materia Prima',
        p_monto: 25000,
        p_metodo_pago: 'Efectivo',
        p_materia_prima_id: 'mp-1',
        p_cantidad_comprada: 25,
        p_actualizar_costo: true,
      });
      expect(resultado.compraMateriaPrima?.nuevoCostoUnitario).toBe(1000);
      expect(resultado.compraMateriaPrima?.nombreMateriaPrima).toBe('Harina 0000');
    });

    it('debe editar un gasto vía RPC editar_gasto y propagar errores', async () => {
      const input: EditarGastoInput = {
        fecha: '2026-10-12',
        concepto: 'Compra 30kg Harina',
        categoria: 'Materia Prima',
        monto: 30000,
        metodoPago: 'Transferencia',
        compraMateriaPrima: {
          materiaPrimaId: 'mp-1',
          cantidadComprada: 30,
          actualizarCostoUnitario: true,
        },
      };

      mockSupabase.rpc.mockResolvedValueOnce({ data: 'g-300', error: null });
      mockSupabase.from.mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({
              data: {
                id: 'g-300',
                fecha: '2026-10-12',
                concepto: 'Compra 30kg Harina',
                categoria: 'Materia Prima',
                monto: 30000,
                metodo_pago: 'Transferencia',
                materia_prima_id: 'mp-1',
                cantidad_comprada: 30,
                actualizar_costo_unitario: true,
                costo_unitario_nuevo: 1000,
                materias_primas: { nombre: 'Harina 0000', unidad_medida: 'kg' },
              },
              error: null,
            }),
          }),
        }),
      });

      const editado = await repo.editarGasto('g-300', input);

      expect(mockSupabase.rpc).toHaveBeenCalledWith('editar_gasto', {
        p_gasto_id: 'g-300',
        p_fecha: '2026-10-12',
        p_concepto: 'Compra 30kg Harina',
        p_categoria: 'Materia Prima',
        p_monto: 30000,
        p_metodo_pago: 'Transferencia',
        p_materia_prima_id: 'mp-1',
        p_cantidad_comprada: 30,
        p_actualizar_costo: true,
      });
      expect(editado.monto).toBe(30000);
    });

    it('debe eliminar un gasto vía RPC eliminar_gasto y propagar errores', async () => {
      mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: null });
      await repo.eliminarGasto('g-delete');
      expect(mockSupabase.rpc).toHaveBeenCalledWith('eliminar_gasto', {
        p_gasto_id: 'g-delete',
      });

      mockSupabase.rpc.mockResolvedValueOnce({
        data: null,
        error: { message: 'El gasto no existe o ya fue eliminado.' },
      });
      await expect(repo.eliminarGasto('g-inexistente')).rejects.toThrow(
        'Error al eliminar gasto: El gasto no existe o ya fue eliminado.'
      );
    });
  });
});
