import React, { useEffect, useId, useRef, useState } from 'react';
import { MateriaPrima, UnidadMedida } from '../../domain/models/materiaPrima.ts';
import { NuevaMateriaPrimaInput } from '../../infrastructure/repositories/materiaPrimaRepositorio.ts';
import { Boton } from './Boton.tsx';

export interface FormularioInsumoRapidoProps {
  onCrear: (datos: NuevaMateriaPrimaInput) => Promise<MateriaPrima>;
  onCreado: (materia: MateriaPrima) => void;
  onCancelar: () => void;
  deshabilitado?: boolean;
  nombresExistentes?: string[];
}

const OPCIONES_UNIDAD: ReadonlyArray<{ valor: UnidadMedida; etiqueta: string }> = [
  { valor: 'kg', etiqueta: 'Kilogramos (kg)' },
  { valor: 'g', etiqueta: 'Gramos (g)' },
  { valor: 'l', etiqueta: 'Litros (l)' },
  { valor: 'ml', etiqueta: 'Mililitros (ml)' },
  { valor: 'u', etiqueta: 'Unidades (u)' },
];

const ESTILOS_CONTROL =
  'w-full px-3 py-2 text-sm rounded-xl bg-white dark:bg-[#1A1715] text-stone-900 dark:text-[#F5F2E4] border border-stone-300 dark:border-[#4A413B] ' +
  'placeholder-stone-400 dark:placeholder-stone-500 transition-colors duration-150 ' +
  'hover:border-stone-400 dark:hover:border-[#63574F] active:border-marca-canela dark:active:border-marca-canelaClaro ' +
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro focus-visible:border-marca-canela dark:focus-visible:border-marca-canelaClaro ' +
  'disabled:opacity-50 disabled:bg-stone-100 dark:disabled:bg-[#151210] disabled:text-stone-400 dark:disabled:text-stone-600 disabled:border-stone-200 dark:disabled:border-[#2E2824] disabled:cursor-not-allowed';

/**
 * Formulario inline para crear un insumo sin salir del modal de recetas.
 * No utiliza etiqueta <form> para evitar formularios anidados dentro de ModalReceta.
 */
