import { describe, it, expect } from 'vitest';
import {
  calcularCostoReceta,
  calcularMargenGanancia,
  evaluarEstadoStock,
  clasificarMargen,
  sonUnidadesCompatibles,
  obtenerFactorConversion,
  obtenerUnidadesCompatibles,
  convertirCantidadUnidad,
  calcularRendimientoEfectivo,
  prorratearIngredientesPorTanda,
  escalarIngredientes,
  formatearCantidadLegible,
} from '../../src/domain/services/calculadorCostos.ts';
import {
  RecetaIngredienteItem,
  CATEGORIAS_PRODUCTO_BASE,
  UNIDADES_VENTA,
  formatearUnidadVenta,
  IngredienteTandaInput,
} from '../../src/domain/models/producto.ts';

describe('Servicio de Dominio: Calculador de Costos y Márgenes', () => {
  it('debe calcular correctamente el costo de una receta sumando sus ingredientes', () => {
    const ingredientesTarta: RecetaIngredienteItem[] = [
      {
        materiaPrimaId: '1',
        nombreMateriaPrima: 'Tapa de Tarta',
        cantidad: 1,
        unidadMedida: 'u',
        costoUnitario: 800,
      },
      {
        materiaPrimaId: '2',
        nombreMateriaPrima: 'Atún en lata',
        cantidad: 2,
        unidadMedida: 'u',
        costoUnitario: 1500,
      },
      {
        materiaPrimaId: '3',
        nombreMateriaPrima: 'Cebolla salteada',
        cantidad: 200,
        unidadMedida: 'g',
        costoUnitario: 2.5, // $2.5 por gramo
      },
    ];

    const costoTotal = calcularCostoReceta(ingredientesTarta);
    // 800 + (2 * 1500) + (200 * 2.5) = 800 + 3000 + 500 = 4300
    expect(costoTotal).toBe(4300);
  });

  it('debe retornar 0 si la receta no tiene ingredientes', () => {
    expect(calcularCostoReceta([])).toBe(0);
  });

  it('debe calcular el margen de ganancia en pesos y porcentaje correctamente', () => {
    const precioLista = 12000;
    const costoProduccion = 4300;

    const { margenPesos, margenPorcentaje } = calcularMargenGanancia(
      precioLista,
      costoProduccion
    );

    expect(margenPesos).toBe(7700);
    // (7700 / 12000) * 100 = 64.1666... -> 64.2%
    expect(margenPorcentaje).toBe(64.2);
  });

  it('debe indicar REPONER cuando el stock actual es menor o igual al mínimo', () => {
    expect(evaluarEstadoStock(5, 5)).toBe('REPONER');
    expect(evaluarEstadoStock(3, 5)).toBe('REPONER');
    expect(evaluarEstadoStock(6, 5)).toBe('OK');
  });

  it('debe calcular costo correctamente con unidades kg y l', () => {
    const ingredientes: RecetaIngredienteItem[] = [
      {
        materiaPrimaId: 'm1',
        nombreMateriaPrima: 'Harina 0000',
        cantidad: 0.5, // 0.5 kg
        unidadMedida: 'kg',
        costoUnitario: 1200, // $1200 por kg
      },
      {
        materiaPrimaId: 'm2',
        nombreMateriaPrima: 'Leche entera',
        cantidad: 0.25, // 0.25 l
        unidadMedida: 'l',
        costoUnitario: 1000, // $1000 por litro
      },
    ];

    const costo = calcularCostoReceta(ingredientes);
    // (0.5 * 1200) + (0.25 * 1000) = 600 + 250 = 850
    expect(costo).toBe(850);
  });

  it('debe clasificar los márgenes en SALUDABLE, ADVERTENCIA o PERDIDA', () => {
    // Margen >= 30% -> SALUDABLE
    expect(clasificarMargen(50, 2500)).toBe('SALUDABLE');
    expect(clasificarMargen(30, 1500)).toBe('SALUDABLE');

    // Margen entre 0% y 29.9% -> ADVERTENCIA
    expect(clasificarMargen(25, 1000)).toBe('ADVERTENCIA');
    expect(clasificarMargen(5, 200)).toBe('ADVERTENCIA');

    // Margen negativo -> PERDIDA
    expect(clasificarMargen(-10, -500)).toBe('PERDIDA');
    expect(clasificarMargen(0, -100)).toBe('PERDIDA');

    // Estado NEUTRO cuando no hay precio ni costo cargado
    expect(clasificarMargen(0, 0, 0, 0)).toBe('NEUTRO');
    expect(clasificarMargen(0, 0)).toBe('NEUTRO');

    // Estado SIN_RECETA cuando hay precio de venta pero no hay ingredientes costeaados
    expect(clasificarMargen(100, 9000, 0, 9000)).toBe('SIN_RECETA');

    // Costo sin precio de venta -> PERDIDA
    expect(clasificarMargen(0, -1200, 1200, 0)).toBe('PERDIDA');
  });

  it('debe redondear el costo a 2 decimales ante números con muchos decimales', () => {
    const ingredientes: RecetaIngredienteItem[] = [
      {
        materiaPrimaId: 'm1',
        nombreMateriaPrima: 'Especias',
        cantidad: 0.3333,
        unidadMedida: 'g',
        costoUnitario: 12.3456,
      },
    ];

    const costo = calcularCostoReceta(ingredientes);
    // 0.3333 * 12.3456 = 4.11478848 -> 4.11
    expect(costo).toBe(4.11);
  });

  it('debe calcular margen de ganancia cuando el precio de venta es 0 pero hay costo', () => {
    const { margenPesos, margenPorcentaje } = calcularMargenGanancia(0, 1500);
    expect(margenPesos).toBe(-1500);
    expect(margenPorcentaje).toBe(0);
  });

  it('debe sumar el gasto fijo por porción al costo unitario de elaboración', () => {
    const ingredientes: RecetaIngredienteItem[] = [
      {
        materiaPrimaId: 'm1',
        nombreMateriaPrima: 'Harina',
        cantidad: 0.5,
        unidadMedida: 'kg',
        costoUnitario: 2000,
      },
    ];

    // Costo ingredientes: 1000. Gasto fijo por porción: 500 -> Costo total: 1500
    const costoConGastoFijo = calcularCostoReceta(ingredientes, 500);
    expect(costoConGastoFijo).toBe(1500);

    // Si la receta no tiene ingredientes, debe retornar 0 aún con gasto fijo
    expect(calcularCostoReceta([], 500)).toBe(0);
  });

  it('debe recalcular el estado del margen considerando el gasto fijo por porción', () => {
    // Precio 10.000, Costo ingredientes 7.000 (Margen: 3.000 / 30% -> SALUDABLE)
    expect(clasificarMargen(30, 3000, 7000, 10000, 0)).toBe('SALUDABLE');

    // Con gasto fijo de $500: Costo 7.500 (Margen: 2.500 / 25% -> ADVERTENCIA)
    expect(clasificarMargen(30, 3000, 7000, 10000, 500)).toBe('ADVERTENCIA');

    // Con gasto fijo de $3.500: Costo 10.500 (Margen: -500 -> PERDIDA)
    expect(clasificarMargen(30, 3000, 7000, 10000, 3500)).toBe('PERDIDA');
  });

  describe('Conversión y compatibilidad de unidades', () => {
    it('debe identificar unidades compatibles y retornar factores de conversión exactos', () => {
      expect(sonUnidadesCompatibles('kg', 'g')).toBe(true);
      expect(sonUnidadesCompatibles('g', 'kg')).toBe(true);
      expect(sonUnidadesCompatibles('l', 'ml')).toBe(true);
      expect(sonUnidadesCompatibles('ml', 'l')).toBe(true);
      expect(sonUnidadesCompatibles('u', 'u')).toBe(true);

      expect(obtenerFactorConversion('kg', 'g')).toBe(1000);
      expect(obtenerFactorConversion('g', 'kg')).toBe(0.001);
      expect(obtenerFactorConversion('l', 'ml')).toBe(1000);
      expect(obtenerFactorConversion('ml', 'l')).toBe(0.001);
      expect(obtenerFactorConversion('kg', 'kg')).toBe(1);
    });

    it('debe retornar false y null para familias de unidades incompatibles', () => {
      expect(sonUnidadesCompatibles('g', 'ml')).toBe(false);
      expect(sonUnidadesCompatibles('kg', 'u')).toBe(false);
      expect(sonUnidadesCompatibles('l', 'u')).toBe(false);

      expect(obtenerFactorConversion('g', 'ml')).toBeNull();
      expect(obtenerFactorConversion('kg', 'u')).toBeNull();
      expect(obtenerFactorConversion('u', 'ml')).toBeNull();
    });

    it('debe retornar las unidades compatibles para cada unidad base', () => {
      expect(obtenerUnidadesCompatibles('kg')).toEqual(['kg', 'g']);
      expect(obtenerUnidadesCompatibles('g')).toEqual(['kg', 'g']);
      expect(obtenerUnidadesCompatibles('l')).toEqual(['l', 'ml']);
      expect(obtenerUnidadesCompatibles('ml')).toEqual(['l', 'ml']);
      expect(obtenerUnidadesCompatibles('u')).toEqual(['u']);
    });

    it('debe convertir cantidades entre unidades compatibles redondeando a 4 decimales', () => {
      expect(convertirCantidadUnidad(250, 'g', 'kg')).toBe(0.25);
      expect(convertirCantidadUnidad(1.5, 'kg', 'g')).toBe(1500);
      expect(convertirCantidadUnidad(500, 'ml', 'l')).toBe(0.5);
      expect(convertirCantidadUnidad(0.75, 'l', 'ml')).toBe(750);
      expect(convertirCantidadUnidad(6, 'u', 'u')).toBe(6);
      expect(convertirCantidadUnidad(123.45678, 'g', 'kg')).toBe(0.1235);
    });

    it('debe retornar null al convertir cantidades no finitas, <= 0 o unidades incompatibles', () => {
      expect(convertirCantidadUnidad(0, 'g', 'kg')).toBeNull();
      expect(convertirCantidadUnidad(-10, 'g', 'kg')).toBeNull();
      expect(convertirCantidadUnidad(NaN, 'g', 'kg')).toBeNull();
      expect(convertirCantidadUnidad(Infinity, 'g', 'kg')).toBeNull();
      expect(convertirCantidadUnidad(100, 'g', 'ml')).toBeNull();
      expect(convertirCantidadUnidad(2, 'u', 'kg')).toBeNull();
    });
  });

  describe('Modelos de Producto: categorías base y unidades de venta', () => {
    it('debe exponer las categorías base y unidades de venta extendidas', () => {
      expect(CATEGORIAS_PRODUCTO_BASE).toEqual([
        'Pastas Rellenas',
        'Pastas Lisas',
        'Empanadas',
        'Tartas',
        'Salsas',
        'Especiales / Eventos',
      ]);
      expect(UNIDADES_VENTA).toEqual([
        'Porcion',
        'Docena',
        'Media Docena',
        'Kilo',
        'Unidad',
        'Bandeja',
        'Caja',
      ]);
      expect(formatearUnidadVenta('Porcion')).toBe('Porción');
      expect(formatearUnidadVenta('Docena')).toBe('Docena');
      expect(formatearUnidadVenta('Media Docena')).toBe('Media Docena');
      expect(formatearUnidadVenta('Bandeja')).toBe('Bandeja');
      expect(formatearUnidadVenta('Caja')).toBe('Caja');
    });
  });

  describe('Cálculo de rendimiento efectivo por tanda', () => {
    it('debe retornar la cantidad rendida en modo directo cuando es finita y positiva', () => {
      expect(calcularRendimientoEfectivo('directo', 5)).toBe(5);
      expect(calcularRendimientoEfectivo('directo', 12.5)).toBe(12.5);
    });

    it('debe calcular rendimiento sin redondear en modo porPiezas (80/24 y 66/12)', () => {
      expect(calcularRendimientoEfectivo('porPiezas', 80, 24)).toBeCloseTo(80 / 24, 12);
      expect(calcularRendimientoEfectivo('porPiezas', 66, 12)).toBe(5.5);
    });

    it('debe retornar null ante entradas inválidas en ambos modos', () => {
      expect(calcularRendimientoEfectivo('directo', 0)).toBeNull();
      expect(calcularRendimientoEfectivo('directo', -3)).toBeNull();
      expect(calcularRendimientoEfectivo('directo', NaN)).toBeNull();
      expect(calcularRendimientoEfectivo('directo', Infinity)).toBeNull();
      expect(calcularRendimientoEfectivo('porPiezas', 80)).toBeNull();
      expect(calcularRendimientoEfectivo('porPiezas', 80, 0)).toBeNull();
      expect(calcularRendimientoEfectivo('porPiezas', 80, -12)).toBeNull();
      expect(calcularRendimientoEfectivo('porPiezas', 0, 12)).toBeNull();
      expect(calcularRendimientoEfectivo('porPiezas', 80, Infinity)).toBeNull();
    });
  });

  describe('Prorrateo de ingredientes por tanda', () => {
    it('debe prorratear una tanda de 5 docenas (5kg muzza + 1kg portobellos + 5kg cebolla)', () => {
      const tanda: IngredienteTandaInput[] = [
        { materiaPrimaId: 'mp-muzza', cantidadUsada: 5, unidadCaptura: 'kg', unidadBase: 'kg' },
        { materiaPrimaId: 'mp-portobellos', cantidadUsada: 1000, unidadCaptura: 'g', unidadBase: 'kg' },
        { materiaPrimaId: 'mp-cebolla', cantidadUsada: 5, unidadCaptura: 'kg', unidadBase: 'kg' },
      ];

      const resultado = prorratearIngredientesPorTanda(tanda, 5);

      expect(resultado).toEqual([
        {
          materiaPrimaId: 'mp-muzza',
          cantidadPorUnidad: 1,
          cantidadExacta: 1,
          unidadBase: 'kg',
          subPrecision: false,
        },
        {
          materiaPrimaId: 'mp-portobellos',
          cantidadPorUnidad: 0.2,
          cantidadExacta: 0.2,
          unidadBase: 'kg',
          subPrecision: false,
        },
        {
          materiaPrimaId: 'mp-cebolla',
          cantidadPorUnidad: 1,
          cantidadExacta: 1,
          unidadBase: 'kg',
          subPrecision: false,
        },
      ]);
    });

    it('debe consolidar ingredientes duplicados en unidadBase preservando el primer orden y omitiendo inválidos', () => {
      const tanda: IngredienteTandaInput[] = [
        { materiaPrimaId: 'mp-harina', cantidadUsada: 500, unidadCaptura: 'g', unidadBase: 'kg' },
        { materiaPrimaId: 'mp-invalido-cero', cantidadUsada: 0, unidadCaptura: 'kg', unidadBase: 'kg' },
        { materiaPrimaId: 'mp-incompatible', cantidadUsada: 100, unidadCaptura: 'ml', unidadBase: 'kg' },
        { materiaPrimaId: 'mp-huevos', cantidadUsada: 12, unidadCaptura: 'u', unidadBase: 'u' },
        { materiaPrimaId: 'mp-harina', cantidadUsada: 1.5, unidadCaptura: 'kg', unidadBase: 'kg' },
        { materiaPrimaId: '', cantidadUsada: 1, unidadCaptura: 'kg', unidadBase: 'kg' },
      ];

      const resultado = prorratearIngredientesPorTanda(tanda, 4);

      expect(resultado).toHaveLength(2);
      expect(resultado[0]).toEqual({
        materiaPrimaId: 'mp-harina',
        cantidadPorUnidad: 0.5,
        cantidadExacta: 0.5,
        unidadBase: 'kg',
        subPrecision: false,
      });
      expect(resultado[1]).toEqual({
        materiaPrimaId: 'mp-huevos',
        cantidadPorUnidad: 3,
        cantidadExacta: 3,
        unidadBase: 'u',
        subPrecision: false,
      });
    });

    it('debe marcar subPrecision en true cuando cantidadExacta > 0 pero redondea a 0 (< 0.00005)', () => {
      // 2 g (0.002 kg) divididos en 50 unidades => 0.00004 kg por unidad -> redondea a 0
      const tanda: IngredienteTandaInput[] = [
        { materiaPrimaId: 'mp-nuez-moscada', cantidadUsada: 2, unidadCaptura: 'g', unidadBase: 'kg' },
      ];

      const resultado = prorratearIngredientesPorTanda(tanda, 50);

      expect(resultado).toHaveLength(1);
      expect(resultado[0].cantidadExacta).toBeCloseTo(0.00004, 10);
      expect(resultado[0].cantidadPorUnidad).toBe(0);
      expect(resultado[0].subPrecision).toBe(true);
    });

    it('debe retornar lista vacía si el rendimiento efectivo es inválido o <= 0', () => {
      const tanda: IngredienteTandaInput[] = [
        { materiaPrimaId: 'mp-harina', cantidadUsada: 1, unidadCaptura: 'kg', unidadBase: 'kg' },
      ];

      expect(prorratearIngredientesPorTanda(tanda, 0)).toEqual([]);
      expect(prorratearIngredientesPorTanda(tanda, -2)).toEqual([]);
      expect(prorratearIngredientesPorTanda(tanda, NaN)).toEqual([]);
      expect(prorratearIngredientesPorTanda(tanda, Infinity)).toEqual([]);
    });
  });

  describe('Escalado de ingredientes', () => {
    it('debe escalar las cantidades por el factor indicado (0.5, 0.75) redondeando a 4 decimales sin mutar el original', () => {
      const originales = [
        { materiaPrimaId: 'mp-1', cantidad: 1 },
        { materiaPrimaId: 'mp-2', cantidad: 0.3333 },
      ];

      const mitad = escalarIngredientes(originales, 0.5);
      expect(mitad).toEqual([
        { materiaPrimaId: 'mp-1', cantidad: 0.5 },
        { materiaPrimaId: 'mp-2', cantidad: 0.1667 },
      ]);

      const tresCuartos = escalarIngredientes(originales, 0.75);
      expect(tresCuartos).toEqual([
        { materiaPrimaId: 'mp-1', cantidad: 0.75 },
        { materiaPrimaId: 'mp-2', cantidad: 0.25 },
      ]);

      expect(originales[0].cantidad).toBe(1);
      expect(originales[1].cantidad).toBe(0.3333);
    });

    it('debe retornar una copia superficial sin cambios si el factor es no finito o <= 0', () => {
      const originales = [{ materiaPrimaId: 'mp-1', cantidad: 2 }];

      const copiaCero = escalarIngredientes(originales, 0);
      expect(copiaCero).toEqual(originales);
      expect(copiaCero).not.toBe(originales);
      expect(copiaCero[0]).not.toBe(originales[0]);

      expect(escalarIngredientes(originales, -1)).toEqual(originales);
      expect(escalarIngredientes(originales, NaN)).toEqual(originales);
      expect(escalarIngredientes(originales, Infinity)).toEqual(originales);
    });
  });

  describe('Formato legible de cantidades', () => {
    it('debe formatear cantidades en kg menores a 1 mostrando su equivalente en gramos', () => {
      expect(formatearCantidadLegible(0.2, 'kg')).toBe('0.2 kg (200 g)');
      expect(formatearCantidadLegible(0.0083, 'kg')).toBe('0.0083 kg (8.3 g)');
      expect(formatearCantidadLegible(0.0083333, 'kg')).toBe('0.0083 kg (8.3 g)');
    });

    it('debe formatear cantidades en l menores a 1 mostrando su equivalente en mililitros', () => {
      expect(formatearCantidadLegible(0.25, 'l')).toBe('0.25 l (250 ml)');
      expect(formatearCantidadLegible(0.05, 'l')).toBe('0.05 l (50 ml)');
    });

    it('debe recortar ceros sobrantes y omitir paréntesis para >= 1 kg/l o unidades g/ml/u', () => {
      expect(formatearCantidadLegible(1, 'kg')).toBe('1 kg');
      expect(formatearCantidadLegible(1.5, 'kg')).toBe('1.5 kg');
      expect(formatearCantidadLegible(2.0, 'l')).toBe('2 l');
      expect(formatearCantidadLegible(250, 'g')).toBe('250 g');
      expect(formatearCantidadLegible(500, 'ml')).toBe('500 ml');
      expect(formatearCantidadLegible(3, 'u')).toBe('3 u');
      expect(formatearCantidadLegible(0, 'kg')).toBe('0 kg');
    });
  });
});

