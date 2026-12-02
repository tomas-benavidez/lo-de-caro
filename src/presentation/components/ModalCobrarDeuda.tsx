import React, { useState, useEffect, useRef } from 'react';
import {
  Cliente,
  PagoCliente,
  RegistroPagoClienteInput,
} from '../../domain/models/cliente.ts';
import { MetodoPago } from '../../domain/models/venta.ts';
import { obtenerFechaHoyLocal } from '../../domain/utils/fechas.ts';
import { useBorradorFormulario } from '../hooks/useBorradorFormulario.ts';
import { Boton } from './Boton.tsx';

export interface ModalCobrarDeudaProps {
  abierto: boolean;
  cliente: Cliente | null;
  pagoAEditar?: PagoCliente | null;
  onCerrar: () => void;
  onGuardar: (pago: RegistroPagoClienteInput) => Promise<void>;
}

interface BorradorCobrarDeuda {
  monto: string;
  fecha: string;
  metodoPago: MetodoPago;
  observaciones: string;
}

export const ModalCobrarDeuda: React.FC<ModalCobrarDeudaProps> = ({
  abierto,
  cliente,
  pagoAEditar = null,
  onCerrar,
  onGuardar,
}) => {
  const [monto, setMonto] = useState<string>('');
  const [fecha, setFecha] = useState<string>('');
  const [metodoPago, setMetodoPago] = useState<MetodoPago>('Efectivo');
  const [observaciones, setObservaciones] = useState<string>('');
  const [guardando, setGuardando] = useState<boolean>(false);
  const [errorValidacion, setErrorValidacion] = useState<string | null>(null);
  const [claveInicializada, setClaveInicializada] = useState<string | null>(null);

  const inputMontoRef = useRef<HTMLInputElement>(null);
  const onCerrarRef = useRef(onCerrar);
  const snapshotInicialRef = useRef<string>('');

  const entidadActiva = Boolean(cliente || pagoAEditar);
  const claveBorrador = `cobrar_deuda_${pagoAEditar?.id || cliente?.id || 'nuevo'}`;
  const {
    borradorRestaurado,
    leerBorrador,
    guardarBorrador,
    limpiarBorrador,
    marcarBorradorRestaurado,
  } = useBorradorFormulario<BorradorCobrarDeuda>(claveBorrador);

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
    if (!abierto || !entidadActiva) {
      setClaveInicializada(null);
      marcarBorradorRestaurado(false);
      return;
    }

    if (claveInicializada === claveBorrador) return;

    const borrador = leerBorrador();
    const hoy = obtenerFechaHoyLocal();
    const iniciales: BorradorCobrarDeuda = borrador ?? (
      pagoAEditar
        ? {
            monto: String(pagoAEditar.monto),
            fecha: pagoAEditar.fecha || hoy,
            metodoPago: pagoAEditar.metodoPago || 'Efectivo',
            observaciones: pagoAEditar.observaciones || '',
          }
        : {
            monto: cliente && cliente.saldoPendiente > 0 ? cliente.saldoPendiente.toString() : '',
            fecha: hoy,
            metodoPago: 'Efectivo',
            observaciones: '',
          }
    );

    setMonto(iniciales.monto ?? '');
    setFecha(iniciales.fecha || hoy);
    setMetodoPago(iniciales.metodoPago || 'Efectivo');
    setObservaciones(iniciales.observaciones || '');
    setErrorValidacion(null);
    marcarBorradorRestaurado(Boolean(borrador));
    snapshotInicialRef.current = JSON.stringify(iniciales);
    setClaveInicializada(claveBorrador);

    const timer = setTimeout(() => {
      inputMontoRef.current?.focus();
    }, 50);
    return () => clearTimeout(timer);
  }, [
    abierto,
    entidadActiva,
    claveInicializada,
    claveBorrador,
    leerBorrador,
    marcarBorradorRestaurado,
    cliente,
    pagoAEditar,
  ]);

  useEffect(() => {
    if (!abierto || !entidadActiva || claveInicializada !== claveBorrador) return;
    const actual: BorradorCobrarDeuda = { monto, fecha, metodoPago, observaciones };
    if (JSON.stringify(actual) === snapshotInicialRef.current) return;
    guardarBorrador(actual);
  }, [
    abierto,
    entidadActiva,
    claveInicializada,
    claveBorrador,
    monto,
    fecha,
    metodoPago,
    observaciones,
    guardarBorrador,
  ]);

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
    if (!entidadActiva) return;
    limpiarBorrador();
    const hoy = obtenerFechaHoyLocal();
    const defaults: BorradorCobrarDeuda = pagoAEditar
      ? {
          monto: String(pagoAEditar.monto),
          fecha: pagoAEditar.fecha || hoy,
          metodoPago: pagoAEditar.metodoPago || 'Efectivo',
          observaciones: pagoAEditar.observaciones || '',
        }
      : {
          monto: cliente && cliente.saldoPendiente > 0 ? cliente.saldoPendiente.toString() : '',
          fecha: hoy,
          metodoPago: 'Efectivo',
          observaciones: '',
        };
    setMonto(defaults.monto);
    setFecha(defaults.fecha);
    setMetodoPago(defaults.metodoPago);
    setObservaciones(defaults.observaciones);
    setErrorValidacion(null);
    snapshotInicialRef.current = JSON.stringify(defaults);
    inputMontoRef.current?.focus();
  };

  const clienteIdEfectivo = cliente?.id || pagoAEditar?.clienteId || '';
  const deudaMaximaDisponible = pagoAEditar
    ? Math.round(((cliente?.saldoPendiente ?? 0) + pagoAEditar.monto) * 100) / 100
    : cliente?.saldoPendiente ?? 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!entidadActiva) return;

    if (!clienteIdEfectivo) {
      setErrorValidacion('No se puede editar un cobro cuyo cliente ya fue eliminado.');
      return;
    }

    const montoNum = parseFloat(monto);
    if (isNaN(montoNum) || montoNum <= 0) {
      setErrorValidacion('El monto a abonar debe ser mayor a cero.');
      return;
    }

    if (montoNum > deudaMaximaDisponible) {
      setErrorValidacion(
        `El monto ($${montoNum.toLocaleString('es-AR')}) no puede ser mayor a la deuda total ($${deudaMaximaDisponible.toLocaleString('es-AR')}).`
      );
      return;
    }

    setGuardando(true);
    setErrorValidacion(null);
    try {
      await onGuardar({
        clienteId: clienteIdEfectivo,
        monto: montoNum,
        fecha: fecha || obtenerFechaHoyLocal(),
        metodoPago,
        observaciones: observaciones.trim() || undefined,
      });
      limpiarBorrador();
      onCerrarRef.current();
    } catch (err) {
      const mensaje = err instanceof Error ? err.message : 'Error al registrar el cobro.';
      setErrorValidacion(mensaje);
    } finally {
      setGuardando(false);
    }
  };

  if (!abierto || !entidadActiva) return null;

  const estiloInput =
    'w-full bg-white dark:bg-[#1A1715] border border-stone-300 dark:border-[#4A413B] rounded-xl p-2.5 text-sm text-stone-900 dark:text-[#F5F2E4] placeholder:text-stone-400 dark:placeholder:text-stone-500 ' +
    'hover:border-stone-400 dark:hover:border-[#63574F] active:border-marca-canela dark:active:border-marca-canelaClaro ' +
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro focus-visible:border-marca-canela dark:focus-visible:border-marca-canelaClaro ' +
    'disabled:bg-stone-100 dark:disabled:bg-[#151210] disabled:text-stone-400 dark:disabled:text-stone-600 disabled:border-stone-200 dark:disabled:border-[#2E2824] disabled:cursor-not-allowed ' +
    'transition-colors duration-150';

  const montoNumerico = parseFloat(monto) || 0;
  const saldoRestante = Math.max(
    0,
    Math.round((deudaMaximaDisponible - montoNumerico) * 100) / 100
  );
  const nombreClienteMostrado =
    cliente?.nombreApellido || pagoAEditar?.nombreCliente || 'Cliente eliminado';

  return (
    <div
      className="fixed inset-0 z-50 bg-stone-900/60 dark:bg-black/75 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-modal-cobrar-deuda"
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
          <h2 id="titulo-modal-cobrar-deuda" className="font-titular font-bold text-stone-900 dark:text-[#F5F2E4] text-lg sm:text-xl leading-tight">
            {pagoAEditar ? 'Editar Cobro' : 'Registrar Cobro'}
          </h2>

          <button
            type="button"
            onClick={handleCerrarYLimpiar}
            disabled={guardando}
            aria-label="Cerrar modal"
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

          {/* Información del cliente */}
          <div className="bg-stone-50 dark:bg-[#1E1A17] rounded-xl p-3 border border-stone-200 dark:border-[#3A332E] space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-stone-900 dark:text-[#F5F2E4]">{nombreClienteMostrado}</span>
              <span className="text-[11px] font-semibold text-marca-tomate dark:text-marca-tomateClaro">
                {pagoAEditar
                  ? `Tope editable $${deudaMaximaDisponible.toLocaleString('es-AR')}`
                  : `Debe $${(cliente?.saldoPendiente ?? 0).toLocaleString('es-AR')}`}
              </span>
            </div>
            {cliente?.telefono && (
              <p className="text-[11px] text-stone-600 dark:text-[#B8AFA6]">Tel: {cliente.telefono}</p>
            )}
          </div>

          {/* Monto a cobrar con botón rápido */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="input-monto-cobro" className="text-xs font-semibold text-stone-800 dark:text-[#E7E0D6]">
                Monto a Cobrar ($) *
              </label>
              <button
                type="button"
                onClick={() => setMonto(deudaMaximaDisponible.toString())}
                disabled={guardando || deudaMaximaDisponible <= 0}
                className="text-[11px] text-marca-canela dark:text-marca-canelaClaro font-semibold hover:underline active:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro disabled:opacity-50 disabled:cursor-not-allowed rounded px-1"
              >
                Cobrar todo (${deudaMaximaDisponible.toLocaleString('es-AR')})
              </button>
            </div>
            <input
              id="input-monto-cobro"
              name="monto"
              ref={inputMontoRef}
              type="number"
              min="1"
              step="any"
              value={monto}
              onChange={(e) => setMonto(e.target.value)}
              placeholder="0.00"
              disabled={guardando}
              className={estiloInput}
              required
            />
            {montoNumerico > 0 && (
              <p className="text-[11px] text-stone-600 dark:text-[#B8AFA6] mt-1">
                Saldo restante:{' '}
                <span className="font-semibold text-stone-900 dark:text-[#F5F2E4]">
                  ${saldoRestante.toLocaleString('es-AR')}
                </span>
              </p>
            )}
          </div>

          {/* Fecha del cobro */}
          <div>
            <label htmlFor="input-fecha-cobro" className="block text-xs font-semibold text-stone-800 dark:text-[#E7E0D6] mb-1">
              Fecha del Cobro
            </label>
            <input
              id="input-fecha-cobro"
              name="fecha"
              type="date"
              value={fecha}
              onChange={(e) => setFecha(e.target.value)}
              disabled={guardando}
              className={`${estiloInput} dark:[color-scheme:dark]`}
            />
          </div>

          {/* Método de pago */}
          <div>
            <label className="block text-xs font-semibold text-stone-800 dark:text-[#E7E0D6] mb-1">
              Método de Pago *
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setMetodoPago('Efectivo')}
                disabled={guardando}
                className={`py-2 px-3 rounded-xl text-xs font-semibold border transition-all min-h-[44px] flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro disabled:opacity-50 disabled:cursor-not-allowed ${
                  metodoPago === 'Efectivo'
                    ? 'bg-marca-canela text-white border-marca-canela shadow-sm hover:bg-[#8e5230] active:bg-[#7b4629]'
                    : 'bg-white dark:bg-[#1A1715] text-stone-800 dark:text-[#E7E0D6] border-stone-300 dark:border-[#4A413B] hover:border-stone-400 dark:hover:border-[#63574F] active:bg-stone-100 dark:active:bg-[#2F2A26]'
                }`}
              >
                Efectivo
              </button>
              <button
                type="button"
                onClick={() => setMetodoPago('Transferencia')}
                disabled={guardando}
                className={`py-2 px-3 rounded-xl text-xs font-semibold border transition-all min-h-[44px] flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro disabled:opacity-50 disabled:cursor-not-allowed ${
                  metodoPago === 'Transferencia'
                    ? 'bg-marca-canela text-white border-marca-canela shadow-sm hover:bg-[#8e5230] active:bg-[#7b4629]'
                    : 'bg-white dark:bg-[#1A1715] text-stone-800 dark:text-[#E7E0D6] border-stone-300 dark:border-[#4A413B] hover:border-stone-400 dark:hover:border-[#63574F] active:bg-stone-100 dark:active:bg-[#2F2A26]'
                }`}
              >
                Transferencia
              </button>
            </div>
          </div>

          {/* Notas */}
          <div>
            <label htmlFor="input-notas-cobro" className="block text-xs font-semibold text-stone-800 dark:text-[#E7E0D6] mb-1">
              Notas u Observaciones (Opcional)
            </label>
            <input
              id="input-notas-cobro"
              name="observaciones"
              type="text"
              value={observaciones}
              onChange={(e) => setObservaciones(e.target.value)}
              placeholder="Ej. Pago parcial fin de semana"
              disabled={guardando}
              className={estiloInput}
            />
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
              disabled={guardando || !monto || parseFloat(monto) <= 0 || !clienteIdEfectivo}
            >
              {guardando ? 'Guardando...' : pagoAEditar ? 'Guardar Cambios' : 'Confirmar Cobro'}
            </Boton>
          </div>
        </form>
      </div>
    </div>
  );
};
