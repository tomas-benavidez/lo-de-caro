// @vitest-environment happy-dom
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FormularioInsumoRapido } from '../../src/presentation/components/FormularioInsumoRapido.tsx';
import { MateriaPrima } from '../../src/domain/models/materiaPrima.ts';

const MATERIA_CREADA_MOCK: MateriaPrima = {
  id: 'mp-nueva-1',
  nombre: 'Portobellos',
  unidadMedida: 'kg',
  costoUnitario: 12500,
  stockActual: 0,
  stockMinimo: 0,
};

describe('FormularioInsumoRapido', () => {
  afterEach(() => {
    cleanup();
  });

  it('no renderiza una etiqueta <form>, expone region accesible y enfoca el campo nombre al montar', () => {
    const { container } = render(
      <FormularioInsumoRapido
        onCrear={vi.fn()}
        onCreado={vi.fn()}
        onCancelar={vi.fn()}
      />
    );

    expect(container.querySelector('form')).toBeNull();
    expect(screen.getByRole('region', { name: 'Crear insumo rápido' })).toBeInTheDocument();

    const inputNombre = screen.getByLabelText(/Nombre del insumo/i);
    expect(inputNombre).toHaveFocus();

    const selectUnidad = screen.getByLabelText(/Unidad/i);
    expect(selectUnidad).toHaveValue('kg');
    expect(screen.getByLabelText(/Costo por kg/i)).toBeInTheDocument();

    expect(screen.getByRole('button', { name: 'Cancelar' })).toHaveAttribute('type', 'button');
    expect(screen.getByRole('button', { name: 'Crear y usar' })).toHaveAttribute('type', 'button');
  });

  it('valida nombre vacío, nombre duplicado sin distinguir mayúsculas/minúsculas y costo vacío o negativo', async () => {
    const user = userEvent.setup();
    const onCrear = vi.fn();

    render(
      <FormularioInsumoRapido
        onCrear={onCrear}
        onCreado={vi.fn()}
        onCancelar={vi.fn()}
        nombresExistentes={['Harina 0000', 'Muzzarella']}
      />
    );

    const botonCrear = screen.getByRole('button', { name: 'Crear y usar' });
    const inputNombre = screen.getByLabelText(/Nombre del insumo/i);
    const inputCosto = screen.getByLabelText(/Costo por kg/i);

    // 1. Nombre vacío
    await user.click(botonCrear);
    expect(screen.getByRole('alert')).toHaveTextContent(/nombre del insumo es obligatorio/i);
    expect(onCrear).not.toHaveBeenCalled();

    // 2. Nombre duplicado (case-insensitive y con espacios)
    await user.type(inputNombre, '  harina 0000  ');
    await user.type(inputCosto, '1500');
    await user.click(botonCrear);
    expect(screen.getByRole('alert')).toHaveTextContent(/ya existe un insumo/i);
    expect(onCrear).not.toHaveBeenCalled();

    // 3. Costo vacío
    await user.clear(inputNombre);
    await user.type(inputNombre, 'Portobellos');
    await user.clear(inputCosto);
    await user.click(botonCrear);
    expect(screen.getByRole('alert')).toHaveTextContent(/mayor o igual a 0/i);
    expect(onCrear).not.toHaveBeenCalled();

    // 4. Costo negativo
    fireEvent.change(inputCosto, { target: { value: '-100' } });
    await user.click(botonCrear);
    expect(screen.getByRole('alert')).toHaveTextContent(/mayor o igual a 0/i);
    expect(onCrear).not.toHaveBeenCalled();
  });

  it('crea el insumo con stockActual 0 y stockMinimo 0, muestra estado de carga y llama a onCreado', async () => {
    const user = userEvent.setup();
    let resolverPromesa!: (materia: MateriaPrima) => void;
    const onCrear = vi.fn(
      () =>
        new Promise<MateriaPrima>((resolve) => {
          resolverPromesa = resolve;
        })
    );
    const onCreado = vi.fn();

    render(
      <FormularioInsumoRapido
        onCrear={onCrear}
        onCreado={onCreado}
        onCancelar={vi.fn()}
      />
    );

    await user.type(screen.getByLabelText(/Nombre del insumo/i), '  Portobellos  ');
    await user.selectOptions(screen.getByLabelText(/Unidad/i), 'g');
    expect(screen.getByLabelText(/Costo por g/i)).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText(/Unidad/i), 'kg');
    await user.type(screen.getByLabelText(/Costo por kg/i), '12500');

    await user.click(screen.getByRole('button', { name: 'Crear y usar' }));

    expect(screen.getByRole('button', { name: 'Creando...' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeDisabled();

    expect(onCrear).toHaveBeenCalledTimes(1);
    expect(onCrear).toHaveBeenCalledWith({
      nombre: 'Portobellos',
      unidadMedida: 'kg',
      costoUnitario: 12500,
      stockActual: 0,
      stockMinimo: 0,
    });

    resolverPromesa(MATERIA_CREADA_MOCK);

    await waitFor(() => {
      expect(onCreado).toHaveBeenCalledTimes(1);
      expect(onCreado).toHaveBeenCalledWith(MATERIA_CREADA_MOCK);
    });
  });

  it('permite crear con Enter dentro de un formulario padre sin disparar su onSubmit', async () => {
    const user = userEvent.setup();
    const onSubmitPadre = vi.fn((e: React.FormEvent) => e.preventDefault());
    const onCrear = vi.fn().mockResolvedValue(MATERIA_CREADA_MOCK);
    const onCreado = vi.fn();

    render(
      <form onSubmit={onSubmitPadre}>
        <FormularioInsumoRapido
          onCrear={onCrear}
          onCreado={onCreado}
          onCancelar={vi.fn()}
        />
      </form>
    );

    await user.type(screen.getByLabelText(/Nombre del insumo/i), 'Portobellos');
    await user.type(screen.getByLabelText(/Costo por kg/i), '12500{Enter}');

    await waitFor(() => {
      expect(onCrear).toHaveBeenCalledTimes(1);
      expect(onCreado).toHaveBeenCalledWith(MATERIA_CREADA_MOCK);
    });
    expect(onSubmitPadre).not.toHaveBeenCalled();
  });

  it('muestra alerta de error cuando onCrear rechaza la promesa', async () => {
    const user = userEvent.setup();
    const onCrear = vi.fn().mockRejectedValue(new Error('Sin conexión con el servidor'));
    const onCreado = vi.fn();

    render(
      <FormularioInsumoRapido
        onCrear={onCrear}
        onCreado={onCreado}
        onCancelar={vi.fn()}
      />
    );

    await user.type(screen.getByLabelText(/Nombre del insumo/i), 'Cebolla morada');
    await user.type(screen.getByLabelText(/Costo por kg/i), '0');
    await user.click(screen.getByRole('button', { name: 'Crear y usar' }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Sin conexión con el servidor');
    });
    expect(onCreado).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Crear y usar' })).toBeEnabled();
  });

  it('llama a onCancelar al hacer clic en el botón Cancelar', async () => {
    const user = userEvent.setup();
    const onCancelar = vi.fn();

    render(
      <FormularioInsumoRapido
        onCrear={vi.fn()}
        onCreado={vi.fn()}
        onCancelar={onCancelar}
      />
    );

    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(onCancelar).toHaveBeenCalledTimes(1);
  });
});
