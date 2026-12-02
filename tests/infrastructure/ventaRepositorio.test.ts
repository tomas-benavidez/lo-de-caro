import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  VentaRepositorio,
  mapearFilaAVenta,
  mapearFilaAPagoCliente,
  VentaFila,
  PagoClienteFila,
} from '../../src/infrastructure/repositories/ventaRepositorio.ts';
import { NuevaVentaInput, EditarVentaInput } from '../../src/domain/models/venta.ts';
import { Producto } from '../../src/domain/models/producto.ts';

describe('VentaRepositorio & Mapeadores', () => {
  describe('mapearFilaAVenta', () => {
    it('mapea correctamente una fila con join, metodo_pago y es_cuenta_corriente', () => {
      const fila: VentaFila = {
        id: 'v-100',
        fecha: '2026-10-10',
        cliente_id: 'c-1',
        total: 9000,
        estado_pago: 'Pagado',
        metodo_pago: 'Transferencia',
        es_cuenta_corriente: true,
        created_at: '2026-10-10T12:00:00Z',
        clientes: {
          nombre_apellido: 'Verónica Molina',
        },
        venta_items: [
          {
            id: 'vi-1',
            venta_id: 'v-100',
            producto_id: 'prod-1',
            cantidad: 2,
            precio_unitario: 4500,
            subtotal: 9000,
            productos: {
              nombre: 'Ravioles',
              unidad_venta: 'Porcion',
            },
          },
        ],
      };

      const venta = mapearFilaAVenta(fila);
      expect(venta.id).toBe('v-100');
      expect(venta.nombreCliente).toBe('Verónica Molina');
      expect(venta.estadoPago).toBe('Cobrado');
      expect(venta.metodoPago).toBe('Transferencia');
      expect(venta.esCuentaCorriente).toBe(true);
      expect(venta.total).toBe(9000);
      expect(venta.items).toHaveLength(1);
      expect(venta.items[0].nombreProducto).toBe('Ravioles');
      expect(venta.items[0].unidadVenta).toBe('Porcion');
      expect(venta.items[0].cantidad).toBe(2);
    });

    it('asigna Cliente Mostrador y defaults si cliente o metodo_pago vienen nulos', () => {
      const fila: VentaFila = {
        id: 'v-101',
        fecha: '2026-10-10',
        cliente_id: null,
        total: 5000,
        estado_pago: 'Pendiente',
        created_at: '2026-10-10T13:00:00Z',
        clientes: null,
        venta_items: [],
      };

      const venta = mapearFilaAVenta(fila);
      expect(venta.nombreCliente).toBe('Cliente Mostrador');
      expect(venta.estadoPago).toBe('Pendiente');
      expect(venta.metodoPago).toBe('Efectivo');
      expect(venta.esCuentaCorriente).toBe(true);
    });
  });

  describe('mapearFilaAPagoCliente', () => {
    it('mapea una fila de pagos_clientes al modelo PagoCliente', () => {
      const fila: PagoClienteFila = {
        id: 'pago-1',
        cliente_id: 'c-1',
        fecha: '2026-10-15',
        monto: '4500.50',
        metodo_pago: 'Transferencia',
        observaciones: 'Pago parcial MP',
        created_at: '2026-10-15T14:00:00Z',
        clientes: { nombre_apellido: 'Ana Gómez' },
      };

      const pago = mapearFilaAPagoCliente(fila);
      expect(pago).toEqual({
        id: 'pago-1',
        clienteId: 'c-1',
        nombreCliente: 'Ana Gómez',
        fecha: '2026-10-15',
        monto: 4500.5,
        metodoPago: 'Transferencia',
        observaciones: 'Pago parcial MP',
        fechaCreacion: '2026-10-15T14:00:00Z',
      });
    });
  });

  describe('Métodos del Repositorio con Mock de Supabase (RPCs y queries)', () => {
    let mockSupabase: {
      from: ReturnType<typeof vi.fn>;
      rpc: ReturnType<typeof vi.fn>;
    };
    let repo: VentaRepositorio;

    const productosEjemplo: Producto[] = [
      {
        id: 'p-1',
        nombre: 'Empanadas de Carne',
        categoria: 'Empanadas',
        unidadVenta: 'Docena',
        precioLista: 8000,
        stockActual: 10,
        stockMinimo: 2,
        ingredientes: [],
        activo: true,
      },
    ];

    beforeEach(() => {
      mockSupabase = {
        from: vi.fn(),
        rpc: vi.fn(),
      };
      vi.unstubAllGlobals();
      repo = new VentaRepositorio(mockSupabase as unknown as never);
    });

    it('debe listar ventas y migrar silenciosamente claves legadas lo_de_caro_metodo_pago_* en localStorage', async () => {
      const storage = new Map<string, string>([
        ['lo_de_caro_metodo_pago_v-1', 'Transferencia'],
        ['lo_de_caro_metodo_pago_v-2', 'Efectivo'],
      ]);
      const mockLocalStorage = {
        get length() {
          return storage.size;
        },
        key: (index: number) => Array.from(storage.keys())[index] ?? null,
        getItem: (key: string) => storage.get(key) ?? null,
        removeItem: (key: string) => {
          storage.delete(key);
        },
      };
      vi.stubGlobal('localStorage', mockLocalStorage);

      const mockEqUpdate = vi.fn().mockResolvedValue({ error: null });
      const mockUpdate = vi.fn().mockReturnValue({ eq: mockEqUpdate });

      const mockOrderCreated = vi.fn().mockResolvedValue({
        data: [
          {
            id: 'v-1',
            fecha: '2026-10-10',
            cliente_id: null,
            total: 8000,
            estado_pago: 'Pagado',
            metodo_pago: 'Transferencia',
            es_cuenta_corriente: false,
            venta_items: [],
          },
        ],
        error: null,
      });
      const mockOrderFecha = vi.fn().mockReturnValue({ order: mockOrderCreated });
      const mockSelect = vi.fn().mockReturnValue({ order: mockOrderFecha });

      mockSupabase.from.mockReturnValue({
        update: mockUpdate,
        select: mockSelect,
      });

      const ventas = await repo.listar();

      expect(mockUpdate).toHaveBeenCalledWith({ metodo_pago: 'Transferencia' });
      expect(mockEqUpdate).toHaveBeenCalledWith('id', 'v-1');
      expect(storage.size).toBe(0);
      expect(ventas).toHaveLength(1);
      expect(ventas[0].metodoPago).toBe('Transferencia');
    });

    it('debe registrar una venta vía RPC registrar_venta y poblar nombreProducto y unidadVenta', async () => {
      mockSupabase.rpc.mockResolvedValueOnce({ data: 'v-rpc-1', error: null });

      const input: NuevaVentaInput = {
        fecha: '2026-10-10',
        clienteId: null,
        estadoPago: 'Cobrado',
        metodoPago: 'Transferencia',
        items: [{ productoId: 'p-1', cantidad: 2 }],
      };

      const resultado = await repo.registrarVenta(input, productosEjemplo);

      expect(mockSupabase.rpc).toHaveBeenCalledWith('registrar_venta', {
        p_fecha: '2026-10-10',
        p_cliente_id: null,
        p_estado_pago: 'Pagado',
        p_metodo_pago: 'Transferencia',
        p_items: [
          {
            producto_id: 'p-1',
            cantidad: 2,
            precio_unitario: 8000,
          },
        ],
      });
      expect(resultado.id).toBe('v-rpc-1');
      expect(resultado.total).toBe(16000);
      expect(resultado.metodoPago).toBe('Transferencia');
      expect(resultado.esCuentaCorriente).toBe(false);
      expect(resultado.items[0].nombreProducto).toBe('Empanadas de Carne');
      expect(resultado.items[0].unidadVenta).toBe('Docena');
    });

    it('debe propagar el error cuando falla la RPC registrar_venta', async () => {
      mockSupabase.rpc.mockResolvedValueOnce({
        data: null,
        error: { message: 'Sesión no autenticada.' },
      });

      await expect(
        repo.registrarVenta({
          estadoPago: 'Cobrado',
          metodoPago: 'Efectivo',
          items: [{ productoId: 'p-1', cantidad: 1, precioUnitario: 5000 }],
        })
      ).rejects.toThrow('Error al registrar venta: Sesión no autenticada.');
    });

    it('debe editar una venta vía RPC editar_venta y retornar los datos actualizados', async () => {
      mockSupabase.rpc.mockResolvedValueOnce({ data: 'v-edit-1', error: null });

      const input: EditarVentaInput = {
        fecha: '2026-10-12',
        clienteId: 'c-1',
        estadoPago: 'Pendiente',
        metodoPago: 'Efectivo',
        items: [{ productoId: 'p-1', cantidad: 3, precioUnitario: 7500 }],
      };

      const resultado = await repo.editarVenta('v-edit-1', input, productosEjemplo);

      expect(mockSupabase.rpc).toHaveBeenCalledWith('editar_venta', {
        p_venta_id: 'v-edit-1',
        p_fecha: '2026-10-12',
        p_cliente_id: 'c-1',
        p_estado_pago: 'Pendiente',
        p_metodo_pago: 'Efectivo',
        p_items: [
          {
            producto_id: 'p-1',
            cantidad: 3,
            precio_unitario: 7500,
          },
        ],
      });
      expect(resultado.id).toBe('v-edit-1');
      expect(resultado.total).toBe(22500);
      expect(resultado.esCuentaCorriente).toBe(true);
      expect(resultado.items[0].nombreProducto).toBe('Empanadas de Carne');
      expect(resultado.items[0].unidadVenta).toBe('Docena');
    });

    it('debe anular una venta vía RPC anular_venta y propagar errores', async () => {
      mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: null });
      await repo.anularVenta('v-anular');
      expect(mockSupabase.rpc).toHaveBeenCalledWith('anular_venta', {
        p_venta_id: 'v-anular',
      });

      mockSupabase.rpc.mockResolvedValueOnce({
        data: null,
        error: { message: 'Esta venta ya fue saldada desde Cuenta Corriente.' },
      });
      await expect(repo.anularVenta('v-saldada')).rejects.toThrow(
        'Error al anular venta: Esta venta ya fue saldada desde Cuenta Corriente.'
      );
    });

    it('debe listar pagos de clientes ordenados por fecha descendente', async () => {
      const mockOrderCreated = vi.fn().mockResolvedValue({
        data: [
          {
            id: 'pago-1',
            cliente_id: 'c-1',
            fecha: '2026-10-15',
            monto: 5000,
            metodo_pago: 'Transferencia',
            observaciones: 'Seña',
            clientes: { nombre_apellido: 'Ana' },
          },
        ],
        error: null,
      });
      const mockOrderFecha = vi.fn().mockReturnValue({ order: mockOrderCreated });
      const mockSelect = vi.fn().mockReturnValue({ order: mockOrderFecha });
      mockSupabase.from.mockReturnValue({ select: mockSelect });

      const pagos = await repo.listarPagosClientes();
      expect(mockSupabase.from).toHaveBeenCalledWith('pagos_clientes');
      expect(pagos).toHaveLength(1);
      expect(pagos[0].monto).toBe(5000);
      expect(pagos[0].nombreCliente).toBe('Ana');
    });

    it('debe ejecutar cobrarDeudaCliente, editarPagoCliente y eliminarPagoCliente vía RPC', async () => {
      mockSupabase.rpc.mockResolvedValueOnce({
        data: {
          pago_id: 'pago-1',
          saldo_pendiente: 2000,
          ventas_saldadas_ids: ['v-1'],
        },
        error: null,
      });

      const cobro = await repo.cobrarDeudaCliente({
        clienteId: 'c-1',
        monto: 3000,
        metodoPago: 'Transferencia',
        fecha: '2026-10-15',
        observaciones: 'Pago parcial',
      });

      expect(mockSupabase.rpc).toHaveBeenCalledWith('cobrar_deuda_cliente', {
        p_cliente_id: 'c-1',
        p_monto: 3000,
        p_metodo_pago: 'Transferencia',
        p_fecha: '2026-10-15',
        p_observaciones: 'Pago parcial',
      });
      expect(cobro).toEqual({
        pagoId: 'pago-1',
        saldoPendiente: 2000,
        ventasSaldadasIds: ['v-1'],
      });

      mockSupabase.rpc.mockResolvedValueOnce({
        data: {
          pago_id: 'pago-1',
          cliente_id: 'c-1',
          saldo_pendiente: 1000,
          ventas_saldadas_ids: ['v-2'],
          ventas_reabiertas_ids: [],
        },
        error: null,
      });

      const edicion = await repo.editarPagoCliente('pago-1', {
        fecha: '2026-10-16',
        monto: 4000,
        metodoPago: 'Efectivo',
        observaciones: 'Ajustado',
      });

      expect(mockSupabase.rpc).toHaveBeenCalledWith('editar_pago_cliente', {
        p_pago_id: 'pago-1',
        p_fecha: '2026-10-16',
        p_monto: 4000,
        p_metodo_pago: 'Efectivo',
        p_observaciones: 'Ajustado',
      });
      expect(edicion.saldoPendiente).toBe(1000);
      expect(edicion.ventasSaldadasIds).toEqual(['v-2']);

      mockSupabase.rpc.mockResolvedValueOnce({
        data: {
          pago_id: 'pago-1',
          cliente_id: 'c-1',
          saldo_pendiente: 5000,
          ventas_reabiertas_ids: ['v-1', 'v-2'],
        },
        error: null,
      });

      const eliminacion = await repo.eliminarPagoCliente('pago-1');
      expect(mockSupabase.rpc).toHaveBeenCalledWith('eliminar_pago_cliente', {
        p_pago_id: 'pago-1',
      });
      expect(eliminacion.saldoPendiente).toBe(5000);
      expect(eliminacion.ventasReabiertasIds).toEqual(['v-1', 'v-2']);
    });
  });
});
