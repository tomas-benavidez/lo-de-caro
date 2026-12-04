import { describe, it, expect, vi } from 'vitest';
import {
  ProductoRepositorio,
  mapearFilaAProducto,
  mapearProductoAFila,
  consolidarIngredientes,
  ProductoFila,
  NuevoProductoInput,
} from '../../src/infrastructure/repositories/productoRepositorio.ts';

describe('ProductoRepositorio & Mapeadores', () => {
  it('mapea correctamente una fila con join de recetas y materias primas a la entidad Producto', () => {
    const filaMock: ProductoFila = {
      id: 'prod-001',
      nombre: 'Raviolones de Osobuco',
      categoria: 'Pastas Rellenas',
      unidad_venta: 'Porcion',
      precio_lista: '7500.00',
      stock_actual: '12',
      stock_minimo: '5',
      activo: true,
      created_at: '2026-10-10T12:00:00Z',
      updated_at: '2026-10-10T12:00:00Z',
      receta_ingredientes: [
        {
          id: 'ri-001',
          producto_id: 'prod-001',
          materia_prima_id: 'mp-001',
          cantidad: '0.25',
          materias_primas: {
            id: 'mp-001',
            nombre: 'Harina 0000',
            unidad_medida: 'kg',
            costo_unitario: '1200.00',
          },
        },
        {
          id: 'ri-002',
          producto_id: 'prod-001',
          materia_prima_id: 'mp-002',
          cantidad: '1',
          materias_primas: {
            id: 'mp-002',
            nombre: 'Huevos',
            unidad_medida: 'u',
            costo_unitario: '120.00',
          },
        },
      ],
    };

    const entidad = mapearFilaAProducto(filaMock);

    expect(entidad.id).toBe('prod-001');
    expect(entidad.nombre).toBe('Raviolones de Osobuco');
    expect(entidad.categoria).toBe('Pastas Rellenas');
    expect(entidad.unidadVenta).toBe('Porcion');
    expect(entidad.precioLista).toBe(7500);
    expect(entidad.stockActual).toBe(12);
    expect(entidad.stockMinimo).toBe(5);
    expect(entidad.activo).toBe(true);
    expect(entidad.ingredientes).toHaveLength(2);
    expect(entidad.ingredientes[0].cantidad).toBe(0.25);
  });

  it('mapea correctamente un producto sin ingredientes asociados', () => {
    const filaMock: ProductoFila = {
      id: 'prod-002',
      nombre: 'Empanadas de Carne',
      categoria: 'Empanadas',
      unidad_venta: 'Docena',
      precio_lista: '9000',
      stock_actual: '0',
      stock_minimo: '5',
      activo: true,
      receta_ingredientes: [],
    };

    const entidad = mapearFilaAProducto(filaMock);
    expect(entidad.ingredientes).toEqual([]);
    expect(entidad.precioLista).toBe(9000);
  });

  it('mapea un input del dominio a formato persistible en Postgres', () => {
    const input: NuevoProductoInput = {
      nombre: ' Tarta de Atún ',
      categoria: 'Tartas',
      unidadVenta: 'Unidad',
      precioLista: 8500,
      stockActual: 4,
      stockMinimo: 2,
    };

    const fila = mapearProductoAFila(input);

    expect(fila).toEqual({
      nombre: 'Tarta de Atún',
      categoria: 'Tartas',
      unidad_venta: 'Unidad',
      precio_lista: 8500,
      stock_actual: 4,
      stock_minimo: 2,
      activo: true,
    });
  });

  it('debe listar productos activos con sus recetas a través del cliente', async () => {
    const productosMock = [
      {
        id: 'prod-1',
        nombre: 'Fideos Caseros',
        categoria: 'Pastas Lisas',
        unidad_venta: 'Porcion',
        precio_lista: 4000,
        stock_actual: 10,
        stock_minimo: 5,
        activo: true,
        receta_ingredientes: [],
      },
    ];

    const supabaseMock = {
      from: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            order: vi.fn().mockResolvedValue({
              data: productosMock,
              error: null,
            }),
          }),
        }),
      }),
    };

    const repo = new ProductoRepositorio(supabaseMock as unknown as never);
    const resultado = await repo.listar();

    expect(supabaseMock.from).toHaveBeenCalledWith('productos');
    expect(resultado).toHaveLength(1);
    expect(resultado[0].nombre).toBe('Fideos Caseros');
  });

  it('debe crear un producto y sus ingredientes vía RPC guardar_receta', async () => {
    const productoCreadoFila: ProductoFila = {
      id: 'prod-nuevo-1',
      nombre: 'Salsa Fileto',
      categoria: 'Salsas',
      unidad_venta: 'Porcion',
      precio_lista: 2500,
      stock_actual: 0,
      stock_minimo: 5,
      activo: true,
      receta_ingredientes: [
        {
          id: 'ri-10',
          producto_id: 'prod-nuevo-1',
          materia_prima_id: 'mp-tomate',
          cantidad: 0.3,
          materias_primas: {
            id: 'mp-tomate',
            nombre: 'Tomate triturado',
            unidad_medida: 'kg',
            costo_unitario: 1500,
          },
        },
      ],
    };

    const supabaseMock = {
      rpc: vi.fn().mockResolvedValue({ data: 'prod-nuevo-1', error: null }),
      from: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({
              data: productoCreadoFila,
              error: null,
            }),
          }),
        }),
      }),
    };

    const repo = new ProductoRepositorio(supabaseMock as unknown as never);
    const resultado = await repo.crear(
      {
        nombre: 'Salsa Fileto',
        categoria: 'Salsas',
        unidadVenta: 'Porcion',
        precioLista: 2500,
      },
      [
        { materiaPrimaId: 'mp-tomate', cantidad: 0.2 },
        { materiaPrimaId: 'mp-tomate', cantidad: 0.1 },
      ]
    );

    expect(supabaseMock.rpc).toHaveBeenCalledWith('guardar_receta', {
      p_producto_id: null,
      p_nombre: 'Salsa Fileto',
      p_categoria: 'Salsas',
      p_unidad_venta: 'Porcion',
      p_precio_lista: 2500,
      p_stock_minimo: 5,
      p_stock_actual: 0,
      p_activo: true,
      p_ingredientes: [{ materia_prima_id: 'mp-tomate', cantidad: 0.3 }],
    });
    expect(resultado.id).toBe('prod-nuevo-1');
    expect(resultado.ingredientes).toHaveLength(1);
    expect(resultado.ingredientes[0].nombreMateriaPrima).toBe('Tomate triturado');
  });

  it('debe propagar el error cuando falla la RPC guardar_receta al crear', async () => {
    const supabaseMock = {
      rpc: vi.fn().mockResolvedValue({
        data: null,
        error: { message: 'Una o más materias primas de la receta no existen.' },
      }),
      from: vi.fn(),
    };

    const repo = new ProductoRepositorio(supabaseMock as unknown as never);
    await expect(
      repo.crear(
        {
          nombre: 'Tarta',
          categoria: 'Tartas',
          unidadVenta: 'Unidad',
          precioLista: 8000,
        },
        [{ materiaPrimaId: 'mp-inexistente', cantidad: 1 }]
      )
    ).rejects.toThrow(
      'Error al crear producto: Una o más materias primas de la receta no existen.'
    );
  });

  it('debe actualizar un producto vía RPC guardar_receta pasando siempre p_stock_actual: null', async () => {
    const productoActualizadoFila: ProductoFila = {
      id: 'prod-1',
      nombre: 'Fideos Caseros Premium',
      categoria: 'Pastas Lisas',
      unidad_venta: 'Porcion',
      precio_lista: 4800,
      stock_actual: 10,
      stock_minimo: 5,
      activo: true,
      receta_ingredientes: [
        {
          id: 'ri-1',
          producto_id: 'prod-1',
          materia_prima_id: 'mp-harina',
          cantidad: 0.25,
          materias_primas: {
            id: 'mp-harina',
            nombre: 'Harina 0000',
            unidad_medida: 'kg',
            costo_unitario: 1200,
          },
        },
      ],
    };

    const supabaseMock = {
      rpc: vi.fn().mockResolvedValue({ data: 'prod-1', error: null }),
      from: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({
              data: productoActualizadoFila,
              error: null,
            }),
          }),
        }),
      }),
    };

    const repo = new ProductoRepositorio(supabaseMock as unknown as never);
    // Incluso si se pasa stockActual en el input parcial, p_stock_actual debe ir como null
    const resultado = await repo.actualizar(
      'prod-1',
      {
        nombre: 'Fideos Caseros Premium',
        precioLista: 4800,
        stockActual: 999,
      },
      [{ materiaPrimaId: 'mp-harina', cantidad: 0.25 }]
    );

    expect(supabaseMock.rpc).toHaveBeenCalledWith('guardar_receta', {
      p_producto_id: 'prod-1',
      p_nombre: 'Fideos Caseros Premium',
      p_categoria: 'Pastas Lisas',
      p_unidad_venta: 'Porcion',
      p_precio_lista: 4800,
      p_stock_minimo: 5,
      p_stock_actual: null,
      p_activo: true,
      p_ingredientes: [{ materia_prima_id: 'mp-harina', cantidad: 0.25 }],
    });
    expect(resultado.nombre).toBe('Fideos Caseros Premium');
    expect(resultado.stockActual).toBe(10);
  });

  it('debe consolidar ingredientes duplicados con precisión de 4 decimales', () => {
    const inputs = [
      { materiaPrimaId: 'mp-harina', cantidad: 0.2 },
      { materiaPrimaId: 'mp-huevos', cantidad: 2 },
      { materiaPrimaId: 'mp-harina', cantidad: 0.1234 },
      { materiaPrimaId: 'mp-sal', cantidad: 0 },
      { materiaPrimaId: 'mp-invalido', cantidad: -1 },
    ];

    const consolidados = consolidarIngredientes(inputs);

    expect(consolidados).toHaveLength(2);
    const harina = consolidados.find((i) => i.materiaPrimaId === 'mp-harina');
    const huevos = consolidados.find((i) => i.materiaPrimaId === 'mp-huevos');
    expect(harina?.cantidad).toBe(0.3234);
    expect(huevos?.cantidad).toBe(2);
  });

  it('debe eliminar un producto por su id exitosamente', async () => {
    const supabaseMock = {
      from: vi.fn().mockReturnValue({
        delete: vi.fn().mockReturnValue({
          eq: vi.fn().mockResolvedValue({
            error: null,
          }),
        }),
      }),
    };

    const repo = new ProductoRepositorio(supabaseMock as unknown as never);
    await expect(repo.eliminar('prod-123')).resolves.not.toThrow();
    expect(supabaseMock.from).toHaveBeenCalledWith('productos');
  });

  describe('ajustarStock (Ajuste Manual de Stock de Congelados en Freezer)', () => {
    it('debe ajustar el stock físico en productos sin alterar materias primas', async () => {
      const productoAjustadoFila: ProductoFila = {
        id: 'prod-10',
        nombre: 'Ravioles de Espinaca',
        categoria: 'Pastas Rellenas',
        unidad_venta: 'Porcion',
        precio_lista: 5000,
        stock_actual: 8,
        stock_minimo: 5,
        activo: true,
        receta_ingredientes: [],
      };

      const mockUpdateEq = vi.fn().mockResolvedValue({ error: null });
      const mockUpdate = vi.fn().mockReturnValue({ eq: mockUpdateEq });

      const mockSelectEq = vi.fn().mockReturnValue({
        single: vi.fn().mockResolvedValue({
          data: productoAjustadoFila,
          error: null,
        }),
      });
      const mockSelect = vi.fn().mockReturnValue({ eq: mockSelectEq });

      const fromCalls: string[] = [];
      const supabaseMock = {
        from: vi.fn((tabla: string) => {
          fromCalls.push(tabla);
          if (tabla === 'productos') {
            return {
              update: mockUpdate,
              select: mockSelect,
            };
          }
          return {};
        }),
      };

      const repo = new ProductoRepositorio(supabaseMock as unknown as never);
      const resultado = await repo.ajustarStock('prod-10', {
        nuevoStock: 8,
        motivo: 'Consumo personal',
        observaciones: 'Cena familiar del viernes',
      });

      expect(mockUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          stock_actual: 8,
        })
      );
      expect(mockUpdateEq).toHaveBeenCalledWith('id', 'prod-10');
      expect(resultado.stockActual).toBe(8);
      expect(fromCalls).not.toContain('materias_primas');
      expect(fromCalls).not.toContain('receta_ingredientes');
    });

    it('debe rechazar ajuste cuando el nuevo stock es negativo', async () => {
      const supabaseMock = { from: vi.fn() };
      const repo = new ProductoRepositorio(supabaseMock as unknown as never);

      await expect(
        repo.ajustarStock('prod-10', {
          nuevoStock: -3,
          motivo: 'Merma / Rotura',
        })
      ).rejects.toThrow('El stock físico no puede ser negativo.');

      expect(supabaseMock.from).not.toHaveBeenCalled();
    });

    it('debe rechazar ajuste con motivo inválido', async () => {
      const supabaseMock = { from: vi.fn() };
      const repo = new ProductoRepositorio(supabaseMock as unknown as never);

      await expect(
        repo.ajustarStock('prod-10', {
          nuevoStock: 5,
          motivo: 'Motivo inventado' as unknown as 'Merma / Rotura',
        })
      ).rejects.toThrow('Debe especificar un motivo válido de ajuste.');

      expect(supabaseMock.from).not.toHaveBeenCalled();
    });

    it('debe lanzar error cuando la actualización de Supabase falla', async () => {
      const mockUpdateEq = vi.fn().mockResolvedValue({
        error: { message: 'Conexión rechazada' },
      });
      const mockUpdate = vi.fn().mockReturnValue({ eq: mockUpdateEq });

      const supabaseMock = {
        from: vi.fn().mockReturnValue({
          update: mockUpdate,
        }),
      };

      const repo = new ProductoRepositorio(supabaseMock as unknown as never);

      await expect(
        repo.ajustarStock('prod-10', {
          nuevoStock: 4,
          motivo: 'Ajuste de inventario',
        })
      ).rejects.toThrow('Error al ajustar stock del producto: Conexión rechazada');
    });

    it('debe rechazar id de producto vacío, con espacios o inválido', async () => {
      const supabaseMock = { from: vi.fn() };
      const repo = new ProductoRepositorio(supabaseMock as unknown as never);

      await expect(
        repo.ajustarStock('', { nuevoStock: 5, motivo: 'Consumo personal' })
      ).rejects.toThrow('Debe especificar un producto válido.');

      await expect(
        repo.ajustarStock('   ', { nuevoStock: 5, motivo: 'Consumo personal' })
      ).rejects.toThrow('Debe especificar un producto válido.');
    });

    it('debe rechazar cuando nuevoStock es null, booleano o string vacío sin coerción a cero', async () => {
      const supabaseMock = { from: vi.fn() };
      const repo = new ProductoRepositorio(supabaseMock as unknown as never);

      await expect(
        repo.ajustarStock('prod-10', { nuevoStock: null as unknown as number, motivo: 'Consumo personal' })
      ).rejects.toThrow('Debe especificar un stock físico numérico válido.');

      await expect(
        repo.ajustarStock('prod-10', { nuevoStock: false as unknown as number, motivo: 'Consumo personal' })
      ).rejects.toThrow('Debe especificar un stock físico numérico válido.');

      await expect(
        repo.ajustarStock('prod-10', { nuevoStock: '' as unknown as number, motivo: 'Consumo personal' })
      ).rejects.toThrow('Debe especificar un stock físico numérico válido.');

      await expect(
        repo.ajustarStock('prod-10', { nuevoStock: NaN, motivo: 'Consumo personal' })
      ).rejects.toThrow('Debe especificar un stock físico numérico válido.');

      expect(supabaseMock.from).not.toHaveBeenCalled();
    });

    it('debe rechazar cuando input de ajuste es nulo o indefinido', async () => {
      const supabaseMock = { from: vi.fn() };
      const repo = new ProductoRepositorio(supabaseMock as unknown as never);

      await expect(repo.ajustarStock('prod-10', null as unknown as never)).rejects.toThrow(
        'Debe especificar los datos del ajuste.'
      );
    });
  });

  describe('Categorías personalizadas y nuevas unidades de venta', () => {
    it('debe recortar espacios en categoria al mapear a fila y aceptar categorías personalizadas y unidades Bandeja, Caja, Media Docena', () => {
      const filaBandeja = mapearProductoAFila({
        nombre: '  Vitel Toné Navideño  ',
        categoria: '  Evento Navideño  ',
        unidadVenta: 'Bandeja',
        precioLista: 25000,
      });

      expect(filaBandeja.nombre).toBe('Vitel Toné Navideño');
      expect(filaBandeja.categoria).toBe('Evento Navideño');
      expect(filaBandeja.unidad_venta).toBe('Bandeja');

      const filaCaja = mapearProductoAFila({
        nombre: 'Box Degustación',
        categoria: 'Especiales / Eventos',
        unidadVenta: 'Caja',
        precioLista: 18000,
      });
      expect(filaCaja.unidad_venta).toBe('Caja');

      const filaMediaDocena = mapearProductoAFila({
        nombre: 'Empanadas de Carne',
        categoria: 'Empanadas',
        unidadVenta: 'Media Docena',
        precioLista: 6500,
      });
      expect(filaMediaDocena.unidad_venta).toBe('Media Docena');
    });

    it('debe recortar espacios en categoria al crear un producto vía RPC guardar_receta', async () => {
      const productoCreadoFila: ProductoFila = {
        id: 'prod-navidad',
        nombre: 'Pionono Especial',
        categoria: 'Evento Navideño',
        unidad_venta: 'Bandeja',
        precio_lista: 19000,
        stock_actual: 0,
        stock_minimo: 2,
        activo: true,
        receta_ingredientes: [],
      };

      const supabaseMock = {
        rpc: vi.fn().mockResolvedValue({ data: 'prod-navidad', error: null }),
        from: vi.fn().mockReturnValue({
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              single: vi.fn().mockResolvedValue({
                data: productoCreadoFila,
                error: null,
              }),
            }),
          }),
        }),
      };

      const repo = new ProductoRepositorio(supabaseMock as unknown as never);
      const creado = await repo.crear({
        nombre: 'Pionono Especial',
        categoria: '  Evento Navideño  ',
        unidadVenta: 'Bandeja',
        precioLista: 19000,
        stockMinimo: 2,
      });

      expect(supabaseMock.rpc).toHaveBeenCalledWith(
        'guardar_receta',
        expect.objectContaining({
          p_categoria: 'Evento Navideño',
          p_unidad_venta: 'Bandeja',
        })
      );
      expect(creado.categoria).toBe('Evento Navideño');
      expect(creado.unidadVenta).toBe('Bandeja');
    });

    it('debe recortar espacios en categoria al actualizar un producto vía RPC guardar_receta', async () => {
      const productoActualizadoFila: ProductoFila = {
        id: 'prod-navidad',
        nombre: 'Pionono Especial',
        categoria: 'Evento Navideño',
        unidad_venta: 'Caja',
        precio_lista: 21000,
        stock_actual: 3,
        stock_minimo: 2,
        activo: true,
        receta_ingredientes: [],
      };

      const supabaseMock = {
        rpc: vi.fn().mockResolvedValue({ data: 'prod-navidad', error: null }),
        from: vi.fn().mockReturnValue({
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              single: vi.fn().mockResolvedValue({
                data: productoActualizadoFila,
                error: null,
              }),
            }),
          }),
        }),
      };

      const repo = new ProductoRepositorio(supabaseMock as unknown as never);
      await repo.actualizar(
        'prod-navidad',
        {
          nombre: 'Pionono Especial',
          categoria: '  Evento Navideño  ',
          unidadVenta: 'Caja',
          precioLista: 21000,
          stockMinimo: 2,
        },
        []
      );

      expect(supabaseMock.rpc).toHaveBeenCalledWith(
        'guardar_receta',
        expect.objectContaining({
          p_categoria: 'Evento Navideño',
          p_unidad_venta: 'Caja',
        })
      );
    });
  });
});
