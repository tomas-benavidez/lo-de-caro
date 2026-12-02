import React, { useState, useEffect, useRef, useMemo } from 'react';
import { MateriaPrima } from '../../domain/models/materiaPrima.ts';
import {
  Gasto,
  NuevoGastoInput,
  CategoriaGasto,
  MetodoPagoGasto,
} from '../../domain/models/gasto.ts';
import { calcularNuevoCostoUnitario } from '../../domain/services/gastoServicio.ts';
import { obtenerFechaHoyLocal } from '../../domain/utils/fechas.ts';
import { useBorradorFormulario } from '../hooks/useBorradorFormulario.ts';
import { Boton } from './Boton.tsx';

export interface ModalNuevoGastoProps {
  abierto: boolean;
  gastoAEditar?: Gasto | null;
  materiasPrimas: MateriaPrima[];
  onCerrar: () => void;
  onGuardar: (
    gasto: NuevoGastoInput,
    materiaPrimaSeleccionada?: MateriaPrima
  ) => Promise<void>;
}

interface BorradorNuevoGasto {
  concepto: string;
  categoria: CategoriaGasto;
  monto: string;
  fecha: string;
  metodoPago: MetodoPagoGasto;
  vincularMateriaPrima: boolean;
  materiaPrimaId: string;
  cantidadComprada: string;
  actualizarCostoUnitario: boolean;
}

const CATEGORIAS: { id: CategoriaGasto; label: string; desc: string }[] = [
  { id: 'Materia Prima', label: 'Materia Prima', desc: 'Insumos e ingredientes' },
  { id: 'Packaging', label: 'Packaging', desc: 'Cajas, bandejas y bolsas' },
  { id: 'Servicios', label: 'Servicios', desc: 'Gas, luz, agua, alquiler' },
  { id: 'Equipamiento', label: 'Equipamiento', desc: 'Máquinas y mantenimiento' },
  { id: 'Otros', label: 'Otros', desc: 'Limpieza, fletes y varios' },
];

