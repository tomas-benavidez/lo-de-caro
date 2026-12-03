// @vitest-environment happy-dom
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, waitFor, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ModalNuevoGasto } from '../../src/presentation/components/ModalNuevoGasto.tsx';
import { ModalNuevaMateriaPrima } from '../../src/presentation/components/ModalNuevaMateriaPrima.tsx';
import { ModalNuevaVenta } from '../../src/presentation/components/ModalNuevaVenta.tsx';
import { MateriaPrima } from '../../src/domain/models/materiaPrima.ts';
import { Producto } from '../../src/domain/models/producto.ts';
import { Cliente } from '../../src/domain/models/cliente.ts';
import { Venta } from '../../src/domain/models/venta.ts';

const MATERIAS_PRIMAS_BASE: MateriaPrima[] = [
  {
    id: 'mp-1',
    nombre: 'Harina 0000',
    unidadMedida: 'kg',
    costoUnitario: 1200,
    stockActual: 15,
    stockMinimo: 5,
  },
];

const PRODUCTOS_BASE: Producto[] = [
  {
    id: 'prod-1',
    nombre: 'Sorrentinos de Jamón y Queso',
    categoria: 'Pastas Rellenas',
    unidadVenta: 'Porcion',
    precioLista: 5200,
    stockActual: 12,
    stockMinimo: 4,
    ingredientes: [],
    activo: true,
  },
  {
    id: 'prod-2',
    nombre: 'Ñoquis de Papa',
    categoria: 'Pastas Lisas',
    unidadVenta: 'Porcion',
    precioLista: 3800,
    stockActual: 8,
    stockMinimo: 2,
    ingredientes: [],
    activo: true,
  },
];

const CLIENTES_BASE: Cliente[] = [
  {
    id: 'cli-1',
    nombreApellido: 'María González',
    telefono: '1155551234',
    saldoPendiente: 0,
  },
];

