import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  Producto,
  CategoriaProducto,
  CATEGORIAS_PRODUCTO_BASE,
  UnidadVenta,
  UNIDADES_VENTA,
  RecetaIngredienteItem,
  formatearUnidadVenta,
} from '../../domain/models/producto.ts';
import { MateriaPrima, UnidadMedida } from '../../domain/models/materiaPrima.ts';
import {
  NuevoProductoInput,
  NuevoIngredienteRecetaInput,
} from '../../infrastructure/repositories/productoRepositorio.ts';
import { NuevaMateriaPrimaInput } from '../../infrastructure/repositories/materiaPrimaRepositorio.ts';
import {
  calcularCostoReceta,
  calcularMargenGanancia,
  clasificarMargen,
  convertirCantidadUnidad,
  escalarIngredientes,
  formatearCantidadLegible,
  obtenerUnidadesCompatibles,
} from '../../domain/services/calculadorCostos.ts';
import { useBorradorFormulario } from '../hooks/useBorradorFormulario.ts';
import { Boton } from './Boton.tsx';
import { SelectorBuscable, OpcionSelector } from './SelectorBuscable.tsx';
import { FormularioInsumoRapido } from './FormularioInsumoRapido.tsx';
import {
  CalculadoraTandaReceta,
  ESTADO_TANDA_INICIAL,
  EstadoTandaReceta,
} from './CalculadoraTandaReceta.tsx';

export interface ModalRecetaProps {
  abierto: boolean;
  onCerrar: () => void;
  onGuardar: (
    producto: NuevoProductoInput,
    ingredientes: NuevoIngredienteRecetaInput[]
  ) => Promise<void>;
  productoAEditar?: Producto | null;
  recetaBaseDuplicar?: Producto | null;
  categoriasExistentes?: string[];
  materiasPrimas: MateriaPrima[];
  gastoFijoPorcion?: number;
  onCrearMateriaPrima?: (datos: NuevaMateriaPrimaInput) => Promise<MateriaPrima>;
}

type ModoCargaIngredientes = 'unidad' | 'tanda';

interface IngredienteFormItem {
  materiaPrimaId: string;
  cantidad: number;
}

interface BorradorReceta {
  nombre: string;
  categoria: CategoriaProducto;
  usandoCategoriaPersonalizada?: boolean;
  categoriaPersonalizada?: string;
  unidadVenta: UnidadVenta;
  precioLista: string;
  stockMinimo: string;
  ingredientes: IngredienteFormItem[];
  modoCarga?: ModoCargaIngredientes;
  tanda?: EstadoTandaReceta;
  resumenTandaAplicada?: string | null;
  omitidosSubPrecisionTanda?: string[];
}

const VALOR_OTRA_CATEGORIA = '__OTRA_CATEGORIA__';
const FACTORES_ESCALA_RAPIDA = [0.5, 0.75, 1.5] as const;

function formatearMoneda(valor: number): string {
  return new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(valor);
}

function clonarTandaInicial(): EstadoTandaReceta {
  return {
    ...ESTADO_TANDA_INICIAL,
    ingredientes: [],
  };
}

function normalizarEstadoTanda(tanda?: EstadoTandaReceta): EstadoTandaReceta {
  if (!tanda) return clonarTandaInicial();
  return {
    modoRendimiento: tanda.modoRendimiento === 'porPiezas' ? 'porPiezas' : 'directo',
    cantidadRendida: typeof tanda.cantidadRendida === 'string' ? tanda.cantidadRendida : '',
    piezasPorUnidadVenta:
      typeof tanda.piezasPorUnidadVenta === 'string' ? tanda.piezasPorUnidadVenta : '',
    ingredientes: Array.isArray(tanda.ingredientes) ? tanda.ingredientes : [],
  };
}

/**
 * Modal accesible para registrar, duplicar o editar una receta con los 5 estados obligatorios.
 * Incluye selector dinámico de insumos, conversión de unidades, cálculo por tanda y costeo en vivo.
 */
