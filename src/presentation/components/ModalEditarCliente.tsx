import React, { useState, useEffect, useRef } from 'react';
import { Cliente, NuevoClienteInput } from '../../domain/models/cliente.ts';
import { useBorradorFormulario } from '../hooks/useBorradorFormulario.ts';
import { Boton } from './Boton.tsx';

export interface ModalEditarClienteProps {
  abierto: boolean;
  cliente: Cliente | null;
  onCerrar: () => void;
  onGuardar: (id: string, input: NuevoClienteInput) => Promise<Cliente>;
}

interface BorradorEditarCliente {
  nombreApellido: string;
  telefono: string;
}

export const ModalEditarCliente: React.FC<ModalEditarClienteProps> = ({
  abierto,
  cliente,
  onCerrar,
  onGuardar,
}) => {
  const [nombreApellido, setNombreApellido] = useState('');
  const [telefono, setTelefono] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [errorValidacion, setErrorValidacion] = useState<string | null>(null);
  const [claveInicializada, setClaveInicializada] = useState<string | null>(null);

  const inputNombreRef = useRef<HTMLInputElement>(null);
  const onCerrarRef = useRef(onCerrar);
  const snapshotInicialRef = useRef<string>('');

  const clienteId = cliente?.id ?? null;
  const claveBorrador = `editar_cliente_${clienteId || 'sin_id'}`;
  const {
    borradorRestaurado,
    leerBorrador,
    guardarBorrador,
    limpiarBorrador,
    marcarBorradorRestaurado,
  } = useBorradorFormulario<BorradorEditarCliente>(claveBorrador);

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

  useEffect(() => {
    if (!abierto || !cliente) {
      setClaveInicializada(null);
      marcarBorradorRestaurado(false);
      return;
    }

    if (claveInicializada === claveBorrador) return;

    const borrador = leerBorrador();
    const iniciales: BorradorEditarCliente = borrador ?? {
      nombreApellido: cliente.nombreApellido || '',
      telefono: cliente.telefono || '',
    };

    setNombreApellido(iniciales.nombreApellido || '');
    setTelefono(iniciales.telefono || '');
    setErrorValidacion(null);
    marcarBorradorRestaurado(Boolean(borrador));
    snapshotInicialRef.current = JSON.stringify(iniciales);
    setClaveInicializada(claveBorrador);

    const timer = setTimeout(() => {
      inputNombreRef.current?.focus();
    }, 50);
    return () => clearTimeout(timer);
  }, [abierto, clienteId, claveInicializada, claveBorrador, leerBorrador, marcarBorradorRestaurado, cliente]);

  useEffect(() => {
    if (!abierto || !cliente || claveInicializada !== claveBorrador) return;
    const actual: BorradorEditarCliente = { nombreApellido, telefono };
    if (JSON.stringify(actual) === snapshotInicialRef.current) return;
    guardarBorrador(actual);
  }, [abierto, cliente, claveInicializada, claveBorrador, nombreApellido, telefono, guardarBorrador]);

  useEffect(() => {
    if (!abierto) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !guardando) {
        e.stopImmediatePropagation();
        handleCerrarYLimpiarRef.current();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [abierto, guardando]);

  const handleDescartarBorrador = () => {
    if (!cliente) return;
    limpiarBorrador();
    const defaults: BorradorEditarCliente = {
      nombreApellido: cliente.nombreApellido || '',
      telefono: cliente.telefono || '',
    };
    setNombreApellido(defaults.nombreApellido);
    setTelefono(defaults.telefono);
    setErrorValidacion(null);
    snapshotInicialRef.current = JSON.stringify(defaults);
    inputNombreRef.current?.focus();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cliente) return;

    const limpio = nombreApellido.trim();
    if (!limpio) {
      setErrorValidacion('El nombre y apellido del cliente es obligatorio.');
      return;
    }

    setGuardando(true);
    setErrorValidacion(null);
    try {
      await onGuardar(cliente.id, {
        nombreApellido: limpio,
        telefono: telefono.trim() || undefined,
      });
      limpiarBorrador();
      onCerrarRef.current();
    } catch (err) {
      const mensaje = err instanceof Error ? err.message : 'Error al actualizar cliente.';
      setErrorValidacion(mensaje);
    } finally {
      setGuardando(false);
    }
  };

  if (!abierto || !cliente) return null;

  const estiloInput =
    'w-full bg-white dark:bg-[#1A1715] border border-stone-300 dark:border-[#4A413B] rounded-xl p-2.5 text-sm text-stone-900 dark:text-[#F5F2E4] placeholder:text-stone-400 dark:placeholder:text-stone-500 ' +
    'hover:border-stone-400 dark:hover:border-[#63574F] active:border-marca-canela dark:active:border-marca-canelaClaro ' +
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro focus-visible:border-marca-canela dark:focus-visible:border-marca-canelaClaro ' +
    'disabled:bg-stone-100 dark:disabled:bg-[#151210] disabled:text-stone-400 dark:disabled:text-stone-600 disabled:border-stone-200 dark:disabled:border-[#2E2824] disabled:cursor-not-allowed ' +
    'transition-colors duration-150';

  return (
    <div
      className="fixed inset-0 z-50 bg-stone-900/60 dark:bg-black/75 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-modal-editar-cliente"
      onClick={(e) => {
        if (e.target === e.currentTarget && !guardando) handleCerrarYLimpiar();
      }}
    >
      <div
        className="relative w-full max-w-sm bg-white dark:bg-[#24201D] rounded-2xl shadow-2xl border border-stone-300 dark:border-[#3A332E] overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Franja superior con acento en gradiente de marca */}
        <div className="h-1 w-full bg-gradient-to-r from-marca-tomate via-marca-canela to-marca-otono shrink-0" />

        {/* Cabecera */}
        <div className="px-5 py-3.5 border-b border-stone-200 dark:border-[#3A332E] flex items-center justify-between gap-3 bg-stone-50 dark:bg-[#1E1A17] shrink-0">
          <h2 id="titulo-modal-editar-cliente" className="font-titular font-bold text-stone-900 dark:text-[#F5F2E4] text-lg sm:text-xl leading-tight">
            Editar Cliente
          </h2>

          <button
            type="button"
            onClick={handleCerrarYLimpiar}
            disabled={guardando}
            aria-label="Cerrar modal de edición"
            className="min-h-[40px] min-w-[40px] shrink-0 flex items-center justify-center text-stone-600 dark:text-[#B8AFA6] hover:text-stone-900 dark:hover:text-[#F5F2E4] hover:bg-stone-200/70 dark:hover:bg-[#2F2A26] active:bg-stone-300/70 dark:active:bg-[#3A332E] active:scale-95 rounded-xl transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro disabled:opacity-50 disabled:pointer-events-none"
          >
            <span className="text-xl leading-none font-bold" aria-hidden="true">&times;</span>
          </button>
        </div>

        {/* Formulario */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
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
            <label htmlFor="input-editar-nombre-cliente" className="block text-xs font-semibold text-stone-800 dark:text-[#E7E0D6] mb-1">
              Nombre y Apellido *
            </label>
            <input
              id="input-editar-nombre-cliente"
              ref={inputNombreRef}
              type="text"
              value={nombreApellido}
              onChange={(e) => setNombreApellido(e.target.value)}
              placeholder="Ej. Verónica Molina"
              maxLength={150}
              disabled={guardando}
              className={estiloInput}
              required
            />
          </div>

          <div>
            <label htmlFor="input-editar-telefono-cliente" className="block text-xs font-semibold text-stone-800 dark:text-[#E7E0D6] mb-1">
              Teléfono de Contacto (Opcional)
            </label>
            <input
              id="input-editar-telefono-cliente"
              type="tel"
              value={telefono}
              onChange={(e) => setTelefono(e.target.value)}
              placeholder="Ej. 11 4455-6677"
              maxLength={50}
              disabled={guardando}
              className={estiloInput}
            />
            <p className="text-[11px] text-stone-600 dark:text-[#B8AFA6] mt-1">Permite enviar mensajes de WhatsApp directamente.</p>
          </div>

          {/* Saldo actual informativo */}
          <div className="p-2.5 bg-stone-50 dark:bg-[#1E1A17] border border-stone-200 dark:border-[#3A332E] rounded-xl flex items-center justify-between text-xs">
            <span className="text-stone-600 dark:text-[#B8AFA6] font-medium">Saldo en cuenta corriente:</span>
            <span
              className={`font-bold ${
                cliente.saldoPendiente > 0
                  ? 'text-marca-tomate dark:text-marca-tomateClaro'
                  : 'text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {cliente.saldoPendiente > 0
                ? `$${cliente.saldoPendiente.toLocaleString('es-AR')}`
                : 'Al día ($0)'}
            </span>
          </div>

          <div className="pt-3 border-t border-stone-200 dark:border-[#3A332E] flex items-center justify-end gap-2.5">
            <Boton
              type="button"
              variante="cancelar"
              tamano="mediano"
              onClick={handleCerrarYLimpiar}
              disabled={guardando}
            >
              Cancelar
            </Boton>
            <Boton
              type="submit"
              variante="tomate"
              tamano="mediano"
              disabled={guardando || !nombreApellido.trim()}
            >
              {guardando ? 'Guardando...' : 'Guardar Cambios'}
            </Boton>
          </div>
        </form>
      </div>
    </div>
  );
};
