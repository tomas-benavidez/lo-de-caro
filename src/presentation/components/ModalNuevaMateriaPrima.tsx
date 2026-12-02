import React, { useState, useEffect, useRef } from 'react';
import { MateriaPrima, UnidadMedida } from '../../domain/models/materiaPrima.ts';
import { NuevaMateriaPrimaInput } from '../../infrastructure/repositories/materiaPrimaRepositorio.ts';
import { useBorradorFormulario } from '../hooks/useBorradorFormulario.ts';
import { Boton } from './Boton.tsx';

export interface ModalNuevaMateriaPrimaProps {
  abierto: boolean;
  onCerrar: () => void;
  onGuardar: (datos: NuevaMateriaPrimaInput) => Promise<void>;
  materiaPrimaAEditar?: MateriaPrima | null;
}

interface BorradorMateriaPrima {
  nombre: string;
  unidadMedida: UnidadMedida;
  costoUnitario: string;
  stockActual: string;
  stockMinimo: string;
}

/**
 * Modal accesible para registrar o editar una materia prima con los 5 estados UI obligatorios.
 */
export const ModalNuevaMateriaPrima: React.FC<ModalNuevaMateriaPrimaProps> = ({
  abierto,
  onCerrar,
  onGuardar,
  materiaPrimaAEditar = null,
}) => {
  const [nombre, setNombre] = useState('');
  const [unidadMedida, setUnidadMedida] = useState<UnidadMedida>('g');
  const [costoUnitario, setCostoUnitario] = useState('');
  const [stockActual, setStockActual] = useState('');
  const [stockMinimo, setStockMinimo] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [errorValidacion, setErrorValidacion] = useState<string | null>(null);
  const [claveInicializada, setClaveInicializada] = useState<string | null>(null);

  const primerInputRef = useRef<HTMLInputElement>(null);
  const onCerrarRef = useRef(onCerrar);
  const snapshotInicialRef = useRef<string>('');
  const esEdicion = Boolean(materiaPrimaAEditar);

  const materiaId = materiaPrimaAEditar?.id ?? null;
  const claveBorrador = `materia_prima_${materiaId || 'nuevo'}`;
  const {
    borradorRestaurado,
    leerBorrador,
    guardarBorrador,
    limpiarBorrador,
    marcarBorradorRestaurado,
  } = useBorradorFormulario<BorradorMateriaPrima>(claveBorrador);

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

  // Inicialización de campos solo en transición false -> true o cambio real de materiaId
  useEffect(() => {
    if (!abierto) {
      setClaveInicializada(null);
      marcarBorradorRestaurado(false);
      return;
    }

    if (claveInicializada === claveBorrador) return;

    const borrador = leerBorrador();
    const iniciales: BorradorMateriaPrima = borrador ?? (
      materiaPrimaAEditar
        ? {
            nombre: materiaPrimaAEditar.nombre,
            unidadMedida: materiaPrimaAEditar.unidadMedida,
            costoUnitario: materiaPrimaAEditar.costoUnitario.toString(),
            stockActual: materiaPrimaAEditar.stockActual.toString(),
            stockMinimo: materiaPrimaAEditar.stockMinimo.toString(),
          }
        : {
            nombre: '',
            unidadMedida: 'g',
            costoUnitario: '',
            stockActual: '',
            stockMinimo: '',
          }
    );

    setNombre(iniciales.nombre);
    setUnidadMedida(iniciales.unidadMedida);
    setCostoUnitario(iniciales.costoUnitario);
    setStockActual(iniciales.stockActual);
    setStockMinimo(iniciales.stockMinimo);
    setErrorValidacion(null);
    setGuardando(false);
    marcarBorradorRestaurado(Boolean(borrador));
    snapshotInicialRef.current = JSON.stringify(iniciales);
    setClaveInicializada(claveBorrador);

    const timer = setTimeout(() => primerInputRef.current?.focus(), 50);
    return () => clearTimeout(timer);
  }, [abierto, materiaId, claveInicializada, claveBorrador, leerBorrador, marcarBorradorRestaurado, materiaPrimaAEditar]);

  // Persistir borrador al editar campos
  useEffect(() => {
    if (!abierto || claveInicializada !== claveBorrador) return;
    const actual: BorradorMateriaPrima = {
      nombre,
      unidadMedida,
      costoUnitario,
      stockActual,
      stockMinimo,
    };
    if (JSON.stringify(actual) === snapshotInicialRef.current) return;
    guardarBorrador(actual);
  }, [
    abierto,
    claveInicializada,
    claveBorrador,
    nombre,
    unidadMedida,
    costoUnitario,
    stockActual,
    stockMinimo,
    guardarBorrador,
  ]);

  // Manejo separado de tecla Escape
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
    const defaults: BorradorMateriaPrima = materiaPrimaAEditar
      ? {
          nombre: materiaPrimaAEditar.nombre,
          unidadMedida: materiaPrimaAEditar.unidadMedida,
          costoUnitario: materiaPrimaAEditar.costoUnitario.toString(),
          stockActual: materiaPrimaAEditar.stockActual.toString(),
          stockMinimo: materiaPrimaAEditar.stockMinimo.toString(),
        }
      : {
          nombre: '',
          unidadMedida: 'g',
          costoUnitario: '',
          stockActual: '',
          stockMinimo: '',
        };
    setNombre(defaults.nombre);
    setUnidadMedida(defaults.unidadMedida);
    setCostoUnitario(defaults.costoUnitario);
    setStockActual(defaults.stockActual);
    setStockMinimo(defaults.stockMinimo);
    setErrorValidacion(null);
    snapshotInicialRef.current = JSON.stringify(defaults);
    primerInputRef.current?.focus();
  };

  if (!abierto) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorValidacion(null);

    const nombreLimpio = nombre.trim();
    if (!nombreLimpio) {
      setErrorValidacion('El nombre del insumo es obligatorio.');
      primerInputRef.current?.focus();
      return;
    }

    const costo = parseFloat(costoUnitario);
    if (isNaN(costo) || costo < 0) {
      setErrorValidacion('El costo unitario debe ser un número mayor o igual a 0.');
      return;
    }

    const stockAct = stockActual.trim() === '' ? 0 : parseFloat(stockActual);
    if (isNaN(stockAct) || stockAct < 0) {
      setErrorValidacion('El stock actual no puede ser negativo.');
      return;
    }

    const stockMin = stockMinimo.trim() === '' ? 0 : parseFloat(stockMinimo);
    if (isNaN(stockMin) || stockMin < 0) {
      setErrorValidacion('El stock mínimo no puede ser negativo.');
      return;
    }

    setGuardando(true);
    try {
      await onGuardar({
        nombre: nombreLimpio,
        unidadMedida,
        costoUnitario: costo,
        stockActual: stockAct,
        stockMinimo: stockMin,
      });

      limpiarBorrador();
      onCerrarRef.current();
    } catch (err) {
      const mensaje = err instanceof Error ? err.message : 'Error al guardar la materia prima.';
      setErrorValidacion(mensaje);
    } finally {
      setGuardando(false);
    }
  };

  const estilosInput =
    'w-full px-3.5 py-2.5 text-sm rounded-xl bg-white text-stone-900 border border-stone-300 ' +
    'placeholder-stone-400 transition-all duration-150 ' +
    'hover:border-marca-canela active:border-marca-canela ' +
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela focus-visible:border-marca-canela ' +
    'disabled:opacity-50 disabled:bg-stone-100 disabled:cursor-not-allowed';

  return (
    <div
      className="fixed inset-0 z-50 bg-stone-900/50 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-titulo"
      onClick={(e) => {
        if (e.target === e.currentTarget && !guardando) handleCerrarYLimpiar();
      }}
    >
      <div
        className="relative bg-white/95 backdrop-blur-md rounded-2xl shadow-2xl border border-marca-canela/25 overflow-hidden w-full sm:max-w-md max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Franja superior con acento en gradiente de marca */}
        <div className="h-1.5 w-full bg-gradient-to-r from-marca-tomate via-marca-canela to-marca-otono shrink-0" />

        {/* Cabecera del modal */}
        <div className="px-5 py-4 border-b border-stone-200/80 flex items-center justify-between bg-stone-50/80 shrink-0 relative">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-marca-canela/10 border border-marca-canela/20 flex items-center justify-center text-marca-canela shrink-0">
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
              </svg>
            </div>
            <div>
              <h2 id="modal-titulo" className="font-titular font-bold text-stone-900 text-lg sm:text-xl">
                {esEdicion ? 'Editar Materia Prima' : 'Nueva Materia Prima'}
              </h2>
              <p className="text-xs text-stone-500">
                {esEdicion
                  ? 'Modificá el costo unitario o realizá ajustes en el stock'
                  : 'Registrá un ingrediente para costear recetas y controlar stock'}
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
        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto">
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
              className="p-3 bg-red-50 border border-marca-tomate/40 rounded-xl text-xs text-marca-tomate font-medium"
            >
              {errorValidacion}
            </div>
          )}

          <div>
            <label htmlFor="input-nombre" className="block text-xs font-semibold text-stone-800 mb-1">
              Nombre del Insumo <span className="text-marca-tomate">*</span>
            </label>
            <input
              ref={primerInputRef}
              id="input-nombre"
              type="text"
              required
              disabled={guardando}
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              placeholder="Ej. Harina 0000, Ricotta, Sal..."
              className={estilosInput}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="input-unidad" className="block text-xs font-semibold text-stone-800 mb-1">
                Unidad de Medida
              </label>
              <select
                id="input-unidad"
                disabled={guardando}
                value={unidadMedida}
                onChange={(e) => setUnidadMedida(e.target.value as UnidadMedida)}
                className={estilosInput}
              >
                <option value="g">Gramos (g)</option>
                <option value="kg">Kilogramos (kg)</option>
                <option value="ml">Mililitros (ml)</option>
                <option value="l">Litros (l)</option>
                <option value="u">Unidades (u)</option>
              </select>
            </div>

            <div>
              <label htmlFor="input-costo" className="block text-xs font-semibold text-stone-800 mb-1">
                Costo por {unidadMedida} ($) <span className="text-marca-tomate">*</span>
              </label>
              <input
                id="input-costo"
                type="number"
                step="0.01"
                min="0"
                required
                disabled={guardando}
                value={costoUnitario}
                onChange={(e) => setCostoUnitario(e.target.value)}
                placeholder="0.00"
                className={estilosInput}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="input-stock-actual" className="block text-xs font-semibold text-stone-800 mb-1">
                {esEdicion ? 'Stock Actual' : 'Stock Inicial'} ({unidadMedida})
              </label>
              <input
                id="input-stock-actual"
                type="number"
                step="any"
                min="0"
                disabled={guardando}
                value={stockActual}
                onChange={(e) => setStockActual(e.target.value)}
                placeholder="0"
                className={estilosInput}
              />
            </div>

            <div>
              <label htmlFor="input-stock-minimo" className="block text-xs font-semibold text-stone-800 mb-1">
                Alerta Mínima ({unidadMedida})
              </label>
              <input
                id="input-stock-minimo"
                type="number"
                step="any"
                min="0"
                disabled={guardando}
                value={stockMinimo}
                onChange={(e) => setStockMinimo(e.target.value)}
                placeholder="0"
                className={estilosInput}
              />
            </div>
          </div>

          <p className="text-[11px] text-stone-500 pt-1">
            * Se mostrará la alerta <span className="font-semibold text-marca-tomate">REPONER</span> cuando el stock sea menor o igual al mínimo.
          </p>

          {/* Acciones */}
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
              {guardando
                ? 'Guardando...'
                : esEdicion
                ? 'Guardar Cambios'
                : 'Guardar Insumo'}
            </Boton>
          </div>
        </form>
      </div>
    </div>
  );
};
