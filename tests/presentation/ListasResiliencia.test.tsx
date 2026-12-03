// @vitest-environment happy-dom
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ListaVentasCobranzas } from '../../src/presentation/components/ListaVentasCobranzas.tsx';
import { ListaMateriasPrimas } from '../../src/presentation/components/ListaMateriasPrimas.tsx';
import { ListaRecetas } from '../../src/presentation/components/ListaRecetas.tsx';
import { ListaProduccion } from '../../src/presentation/components/ListaProduccion.tsx';
import { Venta, ResumenFinancieroVentas } from '../../src/domain/models/venta.ts';
import { MateriaPrima } from '../../src/domain/models/materiaPrima.ts';
import { Producto } from '../../src/domain/models/producto.ts';
import { LoteProduccion } from '../../src/domain/models/loteProduccion.ts';

const VENTAS_EJEMPLO: Venta[] = [
  {
    id: 'v-1',
    fecha: '2026-11-29',
    clienteId: null,
    nombreCliente: 'Cliente Mostrador',
    total: 12000,
    estadoPago: 'Cobrado',
    metodoPago: 'Efectivo',
    items: [
      {
        productoId: 'p-1',
        nombreProducto: 'Ravioles de Ricotta',
        cantidad: 2,
        precioUnitario: 6000,
        subtotal: 12000,
      },
    ],
  },
  {
    id: 'v-2',
    fecha: '2026-11-30',
    clienteId: null,
    nombreCliente: 'Cliente Mostrador',
    total: 7500,
    estadoPago: 'Cobrado',
    metodoPago: 'Transferencia',
    items: [
      {
        productoId: 'p-2',
        nombreProducto: 'Empanadas de Carne',
        cantidad: 1,
        precioUnitario: 7500,
        subtotal: 7500,
      },
    ],
  },
];

const MATERIAS_EJEMPLO: MateriaPrima[] = [
  {
    id: 'mp-1',
    nombre: 'Harina 0000',
    unidadMedida: 'kg',
    costoUnitario: 1100,
    stockActual: 20,
    stockMinimo: 5,
  },
];

const PRODUCTOS_EJEMPLO: Producto[] = [
  {
    id: 'prod-1',
    nombre: 'Sorrentinos de Calabaza',
    categoria: 'Pastas Rellenas',
    unidadVenta: 'Porcion',
    precioLista: 5400,
    stockActual: 10,
    stockMinimo: 3,
    ingredientes: [],
    activo: true,
  },
];

const LOTES_EJEMPLO: LoteProduccion[] = [
  {
    id: 'lote-1',
    fecha: '2026-11-30',
    productoId: 'prod-1',
    nombreProducto: 'Sorrentinos de Calabaza',
    categoria: 'Pastas Rellenas',
    unidadVenta: 'Porcion',
    cantidadElaborada: 10,
  },
];

