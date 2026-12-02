import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Producto,
  CategoriaProducto,
  UnidadVenta,
  RecetaIngredienteItem,
} from '../../domain/models/producto.ts';
import { MateriaPrima } from '../../domain/models/materiaPrima.ts';
import {
  NuevoProductoInput,
  NuevoIngredienteRecetaInput,
} from '../../infrastructure/repositories/productoRepositorio.ts';
import {
  calcularCostoReceta,
  calcularMargenGanancia,
  clasificarMargen,
} from '../../domain/services/calculadorCostos.ts';
import { useBorradorFormulario } from '../hooks/useBorradorFormulario.ts';
import { Boton } from './Boton.tsx';
import { SelectorBuscable, OpcionSelector } from './SelectorBuscable.tsx';

export interface ModalRecetaProps {
  abierto: boolean;
  onCerrar: () => void;
  onGuardar: (
    producto: NuevoProductoInput,
    ingredientes: NuevoIngredienteRecetaInput[]
  ) => Promise<void>;
  productoAEditar?: Producto | null;
  materiasPrimas: MateriaPrima[];
  gastoFijoPorcion?: number;
}

interface BorradorReceta {
  nombre: string;
  categoria: CategoriaProducto;
  unidadVenta: UnidadVenta;
  precioLista: string;
  stockMinimo: string;
  ingredientes: IngredienteFormItem[];
}

const CATEGORIAS_PRODUCTO: CategoriaProducto[] = [
  'Pastas Rellenas',
  'Pastas Lisas',
  'Empanadas',
  'Tartas',
  'Salsas',
];

const UNIDADES_VENTA: UnidadVenta[] = ['Porcion', 'Docena', 'Kilo', 'Unidad'];

function formatearMoneda(valor: number): string {
  return new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(valor);
}

interface IngredienteFormItem {
  materiaPrimaId: string;
  cantidad: number;
}

/**
 * Modal accesible para registrar o editar una receta con los 5 estados obligatorios.
 * Incluye selector dinámico de insumos y calculadora de costos y margen en vivo.
 */
