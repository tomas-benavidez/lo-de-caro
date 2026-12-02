import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  LoteProduccionRepositorio,
  mapearFilaALoteProduccion,
  LoteProduccionFila,
  NuevoLoteProduccionInput,
} from '../../src/infrastructure/repositories/loteProduccionRepositorio.ts';

describe('LoteProduccionRepositorio & Mapeadores', () => {
  describe('mapearFilaALoteProduccion', () => {
    it('mapea correctamente una fila con join de producto y consumos_snapshot', () => {
      const fila: LoteProduccionFila = {
        id: 'lote-123',
        fecha: '2026-10-10',
        producto_id: 'prod-456',
        cantidad_elaborada: 15,
        observaciones: 'Tanda matutina de pastas',
        consumos_snapshot: [
          {
            materia_prima_id: 'mp-harina',
            cantidad_por_unidad: 0.25,
            cantidad_total: 3.75,
          },
        ],
        created_at: '2026-10-10T12:00:00Z',
        productos: {
          id: 'prod-456',
          nombre: 'Raviolones de Verdura',
          categoria: 'Pastas Rellenas',
          unidad_venta: 'Porcion',
        },
      };

      const entidad = mapearFilaALoteProduccion(fila);

      expect(entidad.id).toBe('lote-123');
      expect(entidad.fecha).toBe('2026-10-10');
      expect(entidad.productoId).toBe('prod-456');
      expect(entidad.nombreProducto).toBe('Raviolones de Verdura');
      expect(entidad.categoria).toBe('Pastas Rellenas');
      expect(entidad.unidadVenta).toBe('Porcion');
      expect(entidad.cantidadElaborada).toBe(15);
      expect(entidad.observaciones).toBe('Tanda matutina de pastas');
      expect(entidad.consumosSnapshot).toEqual([
        {
          materiaPrimaId: 'mp-harina',
          cantidadPorUnidad: 0.25,
          cantidadTotal: 3.75,
        },
      ]);
    });

    it('asigna valores por defecto si el join de productos viene nulo', () => {
      const fila: LoteProduccionFila = {
        id: 'lote-999',
        fecha: '2026-10-10',
        producto_id: 'prod-desconocido',
        cantidad_elaborada: 5,
        observaciones: null,
        consumos_snapshot: null,
        created_at: '2026-10-10T14:00:00Z',
        productos: null,
      };

      const entidad = mapearFilaALoteProduccion(fila);

      expect(entidad.nombreProducto).toBe('Producto eliminado');
      expect(entidad.unidadVenta).toBe('u');
      expect(entidad.observaciones).toBeUndefined();
      expect(entidad.consumosSnapshot).toBeNull();
    });
  });

  describe('Métodos del Repositorio con Mock de Supabase (RPCs)', () => {
    let mockSupabase: {
      from: ReturnType<typeof vi.fn>;
      rpc: ReturnType<typeof vi.fn>;
    };
    let repositorio: LoteProduccionRepositorio;

    beforeEach(() => {
      mockSupabase = {
        from: vi.fn(),
        rpc: vi.fn(),
      };
      repositorio = new LoteProduccionRepositorio(mockSupabase as unknown as never);
    });

    it('debe listar lotes ordenados de forma descendente', async () => {
      const mockQueryBuilder = {
        select: vi.fn().mockReturnThis(),
        order: vi.fn().mockReturnThis(),
      };

      const filasSimuladas: LoteProduccionFila[] = [
        {
          id: 'lote-1',
          fecha: '2026-10-10',
          producto_id: 'prod-1',
          cantidad_elaborada: 10,
          observaciones: 'Lote 1',
          productos: {
            id: 'prod-1',
            nombre: 'Tallarines',
            categoria: 'Pastas Lisas',
            unidad_venta: 'Kilo',
          },
        },
      ];

      mockQueryBuilder.order
        .mockReturnValueOnce(mockQueryBuilder)
        .mockResolvedValueOnce({ data: filasSimuladas, error: null });

      mockSupabase.from.mockReturnValue(mockQueryBuilder);

      const lotes = await repositorio.listarLotes();

      expect(mockSupabase.from).toHaveBeenCalledWith('lotes_produccion');
      expect(lotes).toHaveLength(1);
      expect(lotes[0].nombreProducto).toBe('Tallarines');
      expect(lotes[0].cantidadElaborada).toBe(10);
    });

    it('debe registrar producción vía RPC registrar_produccion con redondeo a 4 decimales', async () => {
      const nuevoLote: NuevoLoteProduccionInput = {
        productoId: 'prod-1',
        cantidadElaborada: 10.12346,
        fecha: '2026-10-10',
        observaciones: '  Producción de prueba  ',
      };

      mockSupabase.rpc.mockResolvedValueOnce({ data: 'lote-nuevo', error: null });
      mockSupabase.from.mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({
              data: {
                id: 'lote-nuevo',
                fecha: '2026-10-10',
                producto_id: 'prod-1',
                cantidad_elaborada: 10.1235,
                observaciones: 'Producción de prueba',
                consumos_snapshot: [
                  { materia_prima_id: 'mp-1', cantidad_por_unidad: 0.5, cantidad_total: 5.0618 },
                ],
                productos: {
                  id: 'prod-1',
                  nombre: 'Tallarines',
                  categoria: 'Pastas Lisas',
                  unidad_venta: 'Kilo',
                },
              },
              error: null,
            }),
          }),
        }),
      });

      const loteCreado = await repositorio.registrarProduccion(nuevoLote);

      expect(mockSupabase.rpc).toHaveBeenCalledWith('registrar_produccion', {
        p_producto_id: 'prod-1',
        p_cantidad: 10.1235,
        p_fecha: '2026-10-10',
        p_observaciones: 'Producción de prueba',
      });
      expect(loteCreado.id).toBe('lote-nuevo');
      expect(loteCreado.nombreProducto).toBe('Tallarines');
      expect(loteCreado.consumosSnapshot).toHaveLength(1);
    });

    it('debe editar un lote vía RPC editar_lote y retornar el lote actualizado', async () => {
      mockSupabase.rpc.mockResolvedValueOnce({ data: 'lote-123', error: null });
      mockSupabase.from.mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({
              data: {
                id: 'lote-123',
                fecha: '2026-10-12',
                producto_id: 'prod-1',
                cantidad_elaborada: 12,
                observaciones: 'Corregido',
                productos: {
                  id: 'prod-1',
                  nombre: 'Tallarines',
                  categoria: 'Pastas Lisas',
                  unidad_venta: 'Kilo',
                },
              },
              error: null,
            }),
          }),
        }),
      });

      const actualizado = await repositorio.editarLote('lote-123', {
        productoId: 'prod-1',
        cantidadElaborada: 12,
        fecha: '2026-10-12',
        observaciones: 'Corregido',
      });

      expect(mockSupabase.rpc).toHaveBeenCalledWith('editar_lote', {
        p_lote_id: 'lote-123',
        p_producto_id: 'prod-1',
        p_cantidad: 12,
        p_fecha: '2026-10-12',
        p_observaciones: 'Corregido',
      });
      expect(actualizado.cantidadElaborada).toBe(12);
    });

    it('debe anular un lote vía RPC eliminar_lote y propagar errores de stock insuficiente', async () => {
      mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: null });
      await repositorio.eliminarLote('lote-123');
      expect(mockSupabase.rpc).toHaveBeenCalledWith('eliminar_lote', {
        p_lote_id: 'lote-123',
      });

      mockSupabase.rpc.mockResolvedValueOnce({
        data: null,
        error: {
          message:
            'No se puede anular el lote: el stock actual en freezer (4) es menor a la cantidad elaborada (10).',
        },
      });

      await expect(repositorio.eliminarLote('lote-123')).rejects.toThrow(
        /No se puede anular el lote: el stock actual en freezer \(4\) es menor a la cantidad elaborada \(10\)/
      );
    });
  });
});