export const ModalReceta: React.FC<ModalRecetaProps> = ({
  abierto,
  onCerrar,
  onGuardar,
  productoAEditar = null,
  recetaBaseDuplicar = null,
  categoriasExistentes = [],
  materiasPrimas,
  gastoFijoPorcion = 0,
  onCrearMateriaPrima,
}) => {
  const [nombre, setNombre] = useState('');
  const [categoria, setCategoria] = useState<CategoriaProducto>('Pastas Rellenas');
  const [usandoCategoriaPersonalizada, setUsandoCategoriaPersonalizada] = useState(false);
  const [categoriaPersonalizada, setCategoriaPersonalizada] = useState('');
  const [unidadVenta, setUnidadVenta] = useState<UnidadVenta>('Porcion');
  const [precioLista, setPrecioLista] = useState('');
  const [stockMinimo, setStockMinimo] = useState('5');
  const [ingredientes, setIngredientes] = useState<IngredienteFormItem[]>([]);

  // Modo de carga de ingredientes y estado persistible de tanda
  const [modoCarga, setModoCarga] = useState<ModoCargaIngredientes>('unidad');
  const [estadoTanda, setEstadoTanda] = useState<EstadoTandaReceta>(clonarTandaInicial);
  const [resumenTandaAplicada, setResumenTandaAplicada] = useState<string | null>(null);
  const [omitidosSubPrecisionTanda, setOmitidosSubPrecisionTanda] = useState<string[]>([]);

  // Estados temporales para la fila de agregar ingrediente en modo normal
  const [materiaSeleccionadaId, setMateriaSeleccionadaId] = useState('');
  const [unidadCapturaIngrediente, setUnidadCapturaIngrediente] = useState<UnidadMedida>('kg');
  const [cantidadIngrediente, setCantidadIngrediente] = useState('');
  const [mostrandoNuevoInsumo, setMostrandoNuevoInsumo] = useState(false);
  const [factorEscalaPersonalizado, setFactorEscalaPersonalizado] = useState('');

  // Insumos creados en vuelo durante esta apertura del modal (resiliencia inmediata)
  const [materiasLocalesCreadas, setMateriasLocalesCreadas] = useState<MateriaPrima[]>([]);

  const [guardando, setGuardando] = useState(false);
  const [errorValidacion, setErrorValidacion] = useState<string | null>(null);
  const [claveInicializada, setClaveInicializada] = useState<string | null>(null);

  const primerInputRef = useRef<HTMLInputElement>(null);
  const inputCategoriaPersonalizadaRef = useRef<HTMLInputElement>(null);
  const inputCantidadNormalRef = useRef<HTMLInputElement>(null);
  const onCerrarRef = useRef(onCerrar);
  const snapshotInicialRef = useRef<string>('');

  const esEdicion = Boolean(productoAEditar);
  const recetaDuplicarActiva = esEdicion ? null : recetaBaseDuplicar;
  const esDuplicacion = Boolean(recetaDuplicarActiva);

  const productoId = productoAEditar?.id ?? null;
  const claveBorrador = `receta_${productoId || 'nuevo'}`;
  const claveInicializacionActual = `${claveBorrador}:${recetaDuplicarActiva?.id ?? ''}`;

  const {
    borradorRestaurado,
    leerBorrador,
    guardarBorrador,
    limpiarBorrador,
    marcarBorradorRestaurado,
  } = useBorradorFormulario<BorradorReceta>(claveBorrador);

  useEffect(() => {
    onCerrarRef.current = onCerrar;
  }, [onCerrar]);

  // Sugerencias de categorías deduplicadas (insensible a mayúsculas)
  const categoriasSugeridas = useMemo<string[]>(() => {
    const vistas = new Set<string>();
    const resultado: string[] = [];
    for (const cat of [...CATEGORIAS_PRODUCTO_BASE, ...categoriasExistentes]) {
      const limpia = cat.trim();
      if (!limpia) continue;
      const clave = limpia.toLowerCase();
      if (!vistas.has(clave)) {
        vistas.add(clave);
        resultado.push(limpia);
      }
    }
    return resultado;
  }, [categoriasExistentes]);

  const resolverEstadoCategoria = useCallback(
    (categoriaObjetivo: string): {
      categoriaSelect: string;
      esPersonalizada: boolean;
      textoPersonalizado: string;
    } => {
      const limpia = categoriaObjetivo.trim();
      const coincidencia = categoriasSugeridas.find(
        (c) => c.toLowerCase() === limpia.toLowerCase()
      );
      if (coincidencia) {
        return {
          categoriaSelect: coincidencia,
          esPersonalizada: false,
          textoPersonalizado: '',
        };
      }
      return {
        categoriaSelect: CATEGORIAS_PRODUCTO_BASE[0],
        esPersonalizada: true,
        textoPersonalizado: limpia,
      };
    },
    [categoriasSugeridas]
  );

  const construirValoresPorDefecto = useCallback((): BorradorReceta => {
    if (productoAEditar) {
      const cat = resolverEstadoCategoria(productoAEditar.categoria);
      return {
        nombre: productoAEditar.nombre,
        categoria: cat.categoriaSelect,
        usandoCategoriaPersonalizada: cat.esPersonalizada,
        categoriaPersonalizada: cat.textoPersonalizado,
        unidadVenta: productoAEditar.unidadVenta,
        precioLista: productoAEditar.precioLista.toString(),
        stockMinimo: productoAEditar.stockMinimo.toString(),
        ingredientes: productoAEditar.ingredientes.map((i) => ({
          materiaPrimaId: i.materiaPrimaId,
          cantidad: i.cantidad,
        })),
        modoCarga: 'unidad',
        tanda: clonarTandaInicial(),
        resumenTandaAplicada: null,
        omitidosSubPrecisionTanda: [],
      };
    }

    if (recetaDuplicarActiva) {
      const cat = resolverEstadoCategoria(recetaDuplicarActiva.categoria);
      return {
        nombre: `${recetaDuplicarActiva.nombre} (Copia)`,
        categoria: cat.categoriaSelect,
        usandoCategoriaPersonalizada: cat.esPersonalizada,
        categoriaPersonalizada: cat.textoPersonalizado,
        unidadVenta: recetaDuplicarActiva.unidadVenta,
        precioLista: recetaDuplicarActiva.precioLista.toString(),
        stockMinimo: recetaDuplicarActiva.stockMinimo.toString(),
        ingredientes: recetaDuplicarActiva.ingredientes.map((i) => ({
          materiaPrimaId: i.materiaPrimaId,
          cantidad: i.cantidad,
        })),
        modoCarga: 'unidad',
        tanda: clonarTandaInicial(),
        resumenTandaAplicada: null,
        omitidosSubPrecisionTanda: [],
      };
    }

    return {
      nombre: '',
      categoria: 'Pastas Rellenas',
      usandoCategoriaPersonalizada: false,
      categoriaPersonalizada: '',
      unidadVenta: 'Porcion',
      precioLista: '',
      stockMinimo: '5',
      ingredientes: [],
      modoCarga: 'unidad',
      tanda: clonarTandaInicial(),
      resumenTandaAplicada: null,
      omitidosSubPrecisionTanda: [],
    };
  }, [productoAEditar, recetaDuplicarActiva, resolverEstadoCategoria]);

  const handleCerrarYLimpiar = () => {
    if (guardando) return;
    limpiarBorrador();
    onCerrarRef.current();
  };

  const handleCerrarYLimpiarRef = useRef(handleCerrarYLimpiar);
  useEffect(() => {
    handleCerrarYLimpiarRef.current = handleCerrarYLimpiar;
  });

  // Inicialización de campos solo al abrir o cambiar de receta objetivo
  useEffect(() => {
    if (!abierto) {
      setClaveInicializada(null);
      setMostrandoNuevoInsumo(false);
      setFactorEscalaPersonalizado('');
      setMateriasLocalesCreadas([]);
      marcarBorradorRestaurado(false);
      return;
    }

    if (claveInicializada === claveInicializacionActual) return;

    const borrador = esDuplicacion ? null : leerBorrador();
    let iniciales: BorradorReceta;
    if (borrador) {
      const esPersonalizada = Boolean(borrador.usandoCategoriaPersonalizada);
      const catResuelta = esPersonalizada
        ? {
            categoriaSelect: borrador.categoria || CATEGORIAS_PRODUCTO_BASE[0],
            esPersonalizada: true,
            textoPersonalizado: borrador.categoriaPersonalizada ?? '',
          }
        : resolverEstadoCategoria(borrador.categoria || CATEGORIAS_PRODUCTO_BASE[0]);

      iniciales = {
        nombre: borrador.nombre ?? '',
        categoria: catResuelta.categoriaSelect,
        usandoCategoriaPersonalizada: catResuelta.esPersonalizada,
        categoriaPersonalizada: catResuelta.textoPersonalizado,
        unidadVenta: borrador.unidadVenta ?? 'Porcion',
        precioLista: borrador.precioLista ?? '',
        stockMinimo: borrador.stockMinimo ?? '5',
        ingredientes: Array.isArray(borrador.ingredientes) ? borrador.ingredientes : [],
        modoCarga: borrador.modoCarga === 'tanda' ? 'tanda' : 'unidad',
        tanda: normalizarEstadoTanda(borrador.tanda),
        resumenTandaAplicada: borrador.resumenTandaAplicada ?? null,
        omitidosSubPrecisionTanda: Array.isArray(borrador.omitidosSubPrecisionTanda)
          ? borrador.omitidosSubPrecisionTanda
          : [],
      };
    } else {
      iniciales = construirValoresPorDefecto();
    }

    setErrorValidacion(null);
    setCantidadIngrediente('');
    setMostrandoNuevoInsumo(false);
    setFactorEscalaPersonalizado('');
    setNombre(iniciales.nombre);
    setCategoria(iniciales.categoria);
    setUsandoCategoriaPersonalizada(Boolean(iniciales.usandoCategoriaPersonalizada));
    setCategoriaPersonalizada(iniciales.categoriaPersonalizada ?? '');
    setUnidadVenta(iniciales.unidadVenta);
    setPrecioLista(iniciales.precioLista);
    setStockMinimo(iniciales.stockMinimo);
    setIngredientes(iniciales.ingredientes);
    setModoCarga(iniciales.modoCarga ?? 'unidad');
    setEstadoTanda(normalizarEstadoTanda(iniciales.tanda));
    setResumenTandaAplicada(iniciales.resumenTandaAplicada ?? null);
    setOmitidosSubPrecisionTanda(iniciales.omitidosSubPrecisionTanda ?? []);
    marcarBorradorRestaurado(Boolean(borrador));
    snapshotInicialRef.current = JSON.stringify(iniciales);
    setClaveInicializada(claveInicializacionActual);

    const timer = setTimeout(() => primerInputRef.current?.focus(), 50);
    return () => clearTimeout(timer);
  }, [
    abierto,
    esDuplicacion,
    claveInicializada,
    claveInicializacionActual,
    leerBorrador,
    marcarBorradorRestaurado,
    construirValoresPorDefecto,
    resolverEstadoCategoria,
  ]);

  // Persistir borrador mientras el usuario edita (incluyendo tanda en progreso)
  useEffect(() => {
    if (!abierto || claveInicializada !== claveInicializacionActual) return;
    const actual: BorradorReceta = {
      nombre,
      categoria,
      usandoCategoriaPersonalizada,
      categoriaPersonalizada,
      unidadVenta,
      precioLista,
      stockMinimo,
      ingredientes,
      modoCarga,
      tanda: estadoTanda,
      resumenTandaAplicada,
      omitidosSubPrecisionTanda,
    };
    if (JSON.stringify(actual) === snapshotInicialRef.current) return;
    guardarBorrador(actual);
  }, [
    abierto,
    claveInicializada,
    claveInicializacionActual,
    nombre,
    categoria,
    usandoCategoriaPersonalizada,
    categoriaPersonalizada,
    unidadVenta,
    precioLista,
    stockMinimo,
    ingredientes,
    modoCarga,
    estadoTanda,
    resumenTandaAplicada,
    omitidosSubPrecisionTanda,
    guardarBorrador,
  ]);

  // Manejo accesible de tecla Escape para cerrar modal
  useEffect(() => {
    if (!abierto) return;
    const manejarKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !guardando) {
        handleCerrarYLimpiarRef.current();
      }
    };
    window.addEventListener('keydown', manejarKeyDown);
    return () => window.removeEventListener('keydown', manejarKeyDown);
  }, [abierto, guardando]);

  const handleDescartarBorrador = () => {
    limpiarBorrador();
    const defaults = construirValoresPorDefecto();
    setNombre(defaults.nombre);
    setCategoria(defaults.categoria);
    setUsandoCategoriaPersonalizada(Boolean(defaults.usandoCategoriaPersonalizada));
    setCategoriaPersonalizada(defaults.categoriaPersonalizada ?? '');
    setUnidadVenta(defaults.unidadVenta);
    setPrecioLista(defaults.precioLista);
    setStockMinimo(defaults.stockMinimo);
    setIngredientes(defaults.ingredientes);
    setModoCarga(defaults.modoCarga ?? 'unidad');
    setEstadoTanda(normalizarEstadoTanda(defaults.tanda));
    setResumenTandaAplicada(defaults.resumenTandaAplicada ?? null);
    setOmitidosSubPrecisionTanda(defaults.omitidosSubPrecisionTanda ?? []);
    setErrorValidacion(null);
    snapshotInicialRef.current = JSON.stringify(defaults);
    primerInputRef.current?.focus();
  };

  // Combinar materias primas del padre con las creadas inline durante esta sesión
  const materiasDisponibles = useMemo<MateriaPrima[]>(() => {
    if (materiasLocalesCreadas.length === 0) return materiasPrimas;
    const idsExistentes = new Set(materiasPrimas.map((m) => m.id));
    const extras = materiasLocalesCreadas.filter((m) => !idsExistentes.has(m.id));
    return extras.length === 0 ? materiasPrimas : [...materiasPrimas, ...extras];
  }, [materiasPrimas, materiasLocalesCreadas]);

  const registrarMateriaLocal = useCallback((nuevaMateria: MateriaPrima) => {
    setMateriasLocalesCreadas((prev) =>
      prev.some((m) => m.id === nuevaMateria.id) ? prev : [...prev, nuevaMateria]
    );
  }, []);

  // Sincronizar insumo seleccionado por defecto cuando llegan las materias primas
  useEffect(() => {
    if (materiasDisponibles.length > 0) {
      const existe = materiasDisponibles.some((m) => m.id === materiaSeleccionadaId);
      if (!existe) {
        const primero = materiasDisponibles[0];
        setMateriaSeleccionadaId(primero.id);
        setUnidadCapturaIngrediente(primero.unidadMedida);
      }
    } else {
      setMateriaSeleccionadaId('');
    }
  }, [materiasDisponibles, materiaSeleccionadaId]);

  // Mapa rápido de materias primas por id para calcular costos
  const mapaMaterias = useMemo(() => {
    const mapa = new Map<string, MateriaPrima>();
    materiasDisponibles.forEach((m) => mapa.set(m.id, m));
    return mapa;
  }, [materiasDisponibles]);

  const nombresExistentesInsumos = useMemo(
    () => materiasDisponibles.map((m) => m.nombre),
    [materiasDisponibles]
  );

  const fuenteIngredientesOriginal = productoAEditar ?? recetaDuplicarActiva;

  // Lista de ingredientes enriquecida para cálculo
  const ingredientesEnriquecidos: RecetaIngredienteItem[] = useMemo(() => {
    return ingredientes.map((item) => {
      const materia = mapaMaterias.get(item.materiaPrimaId);
      const original = fuenteIngredientesOriginal?.ingredientes.find(
        (i) => i.materiaPrimaId === item.materiaPrimaId
      );
      return {
        materiaPrimaId: item.materiaPrimaId,
        nombreMateriaPrima: materia?.nombre || original?.nombreMateriaPrima || 'Insumo',
        cantidad: item.cantidad,
        unidadMedida: materia?.unidadMedida || original?.unidadMedida || 'u',
        costoUnitario: materia?.costoUnitario ?? original?.costoUnitario ?? 0,
      };
    });
  }, [ingredientes, mapaMaterias, fuenteIngredientesOriginal]);

  // Cálculo en vivo de costos y margen
  const costoTotal = useMemo(
    () => calcularCostoReceta(ingredientesEnriquecidos, gastoFijoPorcion),
    [ingredientesEnriquecidos, gastoFijoPorcion]
  );

  const precioNumero = parseFloat(precioLista) || 0;
  const { margenPesos, margenPorcentaje } = useMemo(
    () => calcularMargenGanancia(precioNumero, costoTotal),
    [precioNumero, costoTotal]
  );

  const estadoMargen = useMemo(
    () => clasificarMargen(margenPorcentaje, margenPesos, costoTotal, precioNumero),
    [margenPorcentaje, margenPesos, costoTotal, precioNumero]
  );

  const materiaSeleccionada = mapaMaterias.get(materiaSeleccionadaId);
  const unidadesCompatiblesIngrediente = useMemo<UnidadMedida[]>(() => {
    if (!materiaSeleccionada) return ['u'];
    return obtenerUnidadesCompatibles(materiaSeleccionada.unidadMedida);
  }, [materiaSeleccionada]);

  const unidadCapturaEfectiva: UnidadMedida = unidadesCompatiblesIngrediente.includes(
    unidadCapturaIngrediente
  )
    ? unidadCapturaIngrediente
    : unidadesCompatiblesIngrediente[0];

  const unidadVentaLegible = formatearUnidadVenta(unidadVenta);

  // Guía de texto y placeholder dinámico según la unidad de captura elegida
  const placeholderCantidad = useMemo(() => {
    switch (unidadCapturaEfectiva) {
      case 'kg':
        return 'ej. 0.3 (para 300 g)';
      case 'g':
        return 'ej. 250';
      case 'l':
        return 'ej. 0.25 (para 250 ml)';
      case 'ml':
        return 'ej. 200';
      case 'u':
        return 'ej. 2';
      default:
        return '0.00';
    }
  }, [unidadCapturaEfectiva]);

  const opcionesInsumos = useMemo<OpcionSelector[]>(
    () =>
      materiasDisponibles.map((m) => ({
        id: m.id,
        etiqueta: m.nombre,
        detalle: `${m.unidadMedida} · ${formatearMoneda(m.costoUnitario)}/${m.unidadMedida}`,
      })),
    [materiasDisponibles]
  );

  if (!abierto) return null;

  const handleSeleccionarMateriaNormal = (nuevoId: string) => {
    setMateriaSeleccionadaId(nuevoId);
    const materia = mapaMaterias.get(nuevoId);
    if (materia) {
      setUnidadCapturaIngrediente(materia.unidadMedida);
    }
    setErrorValidacion(null);
  };

  const handleAgregarIngrediente = () => {
    setErrorValidacion(null);
    if (!materiaSeleccionadaId || !materiaSeleccionada) {
      setErrorValidacion('Seleccioná un ingrediente para agregar.');
      return;
    }

    const cant = parseFloat(cantidadIngrediente);
    if (!Number.isFinite(cant) || cant <= 0) {
      setErrorValidacion('La cantidad del ingrediente debe ser mayor a 0.');
      return;
    }

    const cantidadConvertida = convertirCantidadUnidad(
      cant,
      unidadCapturaEfectiva,
      materiaSeleccionada.unidadMedida
    );
    if (cantidadConvertida === null || cantidadConvertida <= 0) {
      setErrorValidacion(
        `La cantidad convertida a ${materiaSeleccionada.unidadMedida} es menor al mínimo permitido (0.0001).`
      );
      return;
    }

    // Si ya existe en la lista, sumar redondeando a 4 decimales
    const existenteIndex = ingredientes.findIndex(
      (i) => i.materiaPrimaId === materiaSeleccionadaId
    );

    if (existenteIndex >= 0) {
      const actualizados = [...ingredientes];
      actualizados[existenteIndex] = {
        materiaPrimaId: materiaSeleccionadaId,
        cantidad:
          Math.round((actualizados[existenteIndex].cantidad + cantidadConvertida) * 10000) /
          10000,
      };
      setIngredientes(actualizados);
    } else {
      setIngredientes([
        ...ingredientes,
        { materiaPrimaId: materiaSeleccionadaId, cantidad: cantidadConvertida },
      ]);
    }

    setCantidadIngrediente('');
  };

  const handleQuitarIngrediente = (materiaPrimaId: string) => {
    setIngredientes(ingredientes.filter((i) => i.materiaPrimaId !== materiaPrimaId));
  };

  const handleAplicarEscala = (factor: number) => {
    setErrorValidacion(null);
    if (!Number.isFinite(factor) || factor <= 0) {
      setErrorValidacion('El factor de escala debe ser un número mayor a 0.');
      return;
    }
    const escalados = escalarIngredientes(ingredientes, factor);
    const validos = escalados.filter((item) => item.cantidad > 0);
    if (validos.length === 0) {
      setErrorValidacion('Al escalar por ese factor todas las cantidades quedaron en 0.');
      return;
    }
    setIngredientes(validos);
  };

  const handleAplicarEscalaPersonalizada = () => {
    const factor = parseFloat(factorEscalaPersonalizado);
    if (!Number.isFinite(factor) || factor <= 0) {
      setErrorValidacion('Ingresá un factor de escala mayor a 0 (ej. 0.5 o 2).');
      return;
    }
    handleAplicarEscala(factor);
    setFactorEscalaPersonalizado('');
  };

  const handleAplicarDesdeTanda = (
    ingredientesProrrateados: { materiaPrimaId: string; cantidad: number }[],
    resumenTanda: string,
    omitidosSubPrecision: string[] = []
  ) => {
    setErrorValidacion(null);
    setIngredientes(ingredientesProrrateados);
    setResumenTandaAplicada(resumenTanda);
    setOmitidosSubPrecisionTanda(omitidosSubPrecision);
    setModoCarga('unidad');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorValidacion(null);

    const nombreLimpio = nombre.trim();
    if (!nombreLimpio) {
      setErrorValidacion('El nombre del producto es obligatorio.');
      primerInputRef.current?.focus();
      return;
    }

    const categoriaFinal = (
      usandoCategoriaPersonalizada ? categoriaPersonalizada : categoria
    ).trim();
    if (!categoriaFinal) {
      setErrorValidacion('La categoría del producto es obligatoria.');
      inputCategoriaPersonalizadaRef.current?.focus();
      return;
    }

    const precio = parseFloat(precioLista);
    if (isNaN(precio) || precio < 0) {
      setErrorValidacion('El precio de venta debe ser un número mayor o igual a 0.');
      return;
    }

    const stockMin = parseFloat(stockMinimo);
    if (isNaN(stockMin) || stockMin < 0) {
      setErrorValidacion('El stock mínimo de freezer no puede ser negativo.');
      return;
    }

    if (ingredientes.length === 0) {
      setErrorValidacion('La receta debe tener al menos 1 ingrediente.');
      return;
    }

    setGuardando(true);
    try {
      await onGuardar(
        {
          nombre: nombreLimpio,
          categoria: categoriaFinal,
          unidadVenta,
          precioLista: precio,
          stockMinimo: stockMin,
          stockActual: productoAEditar ? productoAEditar.stockActual : 0,
          activo: true,
        },
        ingredientes.map((i) => ({
          materiaPrimaId: i.materiaPrimaId,
          cantidad: i.cantidad,
        }))
      );
      limpiarBorrador();
      onCerrarRef.current();
    } catch (err) {
      const mensaje = err instanceof Error ? err.message : 'Error al guardar la receta.';
      setErrorValidacion(mensaje);
    } finally {
      setGuardando(false);
    }
  };

  const estiloInput =
    'w-full px-3.5 py-2.5 text-sm rounded-xl bg-white dark:bg-[#1A1715] text-stone-900 dark:text-[#F5F2E4] border border-stone-300 dark:border-[#4A413B] ' +
    'placeholder-stone-400 dark:placeholder-stone-500 transition-colors duration-150 ' +
    'hover:border-stone-400 dark:hover:border-[#63574F] active:border-marca-canela dark:active:border-marca-canelaClaro ' +
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro focus-visible:border-marca-canela dark:focus-visible:border-marca-canelaClaro ' +
    'disabled:opacity-50 disabled:bg-stone-100 dark:disabled:bg-[#151210] disabled:text-stone-400 dark:disabled:text-stone-600 disabled:border-stone-200 dark:disabled:border-[#2E2824] disabled:cursor-not-allowed';

  const tituloModal = esEdicion
    ? 'Editar receta'
    : esDuplicacion
    ? 'Duplicar receta'
    : 'Nueva receta';

  return (
    <div
      className="fixed inset-0 z-50 bg-stone-900/60 dark:bg-black/75 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-receta-titulo"
      onClick={(e) => {
        if (e.target === e.currentTarget && !guardando) handleCerrarYLimpiar();
      }}
    >
      <div
        className="relative bg-white dark:bg-[#24201D] rounded-2xl shadow-2xl border border-stone-300 dark:border-[#3A332E] overflow-hidden w-full max-w-lg my-auto max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Franja superior con acento en gradiente de marca */}
        <div className="h-1 w-full bg-gradient-to-r from-marca-tomate via-marca-canela to-marca-otono shrink-0" />

        {/* Encabezado */}
        <div className="px-5 py-3.5 border-b border-stone-200 dark:border-[#3A332E] flex items-center justify-between gap-3 bg-stone-50 dark:bg-[#1E1A17] shrink-0">
          <h2
            id="modal-receta-titulo"
            className="font-titular font-bold text-stone-900 dark:text-[#F5F2E4] text-lg sm:text-xl leading-tight"
          >
            {tituloModal}
          </h2>

          <button
            type="button"
            onClick={handleCerrarYLimpiar}
            disabled={guardando}
            aria-label="Cerrar modal"
            className="min-w-[40px] min-h-[40px] shrink-0 flex items-center justify-center rounded-xl text-stone-600 dark:text-[#B8AFA6] hover:text-stone-900 dark:hover:text-[#F5F2E4] hover:bg-stone-200/70 dark:hover:bg-[#2F2A26] active:bg-stone-300/70 dark:active:bg-[#3A332E] active:scale-95 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro disabled:opacity-50 disabled:pointer-events-none"
          >
            <span className="text-xl leading-none font-bold" aria-hidden="true">
              &times;
            </span>
          </button>
        </div>

        {/* Formulario */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
          {borradorRestaurado && (
            <div className="flex items-center justify-between gap-2 px-3 py-2 bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700/60 rounded-xl text-xs text-amber-900 dark:text-amber-200">
              <span className="font-medium">Borrador restaurado</span>
              <button
                type="button"
                onClick={handleDescartarBorrador}
                disabled={guardando}
                className="px-2.5 py-1 rounded-lg font-semibold text-marca-tomate dark:text-marca-tomateClaro bg-white dark:bg-[#24201D] border border-marca-tomate/30 dark:border-marca-tomateClaro/40 hover:bg-red-50 dark:hover:bg-red-950/40 active:bg-red-100 dark:active:bg-red-950/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-tomate dark:focus-visible:ring-marca-tomateClaro disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                Descartar
              </button>
            </div>
          )}

          {errorValidacion && (
            <div
              role="alert"
              className="p-3 bg-red-50 dark:bg-red-950/40 border border-marca-tomate/40 dark:border-marca-tomateClaro/40 rounded-xl text-xs font-semibold text-marca-tomate dark:text-red-200"
            >
              {errorValidacion}
            </div>
          )}

          {/* Datos comerciales principales */}
          <div className="space-y-3">
            <div>
              <label
                htmlFor="nombre-producto"
                className="block text-xs font-semibold text-stone-800 dark:text-[#E7E0D6] mb-1"
              >
                Nombre del Producto *
              </label>
              <input
                ref={primerInputRef}
                id="nombre-producto"
                type="text"
                required
                disabled={guardando}
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') e.preventDefault();
                }}
                placeholder="ej. Raviolones de Osobuco, Tarta de Atún"
                className={estiloInput}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="min-w-0">
                <label
                  htmlFor="categoria-producto"
                  className="block text-xs font-semibold text-stone-800 dark:text-[#E7E0D6] mb-1"
                >
                  Categoría
                </label>
                <select
                  id="categoria-producto"
                  disabled={guardando}
                  value={usandoCategoriaPersonalizada ? VALOR_OTRA_CATEGORIA : categoria}
                  onChange={(e) => {
                    const valor = e.target.value;
                    if (valor === VALOR_OTRA_CATEGORIA) {
                      setUsandoCategoriaPersonalizada(true);
                      setTimeout(() => inputCategoriaPersonalizadaRef.current?.focus(), 0);
                    } else {
                      setUsandoCategoriaPersonalizada(false);
                      setCategoriaPersonalizada('');
                      setCategoria(valor);
                    }
                  }}
                  className={estiloInput}
                >
                  {categoriasSugeridas.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                  <option value={VALOR_OTRA_CATEGORIA}>+ Otra categoría...</option>
                </select>
              </div>

              <div className="min-w-0">
                <label
                  htmlFor="unidad-venta"
                  className="block text-xs font-semibold text-stone-800 dark:text-[#E7E0D6] mb-1"
                >
                  Unidad de Venta
                </label>
                <select
                  id="unidad-venta"
                  disabled={guardando}
                  value={unidadVenta}
                  onChange={(e) => setUnidadVenta(e.target.value as UnidadVenta)}
                  className={estiloInput}
                >
                  {UNIDADES_VENTA.map((u) => (
                    <option key={u} value={u}>
                      {formatearUnidadVenta(u)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {usandoCategoriaPersonalizada && (
              <div>
                <label
                  htmlFor="categoria-personalizada"
                  className="block text-xs font-semibold text-stone-800 dark:text-[#E7E0D6] mb-1"
                >
                  Nueva categoría *
                </label>
                <input
                  ref={inputCategoriaPersonalizadaRef}
                  id="categoria-personalizada"
                  type="text"
                  required
                  maxLength={50}
                  disabled={guardando}
                  value={categoriaPersonalizada}
                  onChange={(e) => setCategoriaPersonalizada(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') e.preventDefault();
                  }}
                  placeholder="ej. Evento Navideño, Postres"
                  className={estiloInput}
                />
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div className="min-w-0">
                <label
                  htmlFor="precio-lista"
                  className="block text-xs font-semibold text-stone-800 dark:text-[#E7E0D6] mb-1"
                >
                  Precio de venta ($) *
                </label>
                <input
                  id="precio-lista"
                  type="number"
                  step="any"
                  min="0"
                  required
                  disabled={guardando}
                  value={precioLista}
                  onChange={(e) => setPrecioLista(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') e.preventDefault();
                  }}
                  placeholder="ej. 7500"
                  className={estiloInput}
                />
              </div>

              <div className="min-w-0">
                <label
                  htmlFor="stock-minimo"
                  className="block text-xs font-semibold text-stone-800 dark:text-[#E7E0D6] mb-1"
                >
                  Stock Mín. Freezer
                </label>
                <input
                  id="stock-minimo"
                  type="number"
                  step="any"
                  min="0"
                  disabled={guardando}
                  value={stockMinimo}
                  onChange={(e) => setStockMinimo(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') e.preventDefault();
                  }}
                  placeholder="ej. 5"
                  className={estiloInput}
                />
              </div>
            </div>
          </div>

          <hr className="border-stone-200 dark:border-[#3A332E]" />

          {/* Selector de modo de carga de ingredientes */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-bold text-stone-900 dark:text-[#F5F2E4] uppercase tracking-wider">
                Ingredientes de la receta (para 1 {unidadVentaLegible})
              </h4>
              <span className="text-xs text-stone-600 dark:text-[#B8AFA6]">
                {ingredientes.length} {ingredientes.length === 1 ? 'insumo' : 'insumos'}
              </span>
            </div>

            <div
              role="group"
              aria-label="Modo de carga de ingredientes"
              className="grid grid-cols-2 rounded-xl bg-stone-100 dark:bg-[#181513] p-1 gap-1 border border-stone-200 dark:border-[#3A332E]"
            >
              <button
                type="button"
                disabled={guardando}
                aria-pressed={modoCarga === 'unidad'}
                onClick={() => setModoCarga('unidad')}
                className={`px-3 py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro disabled:opacity-50 disabled:cursor-not-allowed ${
                  modoCarga === 'unidad'
                    ? 'bg-white dark:bg-[#2E2925] text-stone-900 dark:text-[#F5F2E4] shadow-sm hover:bg-stone-50 dark:hover:bg-[#36302B] active:scale-[0.98]'
                    : 'text-stone-700 dark:text-[#B8AFA6] hover:text-stone-900 dark:hover:text-[#F5F2E4] hover:bg-stone-200/60 dark:hover:bg-[#24201D] active:bg-stone-200 dark:active:bg-[#2E2925]'
                }`}
              >
                Por 1 {unidadVentaLegible}
              </button>
              <button
                type="button"
                disabled={guardando}
                aria-pressed={modoCarga === 'tanda'}
                onClick={() => setModoCarga('tanda')}
                className={`px-3 py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro disabled:opacity-50 disabled:cursor-not-allowed ${
                  modoCarga === 'tanda'
                    ? 'bg-white dark:bg-[#2E2925] text-stone-900 dark:text-[#F5F2E4] shadow-sm hover:bg-stone-50 dark:hover:bg-[#36302B] active:scale-[0.98]'
                    : 'text-stone-700 dark:text-[#B8AFA6] hover:text-stone-900 dark:hover:text-[#F5F2E4] hover:bg-stone-200/60 dark:hover:bg-[#24201D] active:bg-stone-200 dark:active:bg-[#2E2925]'
                }`}
              >
                Calcular desde tanda
              </button>
            </div>

            {modoCarga === 'tanda' ? (
              <CalculadoraTandaReceta
                estado={estadoTanda}
                onChange={setEstadoTanda}
                unidadVenta={unidadVenta}
                materiasPrimas={materiasDisponibles}
                gastoFijoPorcion={gastoFijoPorcion}
                deshabilitado={guardando}
                onCrearMateriaPrima={onCrearMateriaPrima}
                onMateriaCreada={registrarMateriaLocal}
                onAplicar={handleAplicarDesdeTanda}
              />
            ) : (
              <div className="space-y-3">
                {resumenTandaAplicada && (
                  <div
                    role="status"
                    className="p-3 bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-300 dark:border-emerald-700/60 rounded-xl text-xs text-emerald-950 dark:text-emerald-200 font-medium"
                  >
                    Cantidades calculadas desde tanda de {resumenTandaAplicada}. Revisá los
                    valores o sumá insumos fijos (ej. tapas o bandejas) antes de guardar.
                  </div>
                )}

                {omitidosSubPrecisionTanda.length > 0 && (
                  <div
                    role="alert"
                    className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-400/70 dark:border-amber-600/60 rounded-xl text-xs text-amber-950 dark:text-amber-200 font-medium"
                  >
                    Se omitieron al aplicar por quedar por debajo de 0.0001 por 1{' '}
                    {unidadVentaLegible}:{' '}
                    <strong>{omitidosSubPrecisionTanda.join(', ')}</strong>. Podés volver a
                    la tanda y cargarlos en una unidad más chica (g o ml) o sumarlos
                    manualmente.
                  </div>
                )}

                {/* Fila para agregar ingrediente en modo normal */}
                <div className="p-3 bg-stone-50 dark:bg-[#1E1A17] rounded-xl border border-stone-200 dark:border-[#3A332E] space-y-2.5">
                  {onCrearMateriaPrima && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-stone-700 dark:text-[#D5CCC3]">
                        Sumar insumo por 1 {unidadVentaLegible}
                      </span>
                      <button
                        type="button"
                        disabled={guardando}
                        onClick={() => {
                          setErrorValidacion(null);
                          setMostrandoNuevoInsumo((prev) => !prev);
                        }}
                        aria-expanded={mostrandoNuevoInsumo}
                        className="px-2.5 py-1 text-xs font-semibold rounded-lg text-marca-canela dark:text-marca-canelaClaro bg-white dark:bg-[#24201D] border border-marca-canela/40 dark:border-marca-canelaClaro/40 hover:bg-marca-canela/10 dark:hover:bg-marca-canelaClaro/15 active:bg-marca-canela/20 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro disabled:opacity-50 disabled:cursor-not-allowed transition-all cursor-pointer"
                      >
                        {mostrandoNuevoInsumo ? 'Cerrar nuevo insumo' : '+ Nuevo insumo'}
                      </button>
                    </div>
                  )}

                  {mostrandoNuevoInsumo && onCrearMateriaPrima && (
                    <FormularioInsumoRapido
                      onCrear={onCrearMateriaPrima}
                      onCreado={(nuevaMateria) => {
                        registrarMateriaLocal(nuevaMateria);
                        setMateriaSeleccionadaId(nuevaMateria.id);
                        setUnidadCapturaIngrediente(nuevaMateria.unidadMedida);
                        setMostrandoNuevoInsumo(false);
                        setErrorValidacion(null);
                        setTimeout(() => inputCantidadNormalRef.current?.focus(), 0);
                      }}
                      onCancelar={() => setMostrandoNuevoInsumo(false)}
                      deshabilitado={guardando}
                      nombresExistentes={nombresExistentesInsumos}
                    />
                  )}

                  {materiasDisponibles.length === 0 ? (
                    <p className="text-xs text-stone-600 dark:text-[#B8AFA6] bg-white dark:bg-[#1A1715] p-3 rounded-xl border border-stone-200 dark:border-[#3A332E]">
                      No hay insumos cargados.{' '}
                      {onCrearMateriaPrima
                        ? 'Usá "+ Nuevo insumo" para crear uno ahora mismo.'
                        : 'Primero agregá uno en la solapa Insumos.'}
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-end">
                      <div className="min-w-0">
                        <label
                          htmlFor="select-materia"
                          className="block text-[11px] font-semibold text-stone-700 dark:text-[#D5CCC3] mb-1"
                        >
                          Insumo
                        </label>
                        <SelectorBuscable
                          id="select-materia"
                          opciones={opcionesInsumos}
                          valor={materiaSeleccionadaId}
                          onChange={handleSeleccionarMateriaNormal}
                          disabled={guardando}
                          tituloMovil="Elegir insumo"
                          placeholderBusqueda="Buscar insumo..."
                        />
                      </div>

                      <div className="min-w-0">
                        <label
                          htmlFor="cantidad-ingrediente"
                          className="block text-[11px] font-semibold text-stone-700 dark:text-[#D5CCC3] mb-1"
                        >
                          Cantidad en {unidadCapturaEfectiva}
                        </label>
                        <div className="flex gap-1.5">
                          <input
                            ref={inputCantidadNormalRef}
                            id="cantidad-ingrediente"
                            type="number"
                            step="any"
                            min="0.0001"
                            disabled={guardando}
                            value={cantidadIngrediente}
                            onChange={(e) => setCantidadIngrediente(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleAgregarIngrediente();
                              }
                            }}
                            placeholder={placeholderCantidad}
                            className="w-full min-w-0 px-3 py-2.5 text-sm rounded-xl bg-white dark:bg-[#1A1715] text-stone-900 dark:text-[#F5F2E4] border border-stone-300 dark:border-[#4A413B] placeholder-stone-400 dark:placeholder-stone-500 transition-colors duration-150 hover:border-stone-400 dark:hover:border-[#63574F] active:border-marca-canela dark:active:border-marca-canelaClaro focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro focus-visible:border-marca-canela dark:focus-visible:border-marca-canelaClaro disabled:opacity-50 disabled:bg-stone-100 dark:disabled:bg-[#151210] disabled:cursor-not-allowed"
                          />
                          <select
                            id="unidad-captura-ingrediente"
                            aria-label="Unidad del ingrediente"
                            disabled={guardando || unidadesCompatiblesIngrediente.length <= 1}
                            value={unidadCapturaEfectiva}
                            onChange={(e) =>
                              setUnidadCapturaIngrediente(e.target.value as UnidadMedida)
                            }
                            className="w-16 shrink-0 px-2 py-2.5 text-sm rounded-xl bg-white dark:bg-[#1A1715] text-stone-900 dark:text-[#F5F2E4] border border-stone-300 dark:border-[#4A413B] transition-colors duration-150 hover:border-stone-400 dark:hover:border-[#63574F] active:border-marca-canela dark:active:border-marca-canelaClaro focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro disabled:opacity-60 disabled:bg-stone-100 dark:disabled:bg-[#151210] disabled:cursor-not-allowed"
                          >
                            {unidadesCompatiblesIngrediente.map((u) => (
                              <option key={u} value={u}>
                                {u}
                              </option>
                            ))}
                          </select>
                          <Boton
                            type="button"
                            variante="primario"
                            tamano="chico"
                            disabled={
                              guardando ||
                              !cantidadIngrediente ||
                              parseFloat(cantidadIngrediente) <= 0
                            }
                            onClick={handleAgregarIngrediente}
                            aria-label="Agregar insumo a la receta"
                            className="shrink-0"
                          >
                            + Agregar
                          </Boton>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Barra rápida de escalado de cantidades */}
                {ingredientes.length > 0 && (
                  <div
                    role="region"
                    aria-label="Escalar cantidades"
                    className="p-2.5 bg-stone-50 dark:bg-[#1E1A17] rounded-xl border border-stone-200 dark:border-[#3A332E] flex flex-wrap items-center justify-between gap-2"
                  >
                    <span className="text-[11px] font-semibold text-stone-700 dark:text-[#D5CCC3]">
                      Escalar cantidades
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {FACTORES_ESCALA_RAPIDA.map((factor) => (
                        <button
                          key={factor}
                          type="button"
                          disabled={guardando}
                          onClick={() => handleAplicarEscala(factor)}
                          className="px-2 py-1 text-xs font-semibold rounded-lg bg-white dark:bg-[#24201D] text-stone-800 dark:text-[#F5F2E4] border border-stone-300 dark:border-[#4A413B] hover:bg-stone-100 dark:hover:bg-[#2F2A26] active:bg-stone-200 dark:active:bg-[#3A332E] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro disabled:opacity-50 disabled:cursor-not-allowed transition-all cursor-pointer"
                        >
                          &times; {factor}
                        </button>
                      ))}
                      <input
                        id="factor-escala-personalizado"
                        type="number"
                        min="0.01"
                        step="any"
                        disabled={guardando}
                        value={factorEscalaPersonalizado}
                        onChange={(e) => setFactorEscalaPersonalizado(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAplicarEscalaPersonalizada();
                          }
                        }}
                        aria-label="Factor personalizado de escala"
                        placeholder="ej. 2"
                        className="w-16 px-2 py-1 text-xs rounded-lg bg-white dark:bg-[#1A1715] text-stone-900 dark:text-[#F5F2E4] border border-stone-300 dark:border-[#4A413B] placeholder-stone-400 dark:placeholder-stone-500 hover:border-stone-400 dark:hover:border-[#63574F] active:border-marca-canela focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                      />
                      <Boton
                        type="button"
                        variante="secundario"
                        tamano="chico"
                        disabled={
                          guardando ||
                          !factorEscalaPersonalizado ||
                          parseFloat(factorEscalaPersonalizado) <= 0
                        }
                        onClick={handleAplicarEscalaPersonalizada}
                      >
                        Aplicar
                      </Boton>
                    </div>
                  </div>
                )}

                {/* Lista de ingredientes agregados */}
                {ingredientesEnriquecidos.length === 0 ? (
                  <p className="text-xs text-stone-600 dark:text-[#B8AFA6] text-center py-2">
                    Sin ingredientes en la receta todavía.
                  </p>
                ) : (
                  <ul className="divide-y divide-stone-200 dark:divide-[#3A332E] border border-stone-200 dark:border-[#3A332E] rounded-xl overflow-hidden bg-white dark:bg-[#1A1715] text-xs">
                    {ingredientesEnriquecidos.map((item) => {
                      const subtotal = item.cantidad * item.costoUnitario;
                      return (
                        <li
                          key={item.materiaPrimaId}
                          className="px-3 py-2 flex items-center justify-between gap-2 hover:bg-stone-50 dark:hover:bg-[#24201D] transition-colors"
                        >
                          <div className="min-w-0">
                            <span className="font-semibold text-stone-900 dark:text-[#F5F2E4]">
                              {item.nombreMateriaPrima}
                            </span>
                            <span className="text-stone-600 dark:text-[#B8AFA6] ml-1.5">
                              {formatearCantidadLegible(item.cantidad, item.unidadMedida)} &times;{' '}
                              {formatearMoneda(item.costoUnitario)}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-bold text-stone-900 dark:text-[#F5F2E4]">
                              {formatearMoneda(subtotal)}
                            </span>
                            <button
                              type="button"
                              disabled={guardando}
                              onClick={() => handleQuitarIngrediente(item.materiaPrimaId)}
                              aria-label={`Quitar ${item.nombreMateriaPrima}`}
                              className="min-w-[44px] min-h-[44px] flex items-center justify-center text-stone-600 dark:text-[#B8AFA6] hover:text-marca-tomate dark:hover:text-marca-tomateClaro hover:bg-stone-100 dark:hover:bg-[#2F2A26] active:text-marca-tomate active:bg-stone-200 dark:active:bg-[#3A332E] rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-tomate dark:focus-visible:ring-marca-tomateClaro disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              <span className="text-lg leading-none" aria-hidden="true">
                                &times;
                              </span>
                            </button>
                          </div>
                        </li>
                      );
                    })}
                    {gastoFijoPorcion > 0 && (
                      <li className="px-3 py-2 flex items-center justify-between bg-amber-50 dark:bg-amber-950/40 text-xs">
                        <span className="font-semibold text-amber-900 dark:text-amber-200">
                          Costo fijo por unidad
                        </span>
                        <span className="font-bold text-amber-900 dark:text-amber-200">
                          +{formatearMoneda(gastoFijoPorcion)}
                        </span>
                      </li>
                    )}
                  </ul>
                )}
              </div>
            )}
          </div>

          {/* Costeo en vivo (franja única con divisores) */}
          <div className="bg-stone-50 dark:bg-[#1E1A17] rounded-xl border border-stone-200 dark:border-[#3A332E] overflow-hidden">
            <div className="px-3 py-2 border-b border-stone-200 dark:border-[#3A332E]">
              <h4 className="text-[11px] font-bold text-marca-canela dark:text-marca-canelaClaro uppercase tracking-wider">
                Costeo en vivo
              </h4>
            </div>
            <div className="grid grid-cols-3 divide-x divide-stone-200 dark:divide-[#3A332E] text-center text-xs bg-white dark:bg-[#24201D]">
              <div className="p-2.5 min-w-0">
                <span className="block text-[11px] text-stone-600 dark:text-[#B8AFA6] font-medium">
                  {gastoFijoPorcion > 0 ? 'Costo total' : 'Costo insumos'}
                </span>
                <strong className="text-stone-900 dark:text-[#F5F2E4] text-sm font-bold block truncate">
                  {formatearMoneda(costoTotal)}
                </strong>
              </div>
              <div className="p-2.5 min-w-0">
                <span className="block text-[11px] text-stone-600 dark:text-[#B8AFA6] font-medium">
                  Precio de venta
                </span>
                <strong className="text-stone-900 dark:text-[#F5F2E4] text-sm font-bold block truncate">
                  {formatearMoneda(precioNumero)}
                </strong>
              </div>
              <div className="p-2.5 min-w-0">
                <span className="block text-[11px] text-stone-600 dark:text-[#B8AFA6] font-medium">
                  Ganancia ({margenPorcentaje}%)
                </span>
                <strong
                  className={`text-sm font-bold block truncate ${
                    estadoMargen === 'SALUDABLE'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : estadoMargen === 'ADVERTENCIA'
                      ? 'text-marca-otono dark:text-orange-400'
                      : estadoMargen === 'PERDIDA'
                      ? 'text-marca-tomate dark:text-marca-tomateClaro'
                      : estadoMargen === 'SIN_RECETA'
                      ? 'text-amber-700 dark:text-amber-300'
                      : 'text-stone-800 dark:text-[#E7E0D6]'
                  }`}
                >
                  {formatearMoneda(margenPesos)}
                </strong>
              </div>
            </div>

            {estadoMargen === 'PERDIDA' && precioNumero > 0 && (
              <p className="px-3 py-2 border-t border-stone-200 dark:border-[#3A332E] text-[11px] font-semibold text-marca-tomate dark:text-marca-tomateClaro bg-red-50/70 dark:bg-red-950/30">
                Atención: El costo de los insumos supera el precio de venta.
              </p>
            )}

            {estadoMargen === 'SIN_RECETA' && precioNumero > 0 && (
              <p className="px-3 py-2 border-t border-stone-200 dark:border-[#3A332E] text-[11px] font-medium text-amber-800 dark:text-amber-200 bg-amber-50/70 dark:bg-amber-950/30">
                Agregá los insumos de la receta para calcular el costo y la ganancia real.
              </p>
            )}
          </div>

          {/* Acciones */}
          <div className="pt-3 flex flex-col-reverse sm:flex-row items-center justify-end gap-2.5 border-t border-stone-200 dark:border-[#3A332E]">
            <Boton
              type="button"
              variante="cancelar"
              tamano="mediano"
              disabled={guardando}
              onClick={handleCerrarYLimpiar}
              className="w-full sm:w-auto"
            >
              Cancelar
            </Boton>
            <Boton
              type="submit"
              variante="tomate"
              tamano="mediano"
              disabled={guardando}
              className="w-full sm:w-auto"
            >
              {guardando
                ? 'Guardando receta...'
                : esEdicion
                ? 'Guardar Cambios'
                : 'Crear Receta'}
            </Boton>
          </div>
        </form>
      </div>
    </div>
  );
};
