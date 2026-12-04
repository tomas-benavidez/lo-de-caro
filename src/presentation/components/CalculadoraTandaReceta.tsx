import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MateriaPrima, UnidadMedida } from '../../domain/models/materiaPrima.ts';
import {
  IngredienteTandaInput,
  ModoRendimientoTanda,
  UnidadVenta,
  formatearUnidadVenta,
} from '../../domain/models/producto.ts';
import {
  calcularCostoReceta,
  calcularRendimientoEfectivo,
  formatearCantidadLegible,
  obtenerFactorConversion,
  obtenerUnidadesCompatibles,
  prorratearIngredientesPorTanda,
} from '../../domain/services/calculadorCostos.ts';
import { NuevaMateriaPrimaInput } from '../../infrastructure/repositories/materiaPrimaRepositorio.ts';
import { Boton } from './Boton.tsx';
import { FormularioInsumoRapido } from './FormularioInsumoRapido.tsx';
import { OpcionSelector, SelectorBuscable } from './SelectorBuscable.tsx';

export interface IngredienteTandaBorrador {
  materiaPrimaId: string;
  cantidadUsada: number;
  unidadCaptura: UnidadMedida;
}

export interface EstadoTandaReceta {
  modoRendimiento: ModoRendimientoTanda;
  cantidadRendida: string;
  piezasPorUnidadVenta: string;
  ingredientes: IngredienteTandaBorrador[];
}

export const ESTADO_TANDA_INICIAL: EstadoTandaReceta = {
  modoRendimiento: 'directo',
  cantidadRendida: '',
  piezasPorUnidadVenta: '',
  ingredientes: [],
};

export interface CalculadoraTandaRecetaProps {
  estado: EstadoTandaReceta;
  onChange: (nuevoEstado: EstadoTandaReceta) => void;
  unidadVenta: UnidadVenta;
  materiasPrimas: MateriaPrima[];
  gastoFijoPorcion?: number;
  deshabilitado?: boolean;
  onCrearMateriaPrima?: (datos: NuevaMateriaPrimaInput) => Promise<MateriaPrima>;
  onMateriaCreada?: (materia: MateriaPrima) => void;
  onAplicar: (
    ingredientesProrrateados: { materiaPrimaId: string; cantidad: number }[],
    resumenTanda: string,
    omitidosSubPrecision?: string[]
  ) => void;
}

const ESTILO_INPUT =
  'w-full min-w-0 px-3 py-2 text-sm rounded-xl bg-white dark:bg-[#1A1715] text-stone-900 dark:text-[#F5F2E4] border border-stone-300 dark:border-[#4A413B] ' +
  'placeholder-stone-400 dark:placeholder-stone-500 transition-colors duration-150 ' +
  'hover:border-stone-400 dark:hover:border-[#63574F] active:border-marca-canela dark:active:border-marca-canelaClaro ' +
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro focus-visible:border-marca-canela dark:focus-visible:border-marca-canelaClaro ' +
  'disabled:opacity-50 disabled:bg-stone-100 dark:disabled:bg-[#151210] disabled:text-stone-400 dark:disabled:text-stone-600 disabled:border-stone-200 dark:disabled:border-[#2E2824] disabled:cursor-not-allowed';

function formatearMoneda(valor: number): string {
  return new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(valor);
}

function formatearNumeroCorto(valor: number): string {
  return Number(valor.toFixed(4)).toString();
}

function obtenerPiezasSugeridas(unidadVenta: UnidadVenta): string {
  if (unidadVenta === 'Docena') return '12';
  if (unidadVenta === 'Media Docena') return '6';
  return '';
}

/**
 * Calculadora de recetas por tanda controlada por ModalReceta para persistir borradores.
 * Permite cargar ingredientes totales usados en una elaboración real y prorratearlos por unidad de venta.
 */
