// @vitest-environment happy-dom
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ModalReceta } from '../../src/presentation/components/ModalReceta.tsx';
import { ListaRecetas } from '../../src/presentation/components/ListaRecetas.tsx';
import { MateriaPrima } from '../../src/domain/models/materiaPrima.ts';
import { Producto } from '../../src/domain/models/producto.ts';

const MATERIAS_BASE: MateriaPrima[] = [
  {
    id: 'mp-muzza',
    nombre: 'Muzzarella',
    unidadMedida: 'kg',
    costoUnitario: 6500,
    stockActual: 10,
    stockMinimo: 2,
  },
  {
    id: 'mp-portobellos',
    nombre: 'Portobellos',
    unidadMedida: 'kg',
    costoUnitario: 9000,
    stockActual: 3,
    stockMinimo: 1,
  },
  {
    id: 'mp-cebolla',
    nombre: 'Cebolla',
    unidadMedida: 'kg',
    costoUnitario: 1200,
    stockActual: 15,
    stockMinimo: 3,
  },
  {
    id: 'mp-tapas',
    nombre: 'Tapas de empanada',
    unidadMedida: 'u',
    costoUnitario: 120,
    stockActual: 120,
    stockMinimo: 24,
  },
  {
    id: 'mp-queso-gramos',
    nombre: 'Queso crema',
    unidadMedida: 'g',
    costoUnitario: 8,
    stockActual: 2000,
    stockMinimo: 500,
  },
  {
    id: 'mp-sal',
    nombre: 'Sal fina',
    unidadMedida: 'kg',
    costoUnitario: 1500,
    stockActual: 5,
    stockMinimo: 1,
  },
];

async function seleccionarEnBuscable(
  user: ReturnType<typeof userEvent.setup>,
  labelSelector: RegExp | string,
  nombreOpcion: string
) {
  const trigger = screen.getByLabelText(labelSelector);
  await user.click(trigger);
  const opcion = await screen.findByRole('option', {
    name: new RegExp(nombreOpcion, 'i'),
  });
  await user.click(opcion);
}

