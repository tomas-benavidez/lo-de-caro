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
      aria-labelledby="modal-titulo"
      onClick={(e) => {
        if (e.target === e.currentTarget && !guardando) handleCerrarYLimpiar();
      }}
    >
      <div
        className="relative bg-white dark:bg-[#24201D] rounded-2xl shadow-2xl border border-stone-300 dark:border-[#3A332E] overflow-hidden w-full sm:max-w-md max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Franja superior con acento en gradiente de marca */}
        <div className="h-1 w-full bg-gradient-to-r from-marca-tomate via-marca-canela to-marca-otono shrink-0" />

        {/* Cabecera del modal */}
        <div className="px-5 py-3.5 border-b border-stone-200 dark:border-[#3A332E] flex items-center justify-between gap-3 bg-stone-50 dark:bg-[#1E1A17] shrink-0">
          <h2 id="modal-titulo" className="font-titular font-bold text-stone-900 dark:text-[#F5F2E4] text-lg sm:text-xl leading-tight">
            {esEdicion ? 'Editar insumo' : 'Nuevo insumo'}
          </h2>

          <button
            type="button"
            onClick={handleCerrarYLimpiar}
            disabled={guardando}
            aria-label="Cerrar modal"
            className="min-h-[40px] min-w-[40px] shrink-0 flex items-center justify-center rounded-xl text-stone-600 dark:text-[#B8AFA6] hover:text-stone-900 dark:hover:text-[#F5F2E4] hover:bg-stone-200/70 dark:hover:bg-[#2F2A26] active:bg-stone-300/70 dark:active:bg-[#3A332E] active:scale-95 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro disabled:opacity-50 disabled:pointer-events-none"
          >
            <span className="text-xl leading-none font-bold" aria-hidden="true">&times;</span>
          </button>
        </div>

        {/* Formulario */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto">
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
              className="p-3 bg-red-50 dark:bg-red-950/40 border border-marca-tomate/40 dark:border-marca-tomateClaro/40 rounded-xl text-xs text-marca-tomate dark:text-red-200 font-medium"
            >
              {errorValidacion}
            </div>
          )}

          <div>
            <label htmlFor="input-nombre" className="block text-xs font-semibold text-stone-800 dark:text-[#E7E0D6] mb-1">
              Nombre del Insumo <span className="text-marca-tomate dark:text-marca-tomateClaro">*</span>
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
            <div className="min-w-0">
              <label htmlFor="input-unidad" className="block text-xs font-semibold text-stone-800 dark:text-[#E7E0D6] mb-1">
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

            <div className="min-w-0">
              <label htmlFor="input-costo" className="block text-xs font-semibold text-stone-800 dark:text-[#E7E0D6] mb-1">
                Costo por {unidadMedida} ($) <span className="text-marca-tomate dark:text-marca-tomateClaro">*</span>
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
            <div className="min-w-0">
              <label htmlFor="input-stock-actual" className="block text-xs font-semibold text-stone-800 dark:text-[#E7E0D6] mb-1">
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

            <div className="min-w-0">
              <label htmlFor="input-stock-minimo" className="block text-xs font-semibold text-stone-800 dark:text-[#E7E0D6] mb-1">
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

          <p className="text-[11px] text-stone-600 dark:text-[#B8AFA6] pt-1">
            * Se mostrará la alerta <span className="font-semibold text-marca-tomate dark:text-marca-tomateClaro">REPONER</span> cuando el stock sea menor o igual al mínimo.
          </p>

          {/* Acciones */}
          <div className="pt-3 border-t border-stone-200 dark:border-[#3A332E] flex items-center justify-end gap-2.5">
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