export const ModalNuevoGasto: React.FC<ModalNuevoGastoProps> = ({
  abierto,
  gastoAEditar = null,
  materiasPrimas,
  onCerrar,
  onGuardar,
}) => {
  const [concepto, setConcepto] = useState<string>('');
  const [categoria, setCategoria] = useState<CategoriaGasto>('Materia Prima');
  const [monto, setMonto] = useState<string>('');
  const [fecha, setFecha] = useState<string>('');
  const [metodoPago, setMetodoPago] = useState<MetodoPagoGasto>('Efectivo');

  // Estado para vinculación con materia prima
  const [vincularMateriaPrima, setVincularMateriaPrima] = useState<boolean>(true);
  const [materiaPrimaId, setMateriaPrimaId] = useState<string>('');
  const [cantidadComprada, setCantidadComprada] = useState<string>('');
  const [actualizarCostoUnitario, setActualizarCostoUnitario] = useState<boolean>(true);

  const [guardando, setGuardando] = useState<boolean>(false);
  const [errorValidacion, setErrorValidacion] = useState<string | null>(null);
  const [claveInicializada, setClaveInicializada] = useState<string | null>(null);

  const primerInputRef = useRef<HTMLInputElement>(null);
  const onCerrarRef = useRef(onCerrar);
  const snapshotInicialRef = useRef<string>('');

  const claveBorrador = gastoAEditar ? `gasto_${gastoAEditar.id}` : 'gasto_nuevo';
  const {
    borradorRestaurado,
    leerBorrador,
    guardarBorrador,
    limpiarBorrador,
    marcarBorradorRestaurado,
  } = useBorradorFormulario<BorradorNuevoGasto>(claveBorrador);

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

  // Inicializar formulario únicamente en transición abierto: false -> true o cambio de gastoAEditar
  useEffect(() => {
    if (!abierto) {
      setClaveInicializada(null);
      marcarBorradorRestaurado(false);
      return;
    }

    if (claveInicializada === claveBorrador) return;

    const borrador = leerBorrador();
    const mpInicial = materiasPrimas.length > 0 ? materiasPrimas[0] : null;
    const hoy = obtenerFechaHoyLocal();
    const iniciales: BorradorNuevoGasto = borrador ?? (
      gastoAEditar
        ? {
            concepto: gastoAEditar.concepto,
            categoria: gastoAEditar.categoria,
            monto: String(gastoAEditar.monto),
            fecha: gastoAEditar.fecha || hoy,
            metodoPago: gastoAEditar.metodoPago,
            vincularMateriaPrima: Boolean(gastoAEditar.compraMateriaPrima),
            materiaPrimaId:
              gastoAEditar.compraMateriaPrima?.materiaPrimaId ||
              (mpInicial ? mpInicial.id : ''),
            cantidadComprada: gastoAEditar.compraMateriaPrima
              ? String(gastoAEditar.compraMateriaPrima.cantidadComprada)
              : '',
            actualizarCostoUnitario: gastoAEditar.compraMateriaPrima
              ? gastoAEditar.compraMateriaPrima.actualizarCostoUnitario
              : true,
          }
        : {
            concepto: mpInicial ? `Compra ${mpInicial.nombre}` : '',
            categoria: 'Materia Prima',
            monto: '',
            fecha: hoy,
            metodoPago: 'Efectivo',
            vincularMateriaPrima: true,
            materiaPrimaId: mpInicial ? mpInicial.id : '',
            cantidadComprada: '',
            actualizarCostoUnitario: true,
          }
    );

    setCategoria(iniciales.categoria);
    setMateriaPrimaId(iniciales.materiaPrimaId);
    setConcepto(iniciales.concepto);
    setMonto(iniciales.monto);
    setFecha(iniciales.fecha || hoy);
    setMetodoPago(iniciales.metodoPago);
    setVincularMateriaPrima(iniciales.vincularMateriaPrima);
    setCantidadComprada(iniciales.cantidadComprada);
    setActualizarCostoUnitario(iniciales.actualizarCostoUnitario);
    setErrorValidacion(null);
    setGuardando(false);
    marcarBorradorRestaurado(Boolean(borrador));
    snapshotInicialRef.current = JSON.stringify(iniciales);
    setClaveInicializada(claveBorrador);

    const timer = setTimeout(() => primerInputRef.current?.focus(), 60);
    return () => clearTimeout(timer);
  }, [
    abierto,
    gastoAEditar,
    claveInicializada,
    claveBorrador,
    leerBorrador,
    marcarBorradorRestaurado,
    materiasPrimas,
  ]);

  // Completar materiaPrimaId inicial si las materias primas llegan tras abrir sin borrador
  useEffect(() => {
    if (!abierto || claveInicializada !== claveBorrador) return;
    if (!materiaPrimaId && materiasPrimas.length > 0) {
      const mpInicial = materiasPrimas[0];
      setMateriaPrimaId(mpInicial.id);
      if (!concepto) {
        setConcepto(`Compra ${mpInicial.nombre}`);
      }
    }
  }, [abierto, claveInicializada, claveBorrador, materiaPrimaId, materiasPrimas, concepto]);

  // Persistir borrador mientras el usuario edita
  useEffect(() => {
    if (!abierto || claveInicializada !== claveBorrador) return;
    const actual: BorradorNuevoGasto = {
      concepto,
      categoria,
      monto,
      fecha,
      metodoPago,
      vincularMateriaPrima,
      materiaPrimaId,
      cantidadComprada,
      actualizarCostoUnitario,
    };
    if (JSON.stringify(actual) === snapshotInicialRef.current) return;
    guardarBorrador(actual);
  }, [
    abierto,
    claveInicializada,
    claveBorrador,
    concepto,
    categoria,
    monto,
    fecha,
    metodoPago,
    vincularMateriaPrima,
    materiaPrimaId,
    cantidadComprada,
    actualizarCostoUnitario,
    guardarBorrador,
  ]);

  // Soporte separado para tecla Escape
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
    const mpInicial = materiasPrimas.length > 0 ? materiasPrimas[0] : null;
    const hoy = obtenerFechaHoyLocal();
    const defaults: BorradorNuevoGasto = gastoAEditar
      ? {
          concepto: gastoAEditar.concepto,
          categoria: gastoAEditar.categoria,
          monto: String(gastoAEditar.monto),
          fecha: gastoAEditar.fecha || hoy,
          metodoPago: gastoAEditar.metodoPago,
          vincularMateriaPrima: Boolean(gastoAEditar.compraMateriaPrima),
          materiaPrimaId:
            gastoAEditar.compraMateriaPrima?.materiaPrimaId ||
            (mpInicial ? mpInicial.id : ''),
          cantidadComprada: gastoAEditar.compraMateriaPrima
            ? String(gastoAEditar.compraMateriaPrima.cantidadComprada)
            : '',
          actualizarCostoUnitario: gastoAEditar.compraMateriaPrima
            ? gastoAEditar.compraMateriaPrima.actualizarCostoUnitario
            : true,
        }
      : {
          concepto: mpInicial ? `Compra ${mpInicial.nombre}` : '',
          categoria: 'Materia Prima',
          monto: '',
          fecha: hoy,
          metodoPago: 'Efectivo',
          vincularMateriaPrima: true,
          materiaPrimaId: mpInicial ? mpInicial.id : '',
          cantidadComprada: '',
          actualizarCostoUnitario: true,
        };
    setCategoria(defaults.categoria);
    setMateriaPrimaId(defaults.materiaPrimaId);
    setConcepto(defaults.concepto);
    setMonto(defaults.monto);
    setFecha(defaults.fecha);
    setMetodoPago(defaults.metodoPago);
    setVincularMateriaPrima(defaults.vincularMateriaPrima);
    setCantidadComprada(defaults.cantidadComprada);
    setActualizarCostoUnitario(defaults.actualizarCostoUnitario);
    setErrorValidacion(null);
    snapshotInicialRef.current = JSON.stringify(defaults);
    primerInputRef.current?.focus();
  };

  // Materia prima seleccionada
  const materiaPrimaSeleccionada = useMemo(() => {
    return materiasPrimas.find((m) => m.id === materiaPrimaId);
  }, [materiasPrimas, materiaPrimaId]);

  // Si cambia la materia prima seleccionada y el concepto está vacío, autocompletar sugerencia
  const handleCambioMateriaPrima = (id: string) => {
    setMateriaPrimaId(id);
    const mp = materiasPrimas.find((m) => m.id === id);
    if (mp && (!concepto || concepto.startsWith('Compra '))) {
      setConcepto(`Compra ${mp.nombre}`);
    }
  };

  // Cálculo en vivo del nuevo costo y nuevo stock (ajustando cantidad previa al editar la misma materia prima)
  const calculoImpacto = useMemo(() => {
    if (!vincularMateriaPrima || !materiaPrimaSeleccionada) {
      return null;
    }
    const montoNum = parseFloat(monto) || 0;
    const cantNum = parseFloat(cantidadComprada) || 0;

    const esMismaMateriaEditada =
      gastoAEditar?.compraMateriaPrima?.materiaPrimaId === materiaPrimaSeleccionada.id;
    const cantidadPrevia = esMismaMateriaEditada
      ? Number(gastoAEditar?.compraMateriaPrima?.cantidadComprada || 0)
      : 0;

    const nuevoCosto = calcularNuevoCostoUnitario(montoNum, cantNum);
    const nuevoStock =
      Math.round((materiaPrimaSeleccionada.stockActual - cantidadPrevia + cantNum) * 10000) /
      10000;

    return {
      nuevoCosto,
      nuevoStock,
      costoActual: materiaPrimaSeleccionada.costoUnitario,
      stockActual: materiaPrimaSeleccionada.stockActual,
      unidad: materiaPrimaSeleccionada.unidadMedida,
    };
  }, [vincularMateriaPrima, materiaPrimaSeleccionada, monto, cantidadComprada, gastoAEditar]);

  if (!abierto) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorValidacion(null);

    const conceptoLimpio = concepto.trim();
    if (!conceptoLimpio) {
      setErrorValidacion('El concepto del gasto es obligatorio.');
      return;
    }

    const montoNum = parseFloat(monto);
    if (!monto || isNaN(montoNum) || montoNum <= 0) {
      setErrorValidacion('Ingresá un monto válido mayor a 0.');
      return;
    }

    let datosCompraMateriaPrima:
      | {
          materiaPrimaId: string;
          cantidadComprada: number;
          actualizarCostoUnitario: boolean;
        }
      | undefined;

    if (categoria === 'Materia Prima' && vincularMateriaPrima) {
      if (!materiaPrimaId) {
        setErrorValidacion('Seleccioná la materia prima a actualizar.');
        return;
      }
      const cantNum = parseFloat(cantidadComprada);
      if (!cantidadComprada || isNaN(cantNum) || cantNum <= 0) {
        setErrorValidacion('La cantidad comprada debe ser mayor a 0.');
        return;
      }

      datosCompraMateriaPrima = {
        materiaPrimaId,
        cantidadComprada: cantNum,
        actualizarCostoUnitario,
      };
    }

    const nuevoGasto: NuevoGastoInput = {
      concepto: conceptoLimpio,
      categoria,
      monto: montoNum,
      fecha: fecha || obtenerFechaHoyLocal(),
      metodoPago,
      compraMateriaPrima: datosCompraMateriaPrima,
    };

    setGuardando(true);
    try {
      await onGuardar(nuevoGasto, materiaPrimaSeleccionada);
      limpiarBorrador();
      onCerrarRef.current();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error al registrar el gasto.';
      setErrorValidacion(msg);
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-stone-900/50 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-modal-nuevo-gasto"
      onClick={(e) => {
        if (e.target === e.currentTarget && !guardando) handleCerrarYLimpiar();
      }}
    >
      <div
        className="relative w-full max-w-lg bg-white/95 backdrop-blur-md rounded-2xl shadow-2xl border border-marca-canela/25 overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Franja superior con acento en gradiente de marca */}
        <div className="h-1.5 w-full bg-gradient-to-r from-marca-tomate via-marca-canela to-marca-otono shrink-0" />

        {/* Encabezado */}
        <div className="px-5 py-4 border-b border-stone-200/80 flex items-center justify-between bg-stone-50/80 shrink-0 relative">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-marca-canela/10 border border-marca-canela/20 flex items-center justify-center text-marca-canela shrink-0">
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z" />
              </svg>
            </div>
            <div>
              <h2
                id="titulo-modal-nuevo-gasto"
                className="font-titular font-bold text-stone-900 text-lg sm:text-xl"
              >
                {gastoAEditar ? 'Editar Gasto o Egreso' : 'Nuevo Gasto o Egreso'}
              </h2>
              <p className="text-xs text-stone-500">
                {gastoAEditar
                  ? 'Modificá importe, fecha, rubro o vínculo con insumos'
                  : 'Registrá compras de insumos, packaging o servicios del local'}
              </p>
            </div>
          </div>

          {/* Detalle decorativo sutil de marca */}
          <img
            src="/personajes/Recurso 7.svg"
            alt=""
            aria-hidden="true"
            className="absolute right-14 top-3 w-8 h-8 opacity-15 pointer-events-none select-none hidden sm:block"
          />

          <button
            type="button"
            onClick={handleCerrarYLimpiar}
            disabled={guardando}
            aria-label="Cerrar modal"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-stone-400 hover:text-stone-700 hover:bg-stone-200/60 active:bg-stone-200 active:scale-95 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela disabled:opacity-50 disabled:pointer-events-none"
          >
            <span className="text-xl leading-none font-bold" aria-hidden="true">&times;</span>
          </button>
        </div>

        {/* Formulario */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto flex-1">
          {borradorRestaurado && (
            <div className="flex items-center justify-between gap-2 px-3 py-1.5 bg-amber-50 border border-amber-300/80 rounded-lg text-xs text-amber-900">
              <span className="font-medium">Borrador restaurado</span>
              <button
                type="button"
                onClick={handleDescartarBorrador}
                disabled={guardando}
                className="px-2 py-0.5 rounded font-semibold text-marca-tomate bg-white border border-marca-tomate/30 hover:bg-red-50 active:bg-red-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-tomate disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                Descartar
              </button>
            </div>
          )}

          {errorValidacion && (
            <div
              role="alert"
              className="p-3 bg-marca-tomate/10 border border-marca-tomate/30 rounded-xl text-xs font-medium text-marca-tomate flex items-start gap-2"
            >
              <span>⚠️</span>
              <span>{errorValidacion}</span>
            </div>
          )}

          {/* Selector de Categoría */}
          <div>
            <label
              htmlFor="select-categoria-gasto"
              className="block text-xs font-semibold text-stone-700 mb-1"
            >
              Categoría del Gasto <span className="text-marca-tomate">*</span>
            </label>
            <select
              id="select-categoria-gasto"
              name="categoriaGasto"
              aria-label="Categoría del gasto"
              value={categoria}
              disabled={guardando}
              onChange={(e) => {
                const nuevaCat = e.target.value as CategoriaGasto;
                setCategoria(nuevaCat);
                if (nuevaCat === 'Materia Prima' && materiasPrimas.length > 0) {
                  const mp =
                    materiasPrimas.find((m) => m.id === materiaPrimaId) || materiasPrimas[0];
                  if (!concepto || concepto.startsWith('Compra ')) {
                    setConcepto(`Compra ${mp.nombre}`);
                  }
                }
              }}
              className="w-full min-h-[44px] px-3 py-2 bg-white border border-stone-300 rounded-xl text-sm text-stone-900 hover:border-stone-400 active:border-marca-canela focus:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela focus-visible:border-marca-canela disabled:opacity-50 disabled:bg-stone-100 transition-colors"
            >
              {CATEGORIAS.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.label} ({cat.desc})
                </option>
              ))}
            </select>
          </div>

          {/* Bloque especial para Materia Prima */}
          {categoria === 'Materia Prima' && (
            <div className="p-3.5 bg-amber-50/70 border border-amber-200/80 rounded-xl space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-stone-800">
                  📦 Impacto en Inventario de Insumos
                </span>
                <label
                  htmlFor="checkbox-vincular-materia-prima"
                  className="flex items-center gap-2 cursor-pointer text-xs text-stone-700 select-none"
                >
                  <input
                    id="checkbox-vincular-materia-prima"
                    name="vincularMateriaPrima"
                    aria-label="Actualizar stock de materia prima"
                    type="checkbox"
                    checked={vincularMateriaPrima}
                    disabled={guardando}
                    onChange={(e) => setVincularMateriaPrima(e.target.checked)}
                    className="w-4 h-4 rounded border-stone-300 text-marca-canela focus:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela hover:border-stone-400 active:border-marca-canela disabled:opacity-50 cursor-pointer"
                  />
                  <span>Actualizar stock</span>
                </label>
              </div>

              {vincularMateriaPrima && (
                <div className="space-y-3 pt-1">
                  <div>
                    <label
                      htmlFor="select-materia-prima"
                      className="block text-xs font-medium text-stone-700 mb-1"
                    >
                      Ingrediente comprado:
                    </label>
                    <select
                      id="select-materia-prima"
                      name="materiaPrimaId"
                      aria-label="Seleccionar materia prima"
                      value={materiaPrimaId}
                      disabled={guardando || materiasPrimas.length === 0}
                      onChange={(e) => handleCambioMateriaPrima(e.target.value)}
                      className="w-full min-h-[44px] px-3 py-2 bg-white border border-stone-300 rounded-xl text-sm text-stone-900 hover:border-stone-400 active:border-marca-canela focus:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela focus-visible:border-marca-canela disabled:opacity-50 disabled:bg-stone-100 transition-colors"
                    >
                      {materiasPrimas.length === 0 ? (
                        <option value="">No hay materias primas cargadas</option>
                      ) : (
                        materiasPrimas.map((mp) => (
                          <option key={mp.id} value={mp.id}>
                            {mp.nombre} (Stock actual: {mp.stockActual} {mp.unidadMedida} |
                            ${mp.costoUnitario}/{mp.unidadMedida})
                          </option>
                        ))
                      )}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label
                        htmlFor="input-cantidad-comprada"
                        className="block text-xs font-medium text-stone-700 mb-1"
                      >
                        Cantidad comprada ({materiaPrimaSeleccionada?.unidadMedida || 'u'}):
                      </label>
                      <input
                        id="input-cantidad-comprada"
                        name="cantidadComprada"
                        aria-label="Cantidad comprada de materia prima"
                        type="number"
                        step="any"
                        min="0"
                        placeholder="Ej. 25"
                        value={cantidadComprada}
                        disabled={guardando}
                        onChange={(e) => setCantidadComprada(e.target.value)}
                        className="w-full min-h-[44px] px-3 py-2 bg-white border border-stone-300 rounded-xl text-sm text-stone-900 hover:border-stone-400 active:border-marca-canela focus:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela focus-visible:border-marca-canela disabled:opacity-50 disabled:bg-stone-100 transition-colors"
                      />
                    </div>

                    <div className="flex flex-col justify-end pb-1">
                      <label
                        htmlFor="checkbox-actualizar-costo-unitario"
                        className="flex items-center gap-2 cursor-pointer text-xs text-stone-700 select-none"
                      >
                        <input
                          id="checkbox-actualizar-costo-unitario"
                          name="actualizarCostoUnitario"
                          aria-label="Actualizar costo de compra de materia prima"
                          type="checkbox"
                          checked={actualizarCostoUnitario}
                          disabled={guardando}
                          onChange={(e) => setActualizarCostoUnitario(e.target.checked)}
                          className="w-4 h-4 rounded border-stone-300 text-marca-canela focus:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela hover:border-stone-400 active:border-marca-canela disabled:opacity-50 cursor-pointer"
                        />
                        <span className="leading-tight">
                          Actualizar costo de compra
                        </span>
                      </label>
                    </div>
                  </div>

                  {/* Previsualización del cálculo */}
                  {calculoImpacto && calculoImpacto.nuevoCosto > 0 && (
                    <div className="p-2.5 bg-white border border-amber-300/80 rounded-lg text-xs space-y-1 text-stone-700">
                      <div className="flex justify-between">
                        <span>Stock resultante:</span>
                        <span className="font-semibold text-stone-900">
                          {calculoImpacto.stockActual} ➔ {calculoImpacto.nuevoStock}{' '}
                          {calculoImpacto.unidad}
                        </span>
                      </div>
                      {actualizarCostoUnitario && (
                        <div className="flex justify-between">
                          <span>Nuevo costo unitario:</span>
                          <span className="font-bold text-marca-canela">
                            ${calculoImpacto.nuevoCosto} / {calculoImpacto.unidad}
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Concepto del Gasto */}
          <div>
            <label
              htmlFor="input-concepto-gasto"
              className="block text-xs font-semibold text-stone-700 mb-1"
            >
              Concepto / Detalle <span className="text-marca-tomate">*</span>
            </label>
            <input
              id="input-concepto-gasto"
              name="conceptoGasto"
              aria-label="Concepto o detalle del gasto"
              ref={primerInputRef}
              type="text"
              placeholder="Ej. Compra 25kg Harina 0000 Molino, Garrafa 10kg, etc."
              value={concepto}
              disabled={guardando}
              onChange={(e) => setConcepto(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 bg-white border border-stone-300 rounded-xl text-sm text-stone-900 hover:border-stone-400 active:border-marca-canela focus:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela focus-visible:border-marca-canela disabled:opacity-50 disabled:bg-stone-100 transition-colors"
            />
          </div>

          {/* Fila: Monto ($) y Fecha */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="input-monto-gasto"
                className="block text-xs font-semibold text-stone-700 mb-1"
              >
                Monto Total ($) <span className="text-marca-tomate">*</span>
              </label>
              <input
                id="input-monto-gasto"
                name="montoGasto"
                aria-label="Monto total del gasto en pesos"
                type="number"
                step="any"
                min="0"
                placeholder="Ej. 25000"
                value={monto}
                disabled={guardando}
                onChange={(e) => setMonto(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 bg-white border border-stone-300 rounded-xl text-sm font-semibold text-stone-900 hover:border-stone-400 active:border-marca-canela focus:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela focus-visible:border-marca-canela disabled:opacity-50 disabled:bg-stone-100 transition-colors"
              />
            </div>

            <div>
              <label
                htmlFor="input-fecha-gasto"
                className="block text-xs font-semibold text-stone-700 mb-1"
              >
                Fecha
              </label>
              <input
                id="input-fecha-gasto"
                name="fechaGasto"
                aria-label="Fecha del gasto"
                type="date"
                value={fecha}
                disabled={guardando}
                onChange={(e) => setFecha(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 bg-white border border-stone-300 rounded-xl text-sm text-stone-900 hover:border-stone-400 active:border-marca-canela focus:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela focus-visible:border-marca-canela disabled:opacity-50 disabled:bg-stone-100 transition-colors"
              />
            </div>
          </div>

          {/* Método de Pago */}
          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1.5">
              Método de Pago
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={guardando}
                onClick={() => setMetodoPago('Efectivo')}
                className={`min-h-[44px] py-2 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela disabled:opacity-50 disabled:cursor-not-allowed ${
                  metodoPago === 'Efectivo'
                    ? 'bg-emerald-50 border-emerald-500 text-emerald-800 shadow-sm ring-1 ring-emerald-500 hover:bg-emerald-100 active:bg-emerald-200'
                    : 'bg-white border-stone-200 text-stone-600 hover:border-stone-300 hover:bg-stone-50 active:bg-stone-100'
                }`}
              >
                <span>💵</span>
                <span>Efectivo (Caja)</span>
              </button>

              <button
                type="button"
                disabled={guardando}
                onClick={() => setMetodoPago('Transferencia')}
                className={`min-h-[44px] py-2 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela disabled:opacity-50 disabled:cursor-not-allowed ${
                  metodoPago === 'Transferencia'
                    ? 'bg-blue-50 border-blue-500 text-blue-800 shadow-sm ring-1 ring-blue-500 hover:bg-blue-100 active:bg-blue-200'
                    : 'bg-white border-stone-200 text-stone-600 hover:border-stone-300 hover:bg-stone-50 active:bg-stone-100'
                }`}
              >
                <span>💳</span>
                <span>Transferencia</span>
              </button>
            </div>
          </div>

          {/* Botones de acción */}
          <div className="pt-3 border-t border-stone-200/80 flex items-center justify-end gap-2.5">
            <Boton
              type="button"
              variante="cancelar"
              tamano="mediano"
              disabled={guardando}
              onClick={handleCerrarYLimpiar}
            >
              Cancelar
            </Boton>
            <Boton
              type="submit"
              variante="tomate"
              tamano="mediano"
              disabled={guardando}
            >
              {guardando ? 'Guardando...' : gastoAEditar ? 'Guardar Cambios' : 'Registrar Gasto'}
            </Boton>
          </div>
        </form>
      </div>
    </div>
  );
};