export const FormularioInsumoRapido: React.FC<FormularioInsumoRapidoProps> = ({
  onCrear,
  onCreado,
  onCancelar,
  deshabilitado = false,
  nombresExistentes = [],
}) => {
  const [nombre, setNombre] = useState('');
  const [unidadMedida, setUnidadMedida] = useState<UnidadMedida>('kg');
  const [costoUnitario, setCostoUnitario] = useState('');
  const [creando, setCreando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const idBase = useId();
  const inputNombreRef = useRef<HTMLInputElement>(null);
  const inputCostoRef = useRef<HTMLInputElement>(null);

  const bloqueado = deshabilitado || creando;

  useEffect(() => {
    inputNombreRef.current?.focus();
  }, []);

  const manejarCrear = async () => {
    if (bloqueado) return;
    setError(null);

    const nombreLimpio = nombre.trim();
    if (!nombreLimpio) {
      setError('El nombre del insumo es obligatorio.');
      inputNombreRef.current?.focus();
      return;
    }

    const nombreNormalizado = nombreLimpio.toLowerCase();
    const existeDuplicado = nombresExistentes.some(
      (existente) => existente.trim().toLowerCase() === nombreNormalizado
    );
    if (existeDuplicado) {
      setError(`Ya existe un insumo llamado "${nombreLimpio}".`);
      inputNombreRef.current?.focus();
      return;
    }

    const costoTexto = costoUnitario.trim();
    const costo = Number(costoTexto);
    if (costoTexto === '' || !Number.isFinite(costo) || costo < 0) {
      setError('El costo unitario debe ser un número mayor o igual a 0.');
      inputCostoRef.current?.focus();
      return;
    }

    setCreando(true);
    try {
      const nuevaMateria = await onCrear({
        nombre: nombreLimpio,
        unidadMedida,
        costoUnitario: costo,
        stockActual: 0,
        stockMinimo: 0,
      });
      setCreando(false);
      onCreado(nuevaMateria);
    } catch (err) {
      const mensaje =
        err instanceof Error ? err.message : 'Error al crear el insumo.';
      setError(mensaje);
      setCreando(false);
    }
  };

  const manejarKeyDownCampo = (
    e: React.KeyboardEvent<HTMLInputElement | HTMLSelectElement>
  ) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      void manejarCrear();
    }
  };

  return (
    <div
      role="region"
      aria-label="Crear insumo rápido"
      className="p-3.5 rounded-xl bg-marca-beige/60 dark:bg-[#24201D] border border-marca-canela/35 dark:border-marca-canelaClaro/30 space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-bold text-stone-900 dark:text-[#F5F2E4]">
          Nuevo insumo rápido
        </p>
        <span className="text-[11px] text-stone-600 dark:text-[#B8AFA6]">
          Stock inicial: 0
        </span>
      </div>

      {error && (
        <div
          role="alert"
          className="p-2.5 bg-red-50 dark:bg-red-950/40 border border-marca-tomate/40 dark:border-marca-tomateClaro/40 rounded-xl text-xs text-marca-tomate dark:text-red-200 font-medium"
        >
          {error}
        </div>
      )}

      <div>
        <label
          htmlFor={`${idBase}-nombre`}
          className="block text-xs font-semibold text-stone-800 dark:text-[#E7E0D6] mb-1"
        >
          Nombre del insumo{' '}
          <span className="text-marca-tomate dark:text-marca-tomateClaro">*</span>
        </label>
        <input
          ref={inputNombreRef}
          id={`${idBase}-nombre`}
          type="text"
          disabled={bloqueado}
          value={nombre}
          onChange={(e) => {
            setNombre(e.target.value);
            if (error) setError(null);
          }}
          onKeyDown={manejarKeyDownCampo}
          placeholder="Ej. Harina 0000, Portobellos..."
          className={ESTILOS_CONTROL}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div className="min-w-0">
          <label
            htmlFor={`${idBase}-unidad`}
            className="block text-xs font-semibold text-stone-800 dark:text-[#E7E0D6] mb-1"
          >
            Unidad{' '}
            <span className="text-marca-tomate dark:text-marca-tomateClaro">*</span>
          </label>
          <select
            id={`${idBase}-unidad`}
            disabled={bloqueado}
            value={unidadMedida}
            onChange={(e) => {
              setUnidadMedida(e.target.value as UnidadMedida);
              if (error) setError(null);
            }}
            onKeyDown={manejarKeyDownCampo}
            className={ESTILOS_CONTROL}
          >
            {OPCIONES_UNIDAD.map((opcion) => (
              <option key={opcion.valor} value={opcion.valor}>
                {opcion.etiqueta}
              </option>
            ))}
          </select>
        </div>

        <div className="min-w-0">
          <label
            htmlFor={`${idBase}-costo`}
            className="block text-xs font-semibold text-stone-800 dark:text-[#E7E0D6] mb-1"
          >
            Costo por {unidadMedida} ($){' '}
            <span className="text-marca-tomate dark:text-marca-tomateClaro">*</span>
          </label>
          <input
            ref={inputCostoRef}
            id={`${idBase}-costo`}
            type="number"
            min="0"
            step="any"
            disabled={bloqueado}
            value={costoUnitario}
            onChange={(e) => {
              setCostoUnitario(e.target.value);
              if (error) setError(null);
            }}
            onKeyDown={manejarKeyDownCampo}
            placeholder="0"
            className={ESTILOS_CONTROL}
          />
        </div>
      </div>

      <div className="flex items-center justify-end gap-2 pt-1">
        <Boton
          type="button"
          variante="cancelar"
          tamano="chico"
          disabled={bloqueado}
          onClick={onCancelar}
        >
          Cancelar
        </Boton>
        <Boton
          type="button"
          variante="primario"
          tamano="chico"
          disabled={bloqueado}
          onClick={() => void manejarCrear()}
        >
          {creando ? 'Creando...' : 'Crear y usar'}
        </Boton>
      </div>
    </div>
  );
};