describe('Resiliencia de Listas y KPIs', () => {
  afterEach(() => {
    cleanup();
  });

  describe('ListaVentasCobranzas', () => {
    it('renderiza el importe monetario de resumen.totalFacturado en "Total vendido" y no ventas.length', () => {
      const resumen: ResumenFinancieroVentas = {
        totalFacturado: 19500,
        totalCobrado: 19500,
        totalPendiente: 0,
        totalVentas: 2,
        clientesConDeuda: 0,
      };

      render(
        <ListaVentasCobranzas
          ventas={VENTAS_EJEMPLO}
          clientes={[]}
          resumen={resumen}
          cargando={false}
          error={null}
          onAbrirNuevaVenta={vi.fn()}
          onAbrirNuevoCliente={vi.fn()}
          onCobrarDeuda={vi.fn()}
          onAnularVenta={vi.fn()}
          onReintentar={vi.fn()}
        />
      );

      const labelTotalVendido = screen.getByText('Total vendido');
      const tarjetaKpi = labelTotalVendido.closest('div')?.parentElement as HTMLElement;
      expect(tarjetaKpi).toBeTruthy();

      expect(
        within(tarjetaKpi).getByText(`$${(19500).toLocaleString('es-AR')}`)
      ).toBeInTheDocument();
      expect(within(tarjetaKpi).queryByText('$2')).not.toBeInTheDocument();
      expect(within(tarjetaKpi).getByText('2 ventas')).toBeInTheDocument();
    });
  });

  describe('ListaMateriasPrimas', () => {
    it('mantiene la lista visible, muestra "Dinero en insumos" y banner no destructivo con "Reintentar" cuando hay datos y error', async () => {
      const user = userEvent.setup();
      const onReintentar = vi.fn();

      render(
        <ListaMateriasPrimas
          materiasPrimas={MATERIAS_EJEMPLO}
          cargando={false}
          error="No se pudo actualizar el stock"
          onAbrirNuevoModal={vi.fn()}
          onReintentar={onReintentar}
        />
      );

      expect(screen.getByText('Dinero en insumos')).toBeInTheDocument();
      expect(screen.getByText('Harina 0000')).toBeInTheDocument();
      const alerta = screen.getByRole('alert');
      expect(alerta).toHaveTextContent('No se pudo actualizar el stock');

      const botonReintentar = within(alerta).getByRole('button', { name: 'Reintentar' });
      await user.click(botonReintentar);
      expect(onReintentar).toHaveBeenCalledTimes(1);
    });

    it('muestra el estado de error completo cuando no hay materias primas cargadas', () => {
      render(
        <ListaMateriasPrimas
          materiasPrimas={[]}
          cargando={false}
          error="Sin conexión inicial"
          onAbrirNuevoModal={vi.fn()}
          onReintentar={vi.fn()}
        />
      );

      expect(screen.getByText('Error de conexión')).toBeInTheDocument();
      expect(screen.getByRole('alert')).toHaveTextContent('Sin conexión inicial');
      expect(screen.queryByText('Materias Primas')).not.toBeInTheDocument();
    });
  });

  describe('ListaRecetas', () => {
    it('mantiene las recetas montadas y muestra banner con "Reintentar" cuando hay datos y error', async () => {
      const user = userEvent.setup();
      const onReintentar = vi.fn();

      render(
        <ListaRecetas
          productos={PRODUCTOS_EJEMPLO}
          cargando={false}
          error="Error temporal al recargar recetas"
          onAbrirNuevoModal={vi.fn()}
          onReintentar={onReintentar}
        />
      );

      expect(screen.getByText('Sorrentinos de Calabaza')).toBeInTheDocument();
      const alerta = screen.getByRole('alert');
      expect(alerta).toHaveTextContent('Error temporal al recargar recetas');

      await user.click(within(alerta).getByRole('button', { name: 'Reintentar' }));
      expect(onReintentar).toHaveBeenCalledTimes(1);
    });

    it('muestra la pantalla completa de error cuando productos está vacío y hay error', () => {
      render(
        <ListaRecetas
          productos={[]}
          cargando={false}
          error="Fallo crítico de recetas"
          onAbrirNuevoModal={vi.fn()}
          onReintentar={vi.fn()}
        />
      );

      expect(screen.getByText('Error al cargar recetas')).toBeInTheDocument();
      expect(screen.getByRole('alert')).toHaveTextContent('Fallo crítico de recetas');
      expect(screen.queryByText('Recetas')).not.toBeInTheDocument();
    });
  });

  describe('ListaProduccion', () => {
    it('mantiene producción montada y muestra banner con "Reintentar" cuando hay items y error', async () => {
      const user = userEvent.setup();
      const onReintentar = vi.fn();

      render(
        <ListaProduccion
          lotes={LOTES_EJEMPLO}
          productos={PRODUCTOS_EJEMPLO}
          cargando={false}
          error="Error al refrescar historial"
          onAbrirNuevoModal={vi.fn()}
          onReintentar={onReintentar}
        />
      );

      expect(screen.getByText('Sorrentinos de Calabaza')).toBeInTheDocument();
      const alerta = screen.getByRole('alert');
      expect(alerta).toHaveTextContent('Error al refrescar historial');

      await user.click(within(alerta).getByRole('button', { name: 'Reintentar' }));
      expect(onReintentar).toHaveBeenCalledTimes(1);
    });

    it('muestra la pantalla completa de error cuando lotes y productos están vacíos', () => {
      render(
        <ListaProduccion
          lotes={[]}
          productos={[]}
          cargando={false}
          error="Sin datos de producción"
          onAbrirNuevoModal={vi.fn()}
          onReintentar={vi.fn()}
        />
      );

      expect(
        screen.getByText('Error al cargar producción y freezer')
      ).toBeInTheDocument();
      expect(screen.getByRole('alert')).toHaveTextContent('Sin datos de producción');
      expect(screen.queryByText('Producción')).not.toBeInTheDocument();
    });
  });
});