export const ModalReceta: React.FC<ModalRecetaProps> = ({
  abierto,
  onCerrar,
  onGuardar,
  productoAEditar = null,
  materiasPrimas,
  gastoFijoPorcion = 0,
}) => {
  const [nombre, setNombre] = useState('');
  const [categoria, setCategoria] = useState<CategoriaProducto>('Pastas Rellenas');
  const [unidadVenta, setUnidadVenta] = useState<UnidadVenta>('Porcion');
  const [precioLista, setPrecioLista] = useState('');
  const [stockMinimo, setStockMinimo] = useState('5');
  const [ingredientes, setIngredientes] = useState<IngredienteFormItem[]>([]);

  // Estados temporales para la fila de agregar ingrediente
  const [materiaSeleccionadaId, setMateriaSeleccionadaId] = useState('');
  const [cantidadIngrediente, setCantidadIngrediente] = useState('');

  const [guardando, setGuardando] = useState(false);
  const [errorValidacion, setErrorValidacion] = useState<string | null>(null);
  const [claveInicializada, setClaveInicializada] = useState<string | null>(null);

  const primerInputRef = useRef<HTMLInputElement>(null);
  const onCerrarRef = useRef(onCerrar);
  const snapshotInicialRef = useRef<string>('');
  const esEdicion = Boolean(productoAEditar);

  const productoId = productoAEditar?.id ?? null;
  const claveBorrador = `receta_${productoId || 'nuevo'}`;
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

  const handleCerrarYLimpiar = () => {
    if (guardando) return;
    limpiarBorrador();
    onCerrarRef.current();
  };

  const handleCerrarYLimpiarRef = useRef(handleCerrarYLimpiar);
  useEffect(() => {
    handleCerrarYLimpiarRef.current = handleCerrarYLimpiar;
  });

  // Inicialización de campos solo al abrir o cambiar de producto a editar
  useEffect(() => {
    if (!abierto) {
      setClaveInicializada(null);
      marcarBorradorRestaurado(false);
      return;
    }

    if (claveInicializada === claveBorrador) return;

    const borrador = leerBorrador();
    const iniciales: BorradorReceta = borrador ?? (
      productoAEditar
        ? {
            nombre: productoAEditar.nombre,
            categoria: productoAEditar.categoria,
            unidadVenta: productoAEditar.unidadVenta,
            precioLista: productoAEditar.precioLista.toString(),
            stockMinimo: productoAEditar.stockMinimo.toString(),
            ingredientes: productoAEditar.ingredientes.map((i) => ({
              materiaPrimaId: i.materiaPrimaId,
              cantidad: i.cantidad,
            })),
          }
        : {
            nombre: '',
            categoria: 'Pastas Rellenas',
            unidadVenta: 'Porcion',
            precioLista: '',
            stockMinimo: '5',
            ingredientes: [],
          }
    );

    setErrorValidacion(null);
    setCantidadIngrediente('');
    setNombre(iniciales.nombre);
    setCategoria(iniciales.categoria);
    setUnidadVenta(iniciales.unidadVenta);
    setPrecioLista(iniciales.precioLista);
    setStockMinimo(iniciales.stockMinimo);
    setIngredientes(iniciales.ingredientes);
    marcarBorradorRestaurado(Boolean(borrador));
    snapshotInicialRef.current = JSON.stringify(iniciales);
    setClaveInicializada(claveBorrador);

    const timer = setTimeout(() => primerInputRef.current?.focus(), 50);
    return () => clearTimeout(timer);
  }, [abierto, productoId, claveInicializada, claveBorrador, leerBorrador, marcarBorradorRestaurado, productoAEditar]);

  // Persistir borrador mientras el usuario edita
  useEffect(() => {
    if (!abierto || claveInicializada !== claveBorrador) return;
    const actual: BorradorReceta = {
      nombre,
      categoria,
      unidadVenta,
      precioLista,
      stockMinimo,
      ingredientes,
    };
    if (JSON.stringify(actual) === snapshotInicialRef.current) return;
    guardarBorrador(actual);
  }, [
    abierto,
    claveInicializada,
    claveBorrador,
    nombre,
    categoria,
    unidadVenta,
    precioLista,
    stockMinimo,
    ingredientes,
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
    const defaults: BorradorReceta = productoAEditar
      ? {
          nombre: productoAEditar.nombre,
          categoria: productoAEditar.categoria,
          unidadVenta: productoAEditar.unidadVenta,
          precioLista: productoAEditar.precioLista.toString(),
          stockMinimo: productoAEditar.stockMinimo.toString(),
          ingredientes: productoAEditar.ingredientes.map((i) => ({
            materiaPrimaId: i.materiaPrimaId,
            cantidad: i.cantidad,
          })),
        }
      : {
          nombre: '',
          categoria: 'Pastas Rellenas',
          unidadVenta: 'Porcion',
          precioLista: '',
          stockMinimo: '5',
          ingredientes: [],
        };
    setNombre(defaults.nombre);
    setCategoria(defaults.categoria);
    setUnidadVenta(defaults.unidadVenta);
    setPrecioLista(defaults.precioLista);
    setStockMinimo(defaults.stockMinimo);
    setIngredientes(defaults.ingredientes);
    setErrorValidacion(null);
    snapshotInicialRef.current = JSON.stringify(defaults);
    primerInputRef.current?.focus();
  };

  // Sincronizar insumo seleccionado por defecto cuando llegan las materias primas
  useEffect(() => {
    if (materiasPrimas.length > 0) {
      const existe = materiasPrimas.some((m) => m.id === materiaSeleccionadaId);
      if (!existe) {
        setMateriaSeleccionadaId(materiasPrimas[0].id);
      }
    } else {
      setMateriaSeleccionadaId('');
    }
  }, [materiasPrimas, materiaSeleccionadaId]);

  // Mapa rápido de materias primas por id para calcular costos
  const mapaMaterias = useMemo(() => {
    const mapa = new Map<string, MateriaPrima>();
    materiasPrimas.forEach((m) => mapa.set(m.id, m));
    return mapa;
  }, [materiasPrimas]);

  // Lista de ingredientes enriquecida para cálculo
  const ingredientesEnriquecidos: RecetaIngredienteItem[] = useMemo(() => {
    return ingredientes.map((item) => {
      const materia = mapaMaterias.get(item.materiaPrimaId);
      const original = productoAEditar?.ingredientes.find((i) => i.materiaPrimaId === item.materiaPrimaId);
      return {
        materiaPrimaId: item.materiaPrimaId,
        nombreMateriaPrima: materia?.nombre || original?.nombreMateriaPrima || 'Insumo',
        cantidad: item.cantidad,
        unidadMedida: materia?.unidadMedida || original?.unidadMedida || 'u',
        costoUnitario: materia?.costoUnitario ?? original?.costoUnitario ?? 0,
      };
    });
  }, [ingredientes, mapaMaterias, productoAEditar]);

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

  // Guía de texto y placeholder dinámico según la unidad de medida
  const placeholderCantidad = useMemo(() => {
    if (!materiaSeleccionada) return '0.00';
    switch (materiaSeleccionada.unidadMedida) {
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
  }, [materiaSeleccionada]);

  const opcionesInsumos = useMemo<OpcionSelector[]>(
    () =>
      materiasPrimas.map((m) => ({
        id: m.id,
        etiqueta: m.nombre,
        detalle: `${m.unidadMedida} · ${formatearMoneda(m.costoUnitario)}/${m.unidadMedida}`,
      })),
    [materiasPrimas]
  );

  if (!abierto) return null;

  const handleAgregarIngrediente = () => {
    setErrorValidacion(null);
    if (!materiaSeleccionadaId) {
      setErrorValidacion('Seleccioná un ingrediente para agregar.');
      return;
    }

    const cant = parseFloat(cantidadIngrediente);
    if (isNaN(cant) || cant <= 0) {
      setErrorValidacion('La cantidad del ingrediente debe ser mayor a 0.');
      return;
    }

    // Si ya existe en la lista, actualizar cantidad
    const existenteIndex = ingredientes.findIndex(
      (i) => i.materiaPrimaId === materiaSeleccionadaId
    );

    if (existenteIndex >= 0) {
      const actualizados = [...ingredientes];
      actualizados[existenteIndex] = {
        materiaPrimaId: materiaSeleccionadaId,
        cantidad: Math.round((actualizados[existenteIndex].cantidad + cant) * 1000) / 1000,
      };
      setIngredientes(actualizados);
    } else {
      setIngredientes([...ingredientes, { materiaPrimaId: materiaSeleccionadaId, cantidad: cant }]);
    }

    setCantidadIngrediente('');
  };

  const handleQuitarIngrediente = (materiaPrimaId: string) => {
    setIngredientes(ingredientes.filter((i) => i.materiaPrimaId !== materiaPrimaId));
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
          categoria,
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
          <h2 id="modal-receta-titulo" className="font-titular font-bold text-stone-900 dark:text-[#F5F2E4] text-lg sm:text-xl leading-tight">
            {esEdicion ? 'Editar receta' : 'Nueva receta'}
          </h2>

          <button
            type="button"
            onClick={handleCerrarYLimpiar}
            disabled={guardando}
            aria-label="Cerrar modal"
            className="min-w-[40px] min-h-[40px] shrink-0 flex items-center justify-center rounded-xl text-stone-600 dark:text-[#B8AFA6] hover:text-stone-900 dark:hover:text-[#F5F2E4] hover:bg-stone-200/70 dark:hover:bg-[#2F2A26] active:bg-stone-300/70 dark:active:bg-[#3A332E] active:scale-95 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro disabled:opacity-50 disabled:pointer-events-none"
          >
            <span className="text-xl leading-none font-bold" aria-hidden="true">&times;</span>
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
              <label htmlFor="nombre-producto" className="block text-xs font-semibold text-stone-800 dark:text-[#E7E0D6] mb-1">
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
                <label htmlFor="categoria-producto" className="block text-xs font-semibold text-stone-800 dark:text-[#E7E0D6] mb-1">
                  Categoría
                </label>
                <select
                  id="categoria-producto"
                  disabled={guardando}
                  value={categoria}
                  onChange={(e) => setCategoria(e.target.value as CategoriaProducto)}
                  className={estiloInput}
                >
                  {CATEGORIAS_PRODUCTO.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div className="min-w-0">
                <label htmlFor="unidad-venta" className="block text-xs font-semibold text-stone-800 dark:text-[#E7E0D6] mb-1">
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
                      {u}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="min-w-0">
                <label htmlFor="precio-lista" className="block text-xs font-semibold text-stone-800 dark:text-[#E7E0D6] mb-1">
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
                <label htmlFor="stock-minimo" className="block text-xs font-semibold text-stone-800 dark:text-[#E7E0D6] mb-1">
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

          {/* Sección Dinámica: Composición de la Receta */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-stone-900 dark:text-[#F5F2E4] uppercase tracking-wider">
                Ingredientes de la receta (para 1 {unidadVenta})
              </h4>
              <span className="text-xs text-stone-600 dark:text-[#B8AFA6]">
                {ingredientes.length} {ingredientes.length === 1 ? 'insumo' : 'insumos'}
              </span>
            </div>

            {/* Fila para agregar ingrediente */}
            {materiasPrimas.length === 0 ? (
              <p className="text-xs text-stone-600 dark:text-[#B8AFA6] bg-stone-50 dark:bg-[#1E1A17] p-3 rounded-xl border border-stone-200 dark:border-[#3A332E]">
                No hay insumos cargados. Primero agregá uno en la solapa Insumos.
              </p>
            ) : (
              <div className="p-3 bg-stone-50 dark:bg-[#1E1A17] rounded-xl border border-stone-200 dark:border-[#3A332E] space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-end">
                  <div className="min-w-0">
                    <label htmlFor="select-materia" className="block text-[11px] font-semibold text-stone-700 dark:text-[#D5CCC3] mb-1">
                      Insumo
                    </label>
                    <SelectorBuscable
                      id="select-materia"
                      opciones={opcionesInsumos}
                      valor={materiaSeleccionadaId}
                      onChange={setMateriaSeleccionadaId}
                      disabled={guardando}
                      tituloMovil="Elegir insumo"
                      placeholderBusqueda="Buscar insumo..."
                    />
                  </div>

                  <div className="min-w-0">
                    <label htmlFor="cantidad-ingrediente" className="block text-[11px] font-semibold text-stone-700 dark:text-[#D5CCC3] mb-1">
                      Cantidad en {materiaSeleccionada ? materiaSeleccionada.unidadMedida : ''}
                    </label>
                    <div className="flex gap-2">
                      <input
                        id="cantidad-ingrediente"
                        type="number"
                        step="any"
                        min="0.001"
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
                      <Boton
                        type="button"
                        variante="primario"
                        tamano="chico"
                        disabled={guardando || !cantidadIngrediente || parseFloat(cantidadIngrediente) <= 0}
                        onClick={handleAgregarIngrediente}
                        aria-label="Agregar insumo a la receta"
                        className="shrink-0"
                      >
                        + Agregar
                      </Boton>
                    </div>
                  </div>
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
                          {item.cantidad} {item.unidadMedida} &times; {formatearMoneda(item.costoUnitario)}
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
                          <span className="text-lg leading-none" aria-hidden="true">&times;</span>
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
              {guardando ? 'Guardando receta...' : esEdicion ? 'Guardar Cambios' : 'Crear Receta'}
            </Boton>
          </div>
        </form>
      </div>
    </div>
  );
};
