// @vitest-environment happy-dom
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  SelectorBuscable,
  OpcionSelector,
} from '../../src/presentation/components/SelectorBuscable.tsx';

const OPCIONES_PRUEBA: OpcionSelector[] = [
  {
    id: 'op-1',
    etiqueta: 'Sorrentinos de Jamón y Queso',
    detalle: 'En freezer: 12 Porción · $5.200',
    badge: 'Top',
    textoBusqueda: 'pasta rellena clasica',
  },
  {
    id: 'op-2',
    etiqueta: 'Ñoquis de Papa',
    detalle: 'En depósito: 8 Porción · $3.800',
    textoBusqueda: 'apto vegetariano',
  },
  {
    id: 'op-3',
    etiqueta: 'Fideos Sin Gluten',
    detalle: 'Stock: 5 Porción · $4.600',
    textoBusqueda: 'celíaco sin tacc',
  },
];

describe('SelectorBuscable', () => {
  afterEach(() => {
    cleanup();
  });

  it('muestra placeholder cuando no hay selección y la etiqueta cuando hay valor seleccionado', () => {
    const { rerender } = render(
      <SelectorBuscable
        id="selector-prueba"
        opciones={OPCIONES_PRUEBA}
        valor=""
        onChange={vi.fn()}
        placeholder="Elegir plato..."
      />
    );

    const disparador = screen.getByRole('button', { name: 'Elegir plato...' });
    expect(disparador).toHaveAttribute('id', 'selector-prueba');
    expect(disparador).toHaveAttribute('aria-haspopup', 'listbox');
    expect(disparador).toHaveAttribute('aria-expanded', 'false');

    rerender(
      <SelectorBuscable
        id="selector-prueba"
        opciones={OPCIONES_PRUEBA}
        valor="op-2"
        onChange={vi.fn()}
        placeholder="Elegir plato..."
      />
    );

    expect(screen.getByRole('button', { name: 'Ñoquis de Papa' })).toBeInTheDocument();
  });

  it('renderiza filas de 2 líneas (etiqueta y detalle) al abrir el selector', async () => {
    const user = userEvent.setup();

    render(
      <SelectorBuscable
        id="selector-dos-lineas"
        opciones={OPCIONES_PRUEBA}
        valor="op-1"
        onChange={vi.fn()}
      />
    );

    await user.click(screen.getByRole('button', { name: 'Sorrentinos de Jamón y Queso' }));

    const listbox = screen.getByRole('listbox');
    const opciones = within(listbox).getAllByRole('option');
    expect(opciones).toHaveLength(3);

    expect(within(opciones[0]).getByText('Sorrentinos de Jamón y Queso')).toBeInTheDocument();
    expect(within(opciones[0]).getByText('En freezer: 12 Porción · $5.200')).toBeInTheDocument();
    expect(within(opciones[0]).getByText('Top')).toBeInTheDocument();
    expect(opciones[0]).toHaveAttribute('aria-selected', 'true');
  });

  it('filtra sin distinguir acentos por etiqueta, detalle y textoBusqueda, y muestra mensajeVacio', async () => {
    const user = userEvent.setup();

    render(
      <SelectorBuscable
        opciones={OPCIONES_PRUEBA}
        valor=""
        onChange={vi.fn()}
        placeholder="Buscar plato"
        placeholderBusqueda="Filtrar platos..."
        mensajeVacio="No encontramos platos con ese nombre"
      />
    );

    await user.click(screen.getByRole('button', { name: 'Buscar plato' }));
    const inputBusqueda = screen.getByLabelText('Filtrar platos...');
    expect(inputBusqueda).toHaveFocus();

    // Búsqueda sin acento sobre etiqueta con tilde ("Jamón")
    await user.type(inputBusqueda, 'jamon');
    expect(screen.getAllByRole('option')).toHaveLength(1);
    expect(screen.getByRole('option', { name: /Sorrentinos de Jamón y Queso/i })).toBeInTheDocument();

    // Búsqueda sin acento sobre detalle ("depósito")
    await user.clear(inputBusqueda);
    await user.type(inputBusqueda, 'deposito');
    expect(screen.getAllByRole('option')).toHaveLength(1);
    expect(screen.getByRole('option', { name: /Ñoquis de Papa/i })).toBeInTheDocument();

    // Búsqueda sin acento sobre textoBusqueda ("celíaco")
    await user.clear(inputBusqueda);
    await user.type(inputBusqueda, 'celiaco');
    expect(screen.getAllByRole('option')).toHaveLength(1);
    expect(screen.getByRole('option', { name: /Fideos Sin Gluten/i })).toBeInTheDocument();

    // Sin coincidencias muestra mensajeVacio
    await user.clear(inputBusqueda);
    await user.type(inputBusqueda, 'inexistente');
    expect(screen.queryAllByRole('option')).toHaveLength(0);
    expect(screen.getByText('No encontramos platos con ese nombre')).toBeInTheDocument();
  });

  it('soporta navegación por teclado (ArrowDown, ArrowUp, Enter) y Escape sin propagar al modal padre', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const onEscapePadreReact = vi.fn();
    const onEscapeWindow = vi.fn((evento: KeyboardEvent) => {
      if (evento.key === 'Escape') {
        onEscapePadreReact();
      }
    });
    window.addEventListener('keydown', onEscapeWindow);

    try {
      render(
        <div
          onKeyDown={(evento) => {
            if (evento.key === 'Escape') {
              onEscapePadreReact();
            }
          }}
        >
          <SelectorBuscable
            id="selector-teclado"
            opciones={OPCIONES_PRUEBA}
            valor=""
            onChange={onChange}
            placeholder="Seleccionar"
          />
        </div>
      );

      const disparador = screen.getByRole('button', { name: 'Seleccionar' });
      disparador.focus();

      // ArrowDown desde el botón abre el selector en el índice 0 (op-1)
      await user.keyboard('{ArrowDown}');
      expect(screen.getByRole('listbox')).toBeInTheDocument();

      // ArrowDown -> índice 1 (op-2), ArrowDown -> índice 2 (op-3), ArrowUp -> índice 1 (op-2)
      await user.keyboard('{ArrowDown}{ArrowDown}{ArrowUp}');
      await user.keyboard('{Enter}');

      expect(onChange).toHaveBeenCalledTimes(1);
      expect(onChange).toHaveBeenCalledWith('op-2');
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
      expect(disparador).toHaveFocus();

      // Reabrir y presionar Escape: cierra el selector, devuelve foco y NO propaga al padre
      await user.keyboard('{ArrowUp}');
      expect(screen.getByRole('listbox')).toBeInTheDocument();

      await user.keyboard('{Escape}');
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
      expect(disparador).toHaveFocus();
      expect(onEscapePadreReact).not.toHaveBeenCalled();
    } finally {
      window.removeEventListener('keydown', onEscapeWindow);
    }
  });

  it('soporta permitirVacio y etiquetaVacio tanto al renderizar como al filtrar y seleccionar', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    render(
      <SelectorBuscable
        id="selector-cliente"
        opciones={[
          { id: 'cli-1', etiqueta: 'María González', detalle: 'Al día' },
          { id: 'cli-2', etiqueta: 'Carlos Pérez', detalle: 'Debe $1.500' },
        ]}
        valor=""
        onChange={onChange}
        placeholder=""
        permitirVacio
        etiquetaVacio="Venta mostrador (sin cliente)"
        placeholderBusqueda="Buscar cliente..."
      />
    );

    const disparador = screen.getByRole('button', { name: 'Venta mostrador (sin cliente)' });
    await user.click(disparador);

    const opciones = screen.getAllByRole('option');
    expect(opciones).toHaveLength(3);
    expect(opciones[0]).toHaveTextContent('Venta mostrador (sin cliente)');

    const inputBusqueda = screen.getByLabelText('Buscar cliente...');
    await user.type(inputBusqueda, 'mostrador');
    expect(screen.getAllByRole('option')).toHaveLength(1);

    await user.click(screen.getByRole('option', { name: 'Venta mostrador (sin cliente)' }));
    expect(onChange).toHaveBeenCalledWith('');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });
});