export const CalculadoraTandaReceta: React.FC<CalculadoraTandaRecetaProps> = ({
  estado,
  onChange,
  unidadVenta,
  materiasPrimas,
  gastoFijoPorcion = 0,
  deshabilitado = false,
  onCrearMateriaPrima,
  onMateriaCreada,
  onAplicar,
}) => {
  const [materiaSeleccionadaId, setMateriaSeleccionadaId] = useState('');
  const [unidadCaptura, setUnidadCaptura] = useState<UnidadMedida>('kg');
  const [cantidadUsadaInput, setCantidadUsadaInput] = useState('');
  const [mostrandoNuevoInsumo, setMostrandoNuevoInsumo] = useState(false);
  const [errorLocal, setErrorLocal] = useState<string | null>(null);

  const inputCantidadRef = useRef<HTMLInputElement>(null);
  const unidadVentaPreviaRef = useRef<UnidadVenta>(unidadVenta);
  const unidadVentaLegible = formatearUnidadVenta(unidadVenta);

  const mapaMaterias = useMemo(() => {
    const mapa = new Map<string, MateriaPrima>();
    materiasPrimas.forEach((m) => mapa.set(m.id, m));
    return mapa;
  }, [materiasPrimas]);

  const nombresExistentes = useMemo(
    () => materiasPrimas.map((m) => m.nombre),
    [materiasPrimas]
  );

  // Sincronizar insumo seleccionado inicial cuando cambia la lista
  useEffect(() => {
    if (materiasPrimas.length === 0) {
      if (materiaSeleccionadaId !== '') {
        setMateriaSeleccionadaId('');
      }
      return;
    }
    const existe = materiasPrimas.some((m) => m.id === materiaSeleccionadaId);
    if (!existe) {
      const primero = materiasPrimas[0];
      setMateriaSeleccionadaId(primero.id);
      setUnidadCaptura(primero.unidadMedida);
    }
  }, [materiasPrimas, materiaSeleccionadaId]);

  // Auto-completar piezas por unidad de venta al cambiar entre Docena / Media Docena en modo porPiezas
  useEffect(() => {
    const previa = unidadVentaPreviaRef.current;
    if (previa === unidadVenta) return;
    unidadVentaPreviaRef.current = unidadVenta;

    if (estado.modoRendimiento !== 'porPiezas') return;
    const sugeridaNueva = obtenerPiezasSugeridas(unidadVenta);
    if (!sugeridaNueva) return;

    const sugeridaPrevia = obtenerPiezasSugeridas(previa);
    if (
      estado.piezasPorUnidadVenta.trim() === '' ||
      estado.piezasPorUnidadVenta.trim() === sugeridaPrevia
    ) {
      onChange({
        ...estado,
        piezasPorUnidadVenta: sugeridaNueva,
      });
    }
  }, [unidadVenta, estado, onChange]);

  const materiaSeleccionada = mapaMaterias.get(materiaSeleccionadaId);
  const unidadesCompatibles = useMemo<UnidadMedida[]>(() => {
    if (!materiaSeleccionada) return ['u'];
    return obtenerUnidadesCompatibles(materiaSeleccionada.unidadMedida);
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

  const handleSeleccionarMateria = (nuevoId: string) => {
    setMateriaSeleccionadaId(nuevoId);
    const materia = mapaMaterias.get(nuevoId);
    if (materia) {
      setUnidadCaptura(materia.unidadMedida);
    }
    setErrorLocal(null);
  };

  const handleCambiarModoRendimiento = (nuevoModo: ModoRendimientoTanda) => {
    if (deshabilitado) return;
    setErrorLocal(null);
    const piezasSugeridas =
      nuevoModo === 'porPiezas' && estado.piezasPorUnidadVenta.trim() === ''
        ? obtenerPiezasSugeridas(unidadVenta)
        : estado.piezasPorUnidadVenta;

    onChange({
      ...estado,
      modoRendimiento: nuevoModo,
      piezasPorUnidadVenta: piezasSugeridas,
    });
  };

  const handleAgregarIngredienteTanda = () => {
    if (deshabilitado) return;
    setErrorLocal(null);

    if (!materiaSeleccionada) {
      setErrorLocal('Seleccioná un insumo para sumar a la tanda.');
      return;
    }

    const cantidad = parseFloat(cantidadUsadaInput);
    if (!Number.isFinite(cantidad) || cantidad <= 0) {
      setErrorLocal('La cantidad usada en la tanda debe ser mayor a 0.');
      inputCantidadRef.current?.focus();
      return;
    }

    const unidadElegida = unidadesCompatibles.includes(unidadCaptura)
      ? unidadCaptura
      : materiaSeleccionada.unidadMedida;

    const cantidadRedondeada = Math.round(cantidad * 10000) / 10000;
    if (cantidadRedondeada <= 0) {
      setErrorLocal(
        `La cantidad usada es menor al mínimo permitido (0.0001 ${unidadElegida}).`
      );
      inputCantidadRef.current?.focus();
      return;
    }

    const existenteIdx = estado.ingredientes.findIndex(
      (i) => i.materiaPrimaId === materiaSeleccionada.id
    );

    let nuevosIngredientes: IngredienteTandaBorrador[];
    if (existenteIdx >= 0) {
      const actual = estado.ingredientes[existenteIdx];
      nuevosIngredientes = [...estado.ingredientes];
      if (actual.unidadCaptura === unidadElegida) {
        nuevosIngredientes[existenteIdx] = {
          ...actual,
          cantidadUsada: Math.round((actual.cantidadUsada + cantidadRedondeada) * 10000) / 10000,
        };
      } else {
        const factorActual = obtenerFactorConversion(
          actual.unidadCaptura,
          materiaSeleccionada.unidadMedida
        );
        const factorNuevo = obtenerFactorConversion(
          unidadElegida,
          materiaSeleccionada.unidadMedida
        );
        if (factorActual === null || factorNuevo === null) {
          setErrorLocal('La unidad elegida no es compatible con este insumo.');
          return;
        }
        const totalBase = actual.cantidadUsada * factorActual + cantidadRedondeada * factorNuevo;
        nuevosIngredientes[existenteIdx] = {
          materiaPrimaId: materiaSeleccionada.id,
          cantidadUsada: Math.round(totalBase * 10000) / 10000,
          unidadCaptura: materiaSeleccionada.unidadMedida,
        };
      }
    } else {
      nuevosIngredientes = [
        ...estado.ingredientes,
        {
          materiaPrimaId: materiaSeleccionada.id,
          cantidadUsada: cantidadRedondeada,
          unidadCaptura: unidadElegida,
        },
      ];
    }

    onChange({
      ...estado,
      ingredientes: nuevosIngredientes,
    });
    setCantidadUsadaInput('');
  };

  const handleQuitarIngredienteTanda = (materiaPrimaId: string) => {
    if (deshabilitado) return;
    onChange({
      ...estado,
      ingredientes: estado.ingredientes.filter((i) => i.materiaPrimaId !== materiaPrimaId),
    });
  };

  const cantidadRendidaNum = parseFloat(estado.cantidadRendida);
  const piezasPorUnidadNum = parseFloat(estado.piezasPorUnidadVenta);

  const rendimientoEfectivo = useMemo(
    () =>
      calcularRendimientoEfectivo(
        estado.modoRendimiento,
        cantidadRendidaNum,
        estado.modoRendimiento === 'porPiezas' ? piezasPorUnidadNum : undefined
      ),
    [estado.modoRendimiento, cantidadRendidaNum, piezasPorUnidadNum]
  );

  const ingredientesTandaInput = useMemo<IngredienteTandaInput[]>(() => {
    return estado.ingredientes
      .map((item) => {
        const materia = mapaMaterias.get(item.materiaPrimaId);
        const unidadBase = materia?.unidadMedida ?? item.unidadCaptura;
        return {
          materiaPrimaId: item.materiaPrimaId,
          cantidadUsada: item.cantidadUsada,
          unidadCaptura: item.unidadCaptura,
          unidadBase,
        };
      });
  }, [estado.ingredientes, mapaMaterias]);

  const prorrateados = useMemo(() => {
    if (rendimientoEfectivo === null) return [];
    return prorratearIngredientesPorTanda(ingredientesTandaInput, rendimientoEfectivo);
  }, [ingredientesTandaInput, rendimientoEfectivo]);

  const mapaProrrateados = useMemo(() => {
    const mapa = new Map<string, (typeof prorrateados)[number]>();
    prorrateados.forEach((p) => mapa.set(p.materiaPrimaId, p));
    return mapa;
  }, [prorrateados]);

  const itemsSubPrecision = useMemo(
    () => prorrateados.filter((p) => p.subPrecision),
    [prorrateados]
  );

  const prorrateadosValidos = useMemo(
    () => prorrateados.filter((p) => p.cantidadPorUnidad > 0),
    [prorrateados]
  );

  const costoTotalTanda = useMemo(() => {
    const total = estado.ingredientes.reduce((acc, item) => {
      const materia = mapaMaterias.get(item.materiaPrimaId);
      if (!materia) return acc;
      const factor = obtenerFactorConversion(item.unidadCaptura, materia.unidadMedida);
      if (factor === null) return acc;
      return acc + item.cantidadUsada * factor * materia.costoUnitario;
    }, 0);
    return Math.round(total * 100) / 100;
  }, [estado.ingredientes, mapaMaterias]);

  const ingredientesProrrateadosEnriquecidos = useMemo(() => {
    return prorrateadosValidos.map((p) => {
      const materia = mapaMaterias.get(p.materiaPrimaId);
      return {
        materiaPrimaId: p.materiaPrimaId,
        nombreMateriaPrima: materia?.nombre || 'Insumo',
        cantidad: p.cantidadPorUnidad,
        unidadMedida: p.unidadBase,
        costoUnitario: materia?.costoUnitario ?? 0,
      };
    });
  }, [prorrateadosValidos, mapaMaterias]);

  const costoInsumosPorUnidad = useMemo(
    () => calcularCostoReceta(ingredientesProrrateadosEnriquecidos, 0),
    [ingredientesProrrateadosEnriquecidos]
  );

  const costoTotalPorUnidad = useMemo(
    () => calcularCostoReceta(ingredientesProrrateadosEnriquecidos, gastoFijoPorcion),
    [ingredientesProrrateadosEnriquecidos, gastoFijoPorcion]
  );

  const puedeAplicar =
    !deshabilitado && rendimientoEfectivo !== null && prorrateadosValidos.length > 0;

  const handleAplicarTanda = () => {
    if (!puedeAplicar || rendimientoEfectivo === null) return;
    const resumen =
      estado.modoRendimiento === 'porPiezas'
        ? `${formatearNumeroCorto(cantidadRendidaNum)} piezas (${formatearNumeroCorto(rendimientoEfectivo)} ${unidadVentaLegible})`
        : `${formatearNumeroCorto(rendimientoEfectivo)} ${unidadVentaLegible}`;

    const nombresOmitidos = itemsSubPrecision.map(
      (item) => mapaMaterias.get(item.materiaPrimaId)?.nombre || 'Insumo'
    );

    onAplicar(
      prorrateadosValidos.map((item) => ({
        materiaPrimaId: item.materiaPrimaId,
        cantidad: item.cantidadPorUnidad,
      })),
      resumen,
      nombresOmitidos
    );
  };

  return (
    <div
      role="region"
      aria-label="Calculadora de receta por tanda"
      className="space-y-3.5"
    >
      {/* Paso 1: Rendimiento de la tanda */}
      <div className="p-3 bg-stone-50 dark:bg-[#1E1A17] rounded-xl border border-stone-200 dark:border-[#3A332E] space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-bold text-stone-800 dark:text-[#E7E0D6] uppercase tracking-wider">
            1. Rendimiento de la tanda
          </span>

          <div
            role="group"
            aria-label="Modo de rendimiento de la tanda"
            className="inline-flex rounded-lg bg-stone-200/70 dark:bg-[#141210] p-0.5 gap-0.5"
          >
            <button
              type="button"
              disabled={deshabilitado}
              aria-pressed={estado.modoRendimiento === 'directo'}
              onClick={() => handleCambiarModoRendimiento('directo')}
              className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro disabled:opacity-50 disabled:cursor-not-allowed ${
                estado.modoRendimiento === 'directo'
                  ? 'bg-white dark:bg-[#2E2925] text-stone-900 dark:text-[#F5F2E4] shadow-sm hover:bg-stone-50 dark:hover:bg-[#36302B] active:scale-[0.98]'
                  : 'text-stone-700 dark:text-[#B8AFA6] hover:text-stone-900 dark:hover:text-[#F5F2E4] hover:bg-stone-100/70 dark:hover:bg-[#24201D] active:bg-stone-200 dark:active:bg-[#2E2925]'
              }`}
            >
              Por {unidadVentaLegible}
            </button>
            <button
              type="button"
              disabled={deshabilitado}
              aria-pressed={estado.modoRendimiento === 'porPiezas'}
              onClick={() => handleCambiarModoRendimiento('porPiezas')}
              className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro disabled:opacity-50 disabled:cursor-not-allowed ${
                estado.modoRendimiento === 'porPiezas'
                  ? 'bg-white dark:bg-[#2E2925] text-stone-900 dark:text-[#F5F2E4] shadow-sm hover:bg-stone-50 dark:hover:bg-[#36302B] active:scale-[0.98]'
                  : 'text-stone-700 dark:text-[#B8AFA6] hover:text-stone-900 dark:hover:text-[#F5F2E4] hover:bg-stone-100/70 dark:hover:bg-[#24201D] active:bg-stone-200 dark:active:bg-[#2E2925]'
              }`}
            >
              Por piezas
            </button>
          </div>
        </div>

        {estado.modoRendimiento === 'directo' ? (
          <div>
            <label
              htmlFor="tanda-cantidad-rendida"
              className="block text-xs font-semibold text-stone-800 dark:text-[#E7E0D6] mb-1"
            >
              ¿Cuántas {unidadVentaLegible} salieron?
            </label>
            <input
              id="tanda-cantidad-rendida"
              type="number"
              min="0.0001"
              step="any"
              disabled={deshabilitado}
              value={estado.cantidadRendida}
              onChange={(e) =>
                onChange({ ...estado, cantidadRendida: e.target.value })
              }
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.preventDefault();
              }}
              placeholder="ej. 5 o 4.5"
              className={ESTILO_INPUT}
            />
          </div>
        ) : (
          <div className="space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="min-w-0">
                <label
                  htmlFor="tanda-cantidad-piezas"
                  className="block text-xs font-semibold text-stone-800 dark:text-[#E7E0D6] mb-1"
                >
                  ¿Cuántas piezas salieron?
                </label>
                <input
                  id="tanda-cantidad-piezas"
                  type="number"
                  min="0.0001"
                  step="any"
                  disabled={deshabilitado}
                  value={estado.cantidadRendida}
                  onChange={(e) =>
                    onChange({ ...estado, cantidadRendida: e.target.value })
                  }
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') e.preventDefault();
                  }}
                  placeholder="ej. 80"
                  className={ESTILO_INPUT}
                />
              </div>
              <div className="min-w-0">
                <label
                  htmlFor="tanda-piezas-por-unidad"
                  className="block text-xs font-semibold text-stone-800 dark:text-[#E7E0D6] mb-1"
                >
                  ¿Cuántas piezas trae cada {unidadVentaLegible}?
                </label>
                <input
                  id="tanda-piezas-por-unidad"
                  type="number"
                  min="0.0001"
                  step="any"
                  disabled={deshabilitado}
                  value={estado.piezasPorUnidadVenta}
                  onChange={(e) =>
                    onChange({ ...estado, piezasPorUnidadVenta: e.target.value })
                  }
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') e.preventDefault();
                  }}
                  placeholder={unidadVenta === 'Docena' ? '12' : unidadVenta === 'Media Docena' ? '6' : 'ej. 24'}
                  className={ESTILO_INPUT}
                />
              </div>
            </div>

            {rendimientoEfectivo !== null && (
              <p
                role="status"
                className="text-xs font-semibold text-marca-canela dark:text-marca-canelaClaro bg-marca-beige/60 dark:bg-[#24201D] px-2.5 py-1.5 rounded-lg border border-marca-canela/25 dark:border-marca-canelaClaro/25"
              >
                Rendimiento equivalente: {formatearNumeroCorto(cantidadRendidaNum)} ÷{' '}
                {formatearNumeroCorto(piezasPorUnidadNum)} ={' '}
                {formatearNumeroCorto(rendimientoEfectivo)} {unidadVentaLegible}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Paso 2: Ingredientes usados en la tanda */}
      <div className="p-3 bg-stone-50 dark:bg-[#1E1A17] rounded-xl border border-stone-200 dark:border-[#3A332E] space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-bold text-stone-800 dark:text-[#E7E0D6] uppercase tracking-wider">
            2. Insumos usados en la tanda
          </span>
          {onCrearMateriaPrima && (
            <button
              type="button"
              disabled={deshabilitado}
              onClick={() => {
                setErrorLocal(null);
                setMostrandoNuevoInsumo((prev) => !prev);
              }}
              aria-expanded={mostrandoNuevoInsumo}
              className="px-2.5 py-1 text-xs font-semibold rounded-lg text-marca-canela dark:text-marca-canelaClaro bg-white dark:bg-[#24201D] border border-marca-canela/40 dark:border-marca-canelaClaro/40 hover:bg-marca-canela/10 dark:hover:bg-marca-canelaClaro/15 active:bg-marca-canela/20 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro disabled:opacity-50 disabled:cursor-not-allowed transition-all cursor-pointer"
            >
              {mostrandoNuevoInsumo ? 'Cerrar nuevo insumo' : '+ Nuevo insumo'}
            </button>
          )}
        </div>

        <p className="text-[11px] text-stone-600 dark:text-[#B8AFA6]">
          Cargá lo efectivamente usado en esta tanda; la merma ya queda incluida en el costo.
        </p>

        {mostrandoNuevoInsumo && onCrearMateriaPrima && (
          <FormularioInsumoRapido
            onCrear={onCrearMateriaPrima}
            onCreado={(nuevaMateria) => {
              onMateriaCreada?.(nuevaMateria);
              setMateriaSeleccionadaId(nuevaMateria.id);
              setUnidadCaptura(nuevaMateria.unidadMedida);
              setMostrandoNuevoInsumo(false);
              setErrorLocal(null);
              setTimeout(() => inputCantidadRef.current?.focus(), 0);
            }}
            onCancelar={() => setMostrandoNuevoInsumo(false)}
            deshabilitado={deshabilitado}
            nombresExistentes={nombresExistentes}
          />
        )}

        {errorLocal && (
          <div
            role="alert"
            className="p-2.5 bg-red-50 dark:bg-red-950/40 border border-marca-tomate/40 dark:border-marca-tomateClaro/40 rounded-xl text-xs font-semibold text-marca-tomate dark:text-red-200"
          >
            {errorLocal}
          </div>
        )}

        {materiasPrimas.length === 0 ? (
          <p className="text-xs text-stone-600 dark:text-[#B8AFA6] bg-white dark:bg-[#1A1715] p-3 rounded-xl border border-stone-200 dark:border-[#3A332E]">
            No hay insumos cargados todavía.{' '}
            {onCrearMateriaPrima
              ? 'Usá "+ Nuevo insumo" para crear uno ahora mismo.'
              : 'Primero agregá uno en la solapa Insumos.'}
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-end">
            <div className="min-w-0">
              <label
                htmlFor="select-materia-tanda"
                className="block text-[11px] font-semibold text-stone-700 dark:text-[#D5CCC3] mb-1"
              >
                Insumo de la tanda
              </label>
              <SelectorBuscable
                id="select-materia-tanda"
                opciones={opcionesInsumos}
                valor={materiaSeleccionadaId}
                onChange={handleSeleccionarMateria}
                disabled={deshabilitado}
                tituloMovil="Elegir insumo de la tanda"
                placeholderBusqueda="Buscar insumo..."
              />
            </div>

            <div className="min-w-0">
              <label
                htmlFor="cantidad-ingrediente-tanda"
                className="block text-[11px] font-semibold text-stone-700 dark:text-[#D5CCC3] mb-1"
              >
                Cantidad usada
              </label>
              <div className="flex gap-1.5">
                <input
                  ref={inputCantidadRef}
                  id="cantidad-ingrediente-tanda"
                  type="number"
                  min="0.0001"
                  step="any"
                  disabled={deshabilitado}
                  value={cantidadUsadaInput}
                  onChange={(e) => {
                    setCantidadUsadaInput(e.target.value);
                    if (errorLocal) setErrorLocal(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAgregarIngredienteTanda();
                    }
                  }}
                  placeholder="ej. 5"
                  className={ESTILO_INPUT}
                />
                <select
                  id="unidad-captura-tanda"
                  aria-label="Unidad usada en tanda"
                  disabled={deshabilitado || unidadesCompatibles.length <= 1}
                  value={unidadesCompatibles.includes(unidadCaptura) ? unidadCaptura : unidadesCompatibles[0]}
                  onChange={(e) => setUnidadCaptura(e.target.value as UnidadMedida)}
                  className="w-16 shrink-0 px-2 py-2 text-sm rounded-xl bg-white dark:bg-[#1A1715] text-stone-900 dark:text-[#F5F2E4] border border-stone-300 dark:border-[#4A413B] transition-colors duration-150 hover:border-stone-400 dark:hover:border-[#63574F] active:border-marca-canela dark:active:border-marca-canelaClaro focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro disabled:opacity-60 disabled:bg-stone-100 dark:disabled:bg-[#151210] disabled:cursor-not-allowed"
                >
                  {unidadesCompatibles.map((u) => (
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
                    deshabilitado ||
                    !cantidadUsadaInput ||
                    parseFloat(cantidadUsadaInput) <= 0
                  }
                  onClick={handleAgregarIngredienteTanda}
                  aria-label="Sumar insumo a la tanda"
                  className="shrink-0"
                >
                  + Sumar
                </Boton>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Paso 3: Vista previa en vivo del prorrateo */}
      {estado.ingredientes.length > 0 && (
        <div className="space-y-2.5">
          <div className="border border-stone-200 dark:border-[#3A332E] rounded-xl overflow-hidden bg-white dark:bg-[#1A1715]">
            <div className="px-3 py-2 bg-stone-50 dark:bg-[#1E1A17] border-b border-stone-200 dark:border-[#3A332E] flex items-center justify-between gap-2 text-[11px] font-bold text-stone-700 dark:text-[#D5CCC3] uppercase tracking-wider">
              <span>Prorrateo por 1 {unidadVentaLegible}</span>
              <span>
                {estado.ingredientes.length}{' '}
                {estado.ingredientes.length === 1 ? 'insumo' : 'insumos'}
              </span>
            </div>

            <ul className="divide-y divide-stone-200 dark:divide-[#3A332E] text-xs">
              {estado.ingredientes.map((item) => {
                const materia = mapaMaterias.get(item.materiaPrimaId);
                const nombre = materia?.nombre || 'Insumo';
                const costoUnitario = materia?.costoUnitario ?? 0;
                const prorrateado = mapaProrrateados.get(item.materiaPrimaId);
                const costoPorUnidadItem = prorrateado
                  ? prorrateado.cantidadPorUnidad * costoUnitario
                  : 0;

                return (
                  <li
                    key={item.materiaPrimaId}
                    className="px-3 py-2 flex items-center justify-between gap-2 hover:bg-stone-50 dark:hover:bg-[#24201D] transition-colors"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="font-semibold text-stone-900 dark:text-[#F5F2E4] truncate">
                        {nombre}
                      </div>
                      <div className="text-[11px] text-stone-600 dark:text-[#B8AFA6] flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                        <span>
                          Usado en tanda: {item.cantidadUsada} {item.unidadCaptura}
                        </span>
                        <span aria-hidden="true">→</span>
                        {prorrateado ? (
                          prorrateado.subPrecision ? (
                            <span className="font-semibold text-amber-800 dark:text-amber-300">
                              Por 1 {unidadVentaLegible}: &lt; 0.0001 {prorrateado.unidadBase}
                            </span>
                          ) : (
                            <span className="font-semibold text-stone-800 dark:text-[#E7E0D6]">
                              Por 1 {unidadVentaLegible}:{' '}
                              {formatearCantidadLegible(
                                prorrateado.cantidadPorUnidad,
                                prorrateado.unidadBase
                              )}
                            </span>
                          )
                        ) : (
                          <span>Por 1 {unidadVentaLegible}: —</span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="text-right">
                        <span className="block text-[10px] text-stone-500 dark:text-[#B8AFA6]">
                          Costo / 1 {unidadVentaLegible}
                        </span>
                        <span className="font-bold text-stone-900 dark:text-[#F5F2E4]">
                          {prorrateado ? formatearMoneda(costoPorUnidadItem) : '—'}
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={deshabilitado}
                        onClick={() => handleQuitarIngredienteTanda(item.materiaPrimaId)}
                        aria-label={`Quitar ${nombre} de la tanda`}
                        className="min-w-[40px] min-h-[40px] flex items-center justify-center text-stone-600 dark:text-[#B8AFA6] hover:text-marca-tomate dark:hover:text-marca-tomateClaro hover:bg-stone-100 dark:hover:bg-[#2F2A26] active:text-marca-tomate active:bg-stone-200 dark:active:bg-[#3A332E] rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-tomate dark:focus-visible:ring-marca-tomateClaro disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                      >
                        <span className="text-lg leading-none" aria-hidden="true">
                          &times;
                        </span>
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>

          {itemsSubPrecision.length > 0 && (
            <div
              role="alert"
              className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-400/70 dark:border-amber-600/60 rounded-xl text-xs text-amber-950 dark:text-amber-200 font-medium"
            >
              Atención:{' '}
              {itemsSubPrecision
                .map((p) => mapaMaterias.get(p.materiaPrimaId)?.nombre || 'Insumo')
                .join(', ')}{' '}
              resulta menor a 0.0001 por 1 {unidadVentaLegible} (&lt; 0.0001) y no se
              incluirá al aplicar la receta. Cargalo en una unidad más chica (g o ml) o
              revisá el rendimiento.
            </div>
          )}

          {/* Resumen de costos de tanda */}
          <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-stone-200 dark:divide-[#3A332E] border border-stone-200 dark:border-[#3A332E] rounded-xl bg-stone-50 dark:bg-[#1E1A17] text-xs">
            <div className="p-2.5 text-center">
              <span className="block text-[11px] text-stone-600 dark:text-[#B8AFA6]">
                Costo total de la tanda
              </span>
              <strong className="text-sm font-bold text-stone-900 dark:text-[#F5F2E4]">
                {formatearMoneda(costoTotalTanda)}
              </strong>
            </div>
            <div className="p-2.5 text-center">
              <span className="block text-[11px] text-stone-600 dark:text-[#B8AFA6]">
                Costo insumos por 1 {unidadVentaLegible}
              </span>
              <strong className="text-sm font-bold text-stone-900 dark:text-[#F5F2E4]">
                {rendimientoEfectivo !== null
                  ? formatearMoneda(costoInsumosPorUnidad)
                  : '—'}
              </strong>
            </div>
            <div className="p-2.5 text-center">
              <span className="block text-[11px] text-stone-600 dark:text-[#B8AFA6]">
                Costo total por 1 {unidadVentaLegible}
              </span>
              <strong className="text-sm font-bold text-marca-canela dark:text-marca-canelaClaro">
                {rendimientoEfectivo !== null
                  ? formatearMoneda(costoTotalPorUnidad)
                  : '—'}
              </strong>
              {gastoFijoPorcion > 0 && rendimientoEfectivo !== null && (
                <span className="block text-[10px] text-stone-500 dark:text-[#B8AFA6]">
                  incluye +{formatearMoneda(gastoFijoPorcion)} fijo
                </span>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="flex justify-end">
        <Boton
          type="button"
          variante="primario"
          tamano="mediano"
          disabled={!puedeAplicar}
          onClick={handleAplicarTanda}
          className="w-full sm:w-auto"
        >
          Aplicar y revisar receta
        </Boton>
      </div>
    </div>
  );
};