describe('ModalReceta (tanda, conversión, categorías abiertas, duplicación) y ListaRecetas', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    window.localStorage.clear();
  });

  it('a) calcula tanda de empanadas (5kg muzza, 1kg portobellos, 5kg cebolla / 5 docenas), aplica para revisar, suma tapas por docena y guarda cantidades exactas', async () => {
    const user = userEvent.setup();
    const onGuardar = vi.fn().mockResolvedValue(undefined);
    const onCerrar = vi.fn();

    render(
      <ModalReceta
        abierto={true}
        materiasPrimas={MATERIAS_BASE}
        gastoFijoPorcion={500}
        onCerrar={onCerrar}
        onGuardar={onGuardar}
      />
    );

    await user.type(screen.getByLabelText(/Nombre del Producto/i), 'Empanadas de Muzza y Portobellos');
    await user.selectOptions(screen.getByLabelText('Categoría'), 'Empanadas');
    await user.selectOptions(screen.getByLabelText('Unidad de Venta'), 'Docena');
    await user.type(screen.getByLabelText(/Precio de venta/i), '18000');

    // Cambiar a modo "Calcular desde tanda"
    await user.click(screen.getByRole('button', { name: 'Calcular desde tanda' }));

    // Rendimiento directo: 5 Docena
    const inputRendimiento = screen.getByLabelText(/¿Cuántas Docena salieron\?/i);
    await user.type(inputRendimiento, '5');

    // Agregar 5 kg de Muzzarella
    await seleccionarEnBuscable(user, 'Insumo de la tanda', 'Muzzarella');
    await user.type(screen.getByLabelText('Cantidad usada'), '5{Enter}');

    // Agregar 1 kg de Portobellos
    await seleccionarEnBuscable(user, 'Insumo de la tanda', 'Portobellos');
    await user.type(screen.getByLabelText('Cantidad usada'), '1');
    await user.click(screen.getByRole('button', { name: 'Sumar insumo a la tanda' }));

    // Agregar 5 kg de Cebolla
    await seleccionarEnBuscable(user, 'Insumo de la tanda', 'Cebolla');
    await user.type(screen.getByLabelText('Cantidad usada'), '5');
    await user.click(screen.getByRole('button', { name: 'Sumar insumo a la tanda' }));

    // Verificar vista previa legible (Portobellos: 1/5 = 0.2 kg (200 g))
    expect(screen.getByText(/0\.2 kg \(200 g\)/)).toBeInTheDocument();
    expect(screen.getByText(/Costo total de la tanda/i)).toBeInTheDocument();

    // Aplicar y revisar receta (no envía el form)
    await user.click(screen.getByRole('button', { name: 'Aplicar y revisar receta' }));
    expect(onGuardar).not.toHaveBeenCalled();

    // Verifica banner de revisión y cambio a modo por 1 Docena
    expect(screen.getByRole('status')).toHaveTextContent(
      'Cantidades calculadas desde tanda de 5 Docena. Revisá los valores o sumá insumos fijos (ej. tapas o bandejas) antes de guardar.'
    );

    // Sumar insumo fijo por unidad: 12 tapas de empanada por docena
    await seleccionarEnBuscable(user, 'Insumo', 'Tapas de empanada');
    await user.type(screen.getByLabelText(/Cantidad en u/i), '12');
    await user.click(screen.getByRole('button', { name: 'Agregar insumo a la receta' }));

    // Guardar receta final
    await user.click(screen.getByRole('button', { name: 'Crear Receta' }));

    await waitFor(() => {
      expect(onGuardar).toHaveBeenCalledTimes(1);
    });

    expect(onGuardar).toHaveBeenCalledWith(
      {
        nombre: 'Empanadas de Muzza y Portobellos',
        categoria: 'Empanadas',
        unidadVenta: 'Docena',
        precioLista: 18000,
        stockMinimo: 5,
        stockActual: 0,
        activo: true,
      },
      [
        { materiaPrimaId: 'mp-muzza', cantidad: 1 },
        { materiaPrimaId: 'mp-portobellos', cantidad: 0.2 },
        { materiaPrimaId: 'mp-cebolla', cantidad: 1 },
        { materiaPrimaId: 'mp-tapas', cantidad: 12 },
      ]
    );
    expect(onCerrar).toHaveBeenCalledTimes(1);
  });

  it('b) calcula rendimiento por piezas para canapés (80 piezas, 24 por Bandeja) con categoría personalizada "Evento Navideño" y unidad Bandeja', async () => {
    const user = userEvent.setup();
    const onGuardar = vi.fn().mockResolvedValue(undefined);

    render(
      <ModalReceta
        abierto={true}
        materiasPrimas={MATERIAS_BASE}
        onCerrar={vi.fn()}
        onGuardar={onGuardar}
      />
    );

    await user.type(screen.getByLabelText(/Nombre del Producto/i), 'Canapés Navideños');

    // Elegir "+ Otra categoría..." y escribir categoría personalizada
    await user.selectOptions(screen.getByLabelText('Categoría'), '__OTRA_CATEGORIA__');
    const inputNuevaCategoria = screen.getByLabelText(/Nueva categoría/i);
    await user.type(inputNuevaCategoria, '  Evento Navideño  ');

    // Unidad de venta Bandeja
    await user.selectOptions(screen.getByLabelText('Unidad de Venta'), 'Bandeja');
    await user.type(screen.getByLabelText(/Precio de venta/i), '22000');

    // Modo tanda -> Por piezas
    await user.click(screen.getByRole('button', { name: 'Calcular desde tanda' }));
    await user.click(screen.getByRole('button', { name: 'Por piezas' }));

    await user.type(screen.getByLabelText(/¿Cuántas piezas salieron\?/i), '80');
    await user.type(screen.getByLabelText(/¿Cuántas piezas trae cada Bandeja\?/i), '24');

    // Verifica rendimiento equivalente visible: 80 ÷ 24 = 3.3333 Bandeja
    expect(screen.getByRole('status')).toHaveTextContent('80 ÷ 24 = 3.3333 Bandeja');

    // Agregar 1 kg de Muzzarella -> 1 / (80/24) = 0.3 kg por Bandeja
    await seleccionarEnBuscable(user, 'Insumo de la tanda', 'Muzzarella');
    await user.type(screen.getByLabelText('Cantidad usada'), '1');
    await user.click(screen.getByRole('button', { name: 'Sumar insumo a la tanda' }));

    await user.click(screen.getByRole('button', { name: 'Aplicar y revisar receta' }));
    await user.click(screen.getByRole('button', { name: 'Crear Receta' }));

    await waitFor(() => {
      expect(onGuardar).toHaveBeenCalledTimes(1);
    });

    expect(onGuardar).toHaveBeenCalledWith(
      expect.objectContaining({
        nombre: 'Canapés Navideños',
        categoria: 'Evento Navideño',
        unidadVenta: 'Bandeja',
        precioLista: 22000,
      }),
      [{ materiaPrimaId: 'mp-muzza', cantidad: 0.3 }]
    );
  });

  it('c) convierte unidades mixtas (250 g en insumo kg y 1.5 kg en insumo g) y muestra alerta de subPrecision < 0.0001', async () => {
    const user = userEvent.setup();
    const onGuardar = vi.fn().mockResolvedValue(undefined);

    render(
      <ModalReceta
        abierto={true}
        materiasPrimas={MATERIAS_BASE}
        onCerrar={vi.fn()}
        onGuardar={onGuardar}
      />
    );

    await user.type(screen.getByLabelText(/Nombre del Producto/i), 'Tarta Mixta');
    await user.type(screen.getByLabelText(/Precio de venta/i), '12000');

    await user.click(screen.getByRole('button', { name: 'Calcular desde tanda' }));
    await user.type(screen.getByLabelText(/¿Cuántas Porción salieron\?/i), '2');

    // 250 g sobre insumo en kg (Muzzarella) -> 0.25 kg / 2 = 0.125 kg por porción
    await seleccionarEnBuscable(user, 'Insumo de la tanda', 'Muzzarella');
    await user.selectOptions(screen.getByLabelText('Unidad usada en tanda'), 'g');
    await user.type(screen.getByLabelText('Cantidad usada'), '250');
    await user.click(screen.getByRole('button', { name: 'Sumar insumo a la tanda' }));

    // 1.5 kg sobre insumo en g (Queso crema) -> 1500 g / 2 = 750 g por porción
    await seleccionarEnBuscable(user, 'Insumo de la tanda', 'Queso crema');
    await user.selectOptions(screen.getByLabelText('Unidad usada en tanda'), 'kg');
    await user.type(screen.getByLabelText('Cantidad usada'), '1.5');
    await user.click(screen.getByRole('button', { name: 'Sumar insumo a la tanda' }));

    // 0.05 g sobre insumo en kg (Sal fina) -> 0.00005 kg / 2 = 0.000025 kg -> subPrecision (< 0.0001)
    await seleccionarEnBuscable(user, 'Insumo de la tanda', 'Sal fina');
    await user.selectOptions(screen.getByLabelText('Unidad usada en tanda'), 'g');
    await user.type(screen.getByLabelText('Cantidad usada'), '0.05');
    await user.click(screen.getByRole('button', { name: 'Sumar insumo a la tanda' }));

    // Alerta explícita de sub-precisión
    const alerta = screen.getByRole('alert');
    expect(alerta).toHaveTextContent(/Sal fina/i);
    expect(alerta).toHaveTextContent(/0\.0001/);

    // Aplicar excluye el ítem con cantidadPorUnidad <= 0 (Sal fina) pero mantiene advertencia en pantalla de revisión
    await user.click(screen.getByRole('button', { name: 'Aplicar y revisar receta' }));
    expect(screen.getByRole('status')).toHaveTextContent(
      'Cantidades calculadas desde tanda de 2 Porción. Revisá los valores o sumá insumos fijos (ej. tapas o bandejas) antes de guardar.'
    );
    const alertaRevision = screen.getByRole('alert');
    expect(alertaRevision).toHaveTextContent(/Sal fina/i);
    expect(alertaRevision).toHaveTextContent(/0\.0001/);

    await user.click(screen.getByRole('button', { name: 'Crear Receta' }));

    await waitFor(() => {
      expect(onGuardar).toHaveBeenCalledTimes(1);
    });

    expect(onGuardar).toHaveBeenCalledWith(
      expect.objectContaining({ nombre: 'Tarta Mixta' }),
      [
        { materiaPrimaId: 'mp-muzza', cantidad: 0.125 },
        { materiaPrimaId: 'mp-queso-gramos', cantidad: 750 },
      ]
    );
  });

  it('c2) rechaza en tanda una cantidad menor a 0.0001 que redondearía a 0 sin insertar fila vacía', async () => {
    const user = userEvent.setup();

    render(
      <ModalReceta
        abierto={true}
        materiasPrimas={MATERIAS_BASE}
        onCerrar={vi.fn()}
        onGuardar={vi.fn().mockResolvedValue(undefined)}
      />
    );

    await user.click(screen.getByRole('button', { name: 'Calcular desde tanda' }));
    await user.type(screen.getByLabelText(/¿Cuántas Porción salieron\?/i), '2');

    await seleccionarEnBuscable(user, 'Insumo de la tanda', 'Muzzarella');
    await user.type(screen.getByLabelText('Cantidad usada'), '0.00001');
    await user.click(screen.getByRole('button', { name: 'Sumar insumo a la tanda' }));

    expect(screen.getByRole('alert')).toHaveTextContent(/0\.0001/);
    expect(screen.queryByText(/Usado en tanda:/i)).not.toBeInTheDocument();
  });

  it('d) permite crear un insumo nuevo en el acto (+ Nuevo insumo) dentro de modo tanda y usarlo inmediatamente', async () => {
    const user = userEvent.setup();
    const nuevoInsumo: MateriaPrima = {
      id: 'mp-hongos-secos',
      nombre: 'Hongos de Pino',
      unidadMedida: 'kg',
      costoUnitario: 18000,
      stockActual: 0,
      stockMinimo: 0,
    };
    const onCrearMateriaPrima = vi.fn().mockResolvedValue(nuevoInsumo);
    const onGuardar = vi.fn().mockResolvedValue(undefined);

    render(
      <ModalReceta
        abierto={true}
        materiasPrimas={MATERIAS_BASE}
        onCrearMateriaPrima={onCrearMateriaPrima}
        onCerrar={vi.fn()}
        onGuardar={onGuardar}
      />
    );

    await user.type(screen.getByLabelText(/Nombre del Producto/i), 'Salsa de Hongos');
    await user.type(screen.getByLabelText(/Precio de venta/i), '9000');

    await user.click(screen.getByRole('button', { name: 'Calcular desde tanda' }));
    await user.type(screen.getByLabelText(/¿Cuántas Porción salieron\?/i), '4');

    // Abrir formulario rápido de insumo
    await user.click(screen.getByRole('button', { name: '+ Nuevo insumo' }));
    const regionRapido = screen.getByRole('region', { name: 'Crear insumo rápido' });

    await user.type(within(regionRapido).getByLabelText(/Nombre del insumo/i), 'Hongos de Pino');
    await user.selectOptions(within(regionRapido).getByLabelText(/Unidad/i), 'kg');
    await user.type(within(regionRapido).getByLabelText(/Costo por kg/i), '18000');
    await user.click(within(regionRapido).getByRole('button', { name: 'Crear y usar' }));

    await waitFor(() => {
      expect(onCrearMateriaPrima).toHaveBeenCalledWith({
        nombre: 'Hongos de Pino',
        unidadMedida: 'kg',
        costoUnitario: 18000,
        stockActual: 0,
        stockMinimo: 0,
      });
    });

    // El nuevo insumo queda auto-seleccionado en el selector de tanda
    expect(screen.getByLabelText('Insumo de la tanda')).toHaveTextContent('Hongos de Pino');

    // Usarlo inmediatamente en la tanda (400 g / 4 porciones = 0.1 kg por porción)
    await user.selectOptions(screen.getByLabelText('Unidad usada en tanda'), 'g');
    await user.type(screen.getByLabelText('Cantidad usada'), '400');
    await user.click(screen.getByRole('button', { name: 'Sumar insumo a la tanda' }));

    await user.click(screen.getByRole('button', { name: 'Aplicar y revisar receta' }));
    await user.click(screen.getByRole('button', { name: 'Crear Receta' }));

    await waitFor(() => {
      expect(onGuardar).toHaveBeenCalledTimes(1);
    });

    expect(onGuardar).toHaveBeenCalledWith(
      expect.objectContaining({ nombre: 'Salsa de Hongos' }),
      [{ materiaPrimaId: 'mp-hongos-secos', cantidad: 0.1 }]
    );
  });

  it('e) duplica receta con escalado rápido × 0.5 y ListaRecetas muestra chips dinámicos y botón Duplicar', async () => {
    const user = userEvent.setup();
    const recetaOriginal: Producto = {
      id: 'prod-emp-doc',
      nombre: 'Empanadas de Carne',
      categoria: 'Evento Navideño',
      unidadVenta: 'Docena',
      precioLista: 16000,
      stockActual: 10,
      stockMinimo: 3,
      activo: true,
      ingredientes: [
        {
          materiaPrimaId: 'mp-muzza',
          nombreMateriaPrima: 'Muzzarella',
          cantidad: 1,
          unidadMedida: 'kg',
          costoUnitario: 6500,
        },
        {
          materiaPrimaId: 'mp-tapas',
          nombreMateriaPrima: 'Tapas de empanada',
          cantidad: 12,
          unidadMedida: 'u',
          costoUnitario: 120,
        },
      ],
    };

    const onDuplicar = vi.fn();
    render(
      <ListaRecetas
        productos={[recetaOriginal]}
        cargando={false}
        error={null}
        onAbrirNuevoModal={vi.fn()}
        onDuplicar={onDuplicar}
      />
    );

    // Chip dinámico para categoría personalizada "Evento Navideño"
    expect(screen.getByRole('button', { name: 'Todas (1)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Evento Navideño (1)' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Pastas Rellenas/i })).not.toBeInTheDocument();

    // Botón Duplicar dispara callback con el producto original
    await user.click(screen.getByRole('button', { name: 'Duplicar receta Empanadas de Carne' }));
    expect(onDuplicar).toHaveBeenCalledWith(recetaOriginal);

    cleanup();

    // Abrir ModalReceta en modo duplicación
    const onGuardar = vi.fn().mockResolvedValue(undefined);
    render(
      <ModalReceta
        abierto={true}
        recetaBaseDuplicar={recetaOriginal}
        categoriasExistentes={['Evento Navideño']}
        materiasPrimas={MATERIAS_BASE}
        onCerrar={vi.fn()}
        onGuardar={onGuardar}
      />
    );

    expect(screen.getByRole('heading', { name: 'Duplicar receta' })).toBeInTheDocument();
    expect(screen.getByLabelText(/Nombre del Producto/i)).toHaveValue(
      'Empanadas de Carne (Copia)'
    );
    expect(screen.getByLabelText('Categoría')).toHaveValue('Evento Navideño');

    // Cambiar a Media Docena y escalar ingredientes × 0.5
    await user.selectOptions(screen.getByLabelText('Unidad de Venta'), 'Media Docena');
    await user.click(screen.getByRole('button', { name: '× 0.5' }));

    // Guardar crea receta nueva (stockActual: 0, sin mutar recetaOriginal)
    await user.click(screen.getByRole('button', { name: 'Crear Receta' }));

    await waitFor(() => {
      expect(onGuardar).toHaveBeenCalledTimes(1);
    });

    expect(onGuardar).toHaveBeenCalledWith(
      {
        nombre: 'Empanadas de Carne (Copia)',
        categoria: 'Evento Navideño',
        unidadVenta: 'Media Docena',
        precioLista: 16000,
        stockMinimo: 3,
        stockActual: 0,
        activo: true,
      },
      [
        { materiaPrimaId: 'mp-muzza', cantidad: 0.5 },
        { materiaPrimaId: 'mp-tapas', cantidad: 6 },
      ]
    );
    // Verifica inmutabilidad de recetaOriginal
    expect(recetaOriginal.ingredientes[0].cantidad).toBe(1);
    expect(recetaOriginal.ingredientes[1].cantidad).toBe(12);
  });

  it('f) persiste una tanda en progreso en el borrador mobile y la restaura tras desmontar y volver a montar', async () => {
    const user = userEvent.setup();

    const { unmount } = render(
      <ModalReceta
        abierto={true}
        materiasPrimas={MATERIAS_BASE}
        onCerrar={vi.fn()}
        onGuardar={vi.fn().mockResolvedValue(undefined)}
      />
    );

    await user.type(screen.getByLabelText(/Nombre del Producto/i), 'Canelones de Verdura');
    await user.selectOptions(screen.getByLabelText('Unidad de Venta'), 'Bandeja');
    await user.click(screen.getByRole('button', { name: 'Calcular desde tanda' }));
    await user.type(screen.getByLabelText(/¿Cuántas Bandeja salieron\?/i), '4');

    await seleccionarEnBuscable(user, 'Insumo de la tanda', 'Muzzarella');
    await user.type(screen.getByLabelText('Cantidad usada'), '2');
    await user.click(screen.getByRole('button', { name: 'Sumar insumo a la tanda' }));

    // Simular cierre/recarga de pestaña mobile (desmontar sin presionar Cancelar)
    unmount();

    // Volver a montar el modal
    render(
      <ModalReceta
        abierto={true}
        materiasPrimas={MATERIAS_BASE}
        onCerrar={vi.fn()}
        onGuardar={vi.fn().mockResolvedValue(undefined)}
      />
    );

    expect(screen.getByText('Borrador restaurado')).toBeInTheDocument();
    expect(screen.getByLabelText(/Nombre del Producto/i)).toHaveValue('Canelones de Verdura');
    expect(screen.getByLabelText('Unidad de Venta')).toHaveValue('Bandeja');
    expect(screen.getByRole('button', { name: 'Calcular desde tanda' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    expect(screen.getByLabelText(/¿Cuántas Bandeja salieron\?/i)).toHaveValue(4);
    expect(screen.getByText(/Usado en tanda: 2 kg/)).toBeInTheDocument();
    expect(screen.getByText(/0\.5 kg \(500 g\)/)).toBeInTheDocument();
  });

  it('g) al duplicar una receta ignora un borrador previo de receta_nuevo en localStorage y precarga recetaBaseDuplicar', () => {
    window.localStorage.setItem(
      'lo_de_caro_borrador_receta_nuevo',
      JSON.stringify({
        datos: {
          nombre: 'Borrador viejo sin terminar',
          categoria: 'Tartas',
          unidadVenta: 'Porcion',
          precioLista: '9999',
          stockMinimo: '1',
          ingredientes: [],
          modoCarga: 'tanda',
        },
        guardadoEn: Date.now(),
      })
    );

    const recetaOriginal: Producto = {
      id: 'prod-orig-dup',
      nombre: 'Sorrentinos de Calabaza',
      categoria: 'Pastas Rellenas',
      unidadVenta: 'Porcion',
      precioLista: 6800,
      stockActual: 12,
      stockMinimo: 4,
      activo: true,
      ingredientes: [
        {
          materiaPrimaId: 'mp-muzza',
          nombreMateriaPrima: 'Muzzarella',
          cantidad: 0.25,
          unidadMedida: 'kg',
          costoUnitario: 6500,
        },
      ],
    };

    render(
      <ModalReceta
        abierto={true}
        recetaBaseDuplicar={recetaOriginal}
        materiasPrimas={MATERIAS_BASE}
        onCerrar={vi.fn()}
        onGuardar={vi.fn().mockResolvedValue(undefined)}
      />
    );

    expect(screen.getByRole('heading', { name: 'Duplicar receta' })).toBeInTheDocument();
    expect(screen.queryByText('Borrador restaurado')).not.toBeInTheDocument();
    expect(screen.getByLabelText(/Nombre del Producto/i)).toHaveValue(
      'Sorrentinos de Calabaza (Copia)'
    );
    expect(screen.getByLabelText('Categoría')).toHaveValue('Pastas Rellenas');
    expect(screen.getByLabelText(/Precio de venta/i)).toHaveValue(6800);
    expect(screen.getByText(/0\.25 kg \(250 g\)/)).toBeInTheDocument();
  });
});