describe('Estabilidad de Modales ante re-renders, errores y UX de carga', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    window.localStorage.clear();
  });

  describe('ModalNuevoGasto', () => {
    it('mantiene los datos tipeados ante nuevo onCerrar, actualización de materiasPrimas y error de onGuardar', async () => {
      const user = userEvent.setup();
      const onGuardar = vi.fn().mockRejectedValue(new Error('Error de red al guardar gasto'));
      const onCerrarInicial = vi.fn();

      const { rerender } = render(
        <ModalNuevoGasto
          abierto={true}
          materiasPrimas={MATERIAS_PRIMAS_BASE}
          onCerrar={onCerrarInicial}
          onGuardar={onGuardar}
        />
      );

      const inputConcepto = screen.getByLabelText('Concepto o detalle del gasto');
      const inputMonto = screen.getByLabelText('Monto total del gasto en pesos');
      const inputCantidad = screen.getByLabelText('Cantidad comprada de materia prima');

      await user.clear(inputConcepto);
      await user.type(inputConcepto, 'Compra especial harina molino');
      await user.type(inputMonto, '24000');
      await user.type(inputCantidad, '20');

      // El padre pasa una nueva referencia de onCerrar y una lista actualizada de materiasPrimas
      const materiasActualizadas: MateriaPrima[] = [
        ...MATERIAS_PRIMAS_BASE,
        {
          id: 'mp-2',
          nombre: 'Ricotta',
          unidadMedida: 'kg',
          costoUnitario: 4500,
          stockActual: 4,
          stockMinimo: 2,
        },
      ];

      rerender(
        <ModalNuevoGasto
          abierto={true}
          materiasPrimas={materiasActualizadas}
          onCerrar={vi.fn()}
          onGuardar={onGuardar}
        />
      );

      expect(screen.getByLabelText('Concepto o detalle del gasto')).toHaveValue(
        'Compra especial harina molino'
      );
      expect(screen.getByLabelText('Monto total del gasto en pesos')).toHaveValue(24000);
      expect(screen.getByLabelText('Cantidad comprada de materia prima')).toHaveValue(20);

      // Enviar y fallar: muestra error, reactiva botón y conserva datos
      const botonGuardar = screen.getByRole('button', { name: 'Registrar Gasto' });
      await user.click(botonGuardar);

      await waitFor(() => {
        expect(screen.getByRole('alert')).toHaveTextContent('Error de red al guardar gasto');
      });

      expect(screen.getByRole('button', { name: 'Registrar Gasto' })).toBeEnabled();
      expect(screen.getByLabelText('Concepto o detalle del gasto')).toHaveValue(
        'Compra especial harina molino'
      );
      expect(screen.getByLabelText('Monto total del gasto en pesos')).toHaveValue(24000);
    });
  });

  describe('ModalNuevaMateriaPrima', () => {
    it('conserva los campos ante nuevo onCerrar y ante rechazo de onGuardar', async () => {
      const user = userEvent.setup();
      const onGuardar = vi.fn().mockRejectedValue(new Error('No se pudo actualizar insumo'));

      const { rerender } = render(
        <ModalNuevaMateriaPrima
          abierto={true}
          onCerrar={vi.fn()}
          onGuardar={onGuardar}
        />
      );

      await user.type(screen.getByLabelText(/Nombre del Insumo/i), 'Semolín Fino');
      await user.type(screen.getByLabelText(/Costo por/i), '1850');
      await user.type(screen.getByLabelText(/Stock Inicial/i), '12');

      rerender(
        <ModalNuevaMateriaPrima
          abierto={true}
          onCerrar={vi.fn()}
          onGuardar={onGuardar}
        />
      );

      expect(screen.getByLabelText(/Nombre del Insumo/i)).toHaveValue('Semolín Fino');
      expect(screen.getByLabelText(/Costo por/i)).toHaveValue(1850);
      expect(screen.getByLabelText(/Stock Inicial/i)).toHaveValue(12);

      // Enviar vía submit del formulario (evita bug de stepMismatch decimal en happy-dom)
      const botonGuardar = screen.getByRole('button', { name: 'Guardar Insumo' });
      const formulario = botonGuardar.closest('form');
      expect(formulario).not.toBeNull();
      fireEvent.submit(formulario!);

      await waitFor(() => {
        expect(screen.getByRole('alert')).toHaveTextContent('No se pudo actualizar insumo');
      });

      expect(screen.getByRole('button', { name: 'Guardar Insumo' })).toBeEnabled();
      expect(screen.getByLabelText(/Nombre del Insumo/i)).toHaveValue('Semolín Fino');
      expect(screen.getByLabelText(/Costo por/i)).toHaveValue(1850);
    });
  });

  describe('ModalNuevaVenta', () => {
    it('preserva canasta ante cambios en onCerrar/productos y ante rechazo de onGuardar', async () => {
      const user = userEvent.setup();
      const onGuardar = vi.fn().mockRejectedValue(new Error('Stock bloqueado en servidor'));

      const { rerender } = render(
        <ModalNuevaVenta
          abierto={true}
          clientes={CLIENTES_BASE}
          productos={PRODUCTOS_BASE}
          onCerrar={vi.fn()}
          onGuardar={onGuardar}
        />
      );

      await user.click(screen.getByRole('button', { name: '+ Sumar' }));
      expect(screen.getByText('Productos en el Pedido (1)')).toBeInTheDocument();

      // Re-render con nuevo callback onCerrar y array productos actualizado
      const productosActualizados: Producto[] = [
        ...PRODUCTOS_BASE,
        {
          id: 'prod-3',
          nombre: 'Empanadas de Carne',
          categoria: 'Empanadas',
          unidadVenta: 'Docena',
          precioLista: 9500,
          stockActual: 5,
          stockMinimo: 2,
          ingredientes: [],
          activo: true,
        },
      ];

      rerender(
        <ModalNuevaVenta
          abierto={true}
          clientes={CLIENTES_BASE}
          productos={productosActualizados}
          onCerrar={vi.fn()}
          onGuardar={onGuardar}
        />
      );

      expect(screen.getByText('Productos en el Pedido (1)')).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Confirmar Venta' }));

      await waitFor(() => {
        expect(screen.getByRole('alert')).toHaveTextContent('Stock bloqueado en servidor');
      });

      expect(screen.getByRole('button', { name: 'Confirmar Venta' })).toBeEnabled();
      expect(screen.getByText('Productos en el Pedido (1)')).toBeInTheDocument();
    });

    it('al presionar Enter en cantidad agrega el ítem con cantidad fraccionaria 0.5 sin enviar el formulario', async () => {
      const user = userEvent.setup();
      const onGuardar = vi.fn().mockResolvedValue(undefined);

      render(
        <ModalNuevaVenta
          abierto={true}
          clientes={CLIENTES_BASE}
          productos={PRODUCTOS_BASE}
          onCerrar={vi.fn()}
          onGuardar={onGuardar}
        />
      );

      const inputCantidad = screen.getByLabelText('Cantidad');
      await user.clear(inputCantidad);
      await user.type(inputCantidad, '0.5{Enter}');

      expect(onGuardar).not.toHaveBeenCalled();
      expect(screen.getByText('Productos en el Pedido (1)')).toBeInTheDocument();
      expect(
        screen.getByLabelText('Cantidad para Sorrentinos de Jamón y Queso')
      ).toHaveValue(0.5);
    });

    it('permite vaciar el campo de precio unitario sin forzar 0 mientras se escribe', async () => {
      const user = userEvent.setup();
      const onGuardar = vi.fn().mockResolvedValue(undefined);

      render(
        <ModalNuevaVenta
          abierto={true}
          clientes={CLIENTES_BASE}
          productos={PRODUCTOS_BASE}
          onCerrar={vi.fn()}
          onGuardar={onGuardar}
        />
      );

      await user.click(screen.getByRole('button', { name: '+ Sumar' }));

      const inputPrecio = screen.getByLabelText(
        'Precio unitario para Sorrentinos de Jamón y Queso'
      ) as HTMLInputElement;

      await user.clear(inputPrecio);
      expect(inputPrecio.value).toBe('');

      // Al intentar confirmar con precio vacío debe mostrar error de validación
      await user.click(screen.getByRole('button', { name: 'Confirmar Venta' }));
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Ingresá un precio unitario válido'
      );
      expect(onGuardar).not.toHaveBeenCalled();

      await user.type(inputPrecio, '5500');
      expect(inputPrecio).toHaveValue(5500);
    });

    it('en modo edición (ventaAEditar) precarga los datos y envía la actualización limpiamente', async () => {
      const user = userEvent.setup();
      const onGuardar = vi.fn().mockResolvedValue(undefined);
      const onCerrar = vi.fn();

      const ventaAEditar: Venta = {
        id: 'venta-99',
        fecha: '2026-11-28',
        clienteId: 'cli-1',
        nombreCliente: 'María González',
        total: 10400,
        estadoPago: 'Pendiente',
        metodoPago: 'Efectivo',
        esCuentaCorriente: true,
        items: [
          {
            productoId: 'prod-1',
            nombreProducto: 'Sorrentinos de Jamón y Queso',
            cantidad: 2,
            precioUnitario: 5200,
            subtotal: 10400,
            unidadVenta: 'Porcion',
          },
        ],
      };

      render(
        <ModalNuevaVenta
          abierto={true}
          ventaAEditar={ventaAEditar}
          clientes={CLIENTES_BASE}
          productos={PRODUCTOS_BASE}
          onCerrar={onCerrar}
          onGuardar={onGuardar}
        />
      );

      expect(screen.getByText('Editar Venta de Mostrador')).toBeInTheDocument();
      expect(screen.getByLabelText('Cliente')).toHaveTextContent('María González');
      expect(screen.getByLabelText('Plato del Freezer')).toHaveTextContent(
        'Sorrentinos de Jamón y Queso'
      );
      expect(screen.getByLabelText('Fecha *')).toHaveValue('2026-11-28');
      expect(
        screen.getByLabelText('Cantidad para Sorrentinos de Jamón y Queso')
      ).toHaveValue(2);

      // Cambiar fecha y guardar cambios
      const inputFecha = screen.getByLabelText('Fecha *');
      await user.clear(inputFecha);
      await user.type(inputFecha, '2026-11-29');

      await user.click(screen.getByRole('button', { name: 'Guardar Cambios' }));

      await waitFor(() => {
        expect(onGuardar).toHaveBeenCalledTimes(1);
      });

      expect(onGuardar).toHaveBeenCalledWith({
        fecha: '2026-11-29',
        clienteId: 'cli-1',
        estadoPago: 'Pendiente',
        metodoPago: 'Efectivo',
        items: [
          {
            productoId: 'prod-1',
            cantidad: 2,
            precioUnitario: 5200,
          },
        ],
      });
      expect(onCerrar).toHaveBeenCalledTimes(1);
    });
  });
});
