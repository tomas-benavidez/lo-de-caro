import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';

export interface OpcionSelector {
  id: string;
  etiqueta: string;
  detalle?: string;
  badge?: string;
  textoBusqueda?: string;
}

export interface SelectorBuscableProps {
  id?: string;
  opciones: OpcionSelector[];
  valor: string;
  onChange: (id: string) => void;
  placeholder?: string;
  placeholderBusqueda?: string;
  permitirVacio?: boolean;
  etiquetaVacio?: string;
  disabled?: boolean;
  mensajeVacio?: string;
  tituloMovil?: string;
}

function normalizarTexto(texto: string): string {
  return texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

/**
 * Selector buscable responsive:
 * - Desktop (sm+): dropdown anclado con búsqueda y lista scrolleable.
 * - Mobile (<sm): panel inferior (bottom sheet) táctil para evitar recortes dentro de modales.
 */
export const SelectorBuscable: React.FC<SelectorBuscableProps> = ({
  id,
  opciones,
  valor,
  onChange,
  placeholder = 'Seleccionar...',
  placeholderBusqueda = 'Buscar...',
  permitirVacio = false,
  etiquetaVacio = 'Ninguno',
  disabled = false,
  mensajeVacio = 'Sin coincidencias',
  tituloMovil = 'Seleccionar opción',
}) => {
  const [abierto, setAbierto] = useState(false);
  const [busqueda, setBusqueda] = useState('');
  const [indiceActivo, setIndiceActivo] = useState(0);

  const idInterno = useId();
  const listboxId = `selector-lista-${idInterno}`;
  const contenedorRef = useRef<HTMLDivElement>(null);
  const botonDisparadorRef = useRef<HTMLButtonElement>(null);
  const inputBusquedaRef = useRef<HTMLInputElement>(null);
  const opcionesRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const opcionSeleccionada = useMemo(
    () => opciones.find((op) => op.id === valor) ?? null,
    [opciones, valor]
  );

  const opcionesVisibles = useMemo<OpcionSelector[]>(() => {
    const consulta = normalizarTexto(busqueda);
    const filtradas = !consulta
      ? opciones
      : opciones.filter((op) => {
          const contenido = normalizarTexto(
            [op.etiqueta, op.detalle ?? '', op.badge ?? '', op.textoBusqueda ?? ''].join(' ')
          );
          return contenido.includes(consulta);
        });

    if (!permitirVacio) {
      return filtradas;
    }

    const coincideVacio = !consulta || normalizarTexto(etiquetaVacio).includes(consulta);
    if (!coincideVacio) {
      return filtradas;
    }

    return [{ id: '', etiqueta: etiquetaVacio }, ...filtradas];
  }, [opciones, busqueda, permitirVacio, etiquetaVacio]);

  const abrirSelector = useCallback(() => {
    if (disabled) return;
    const indiceActual = opcionesVisibles.findIndex((op) => op.id === valor);
    setIndiceActivo(indiceActual >= 0 ? indiceActual : 0);
    setAbierto(true);
  }, [disabled, opcionesVisibles, valor]);

  const cerrarYEnfocarTrigger = useCallback(() => {
    setAbierto(false);
    setBusqueda('');
    botonDisparadorRef.current?.focus();
  }, []);

  const seleccionarOpcion = useCallback(
    (idSeleccionado: string) => {
      onChange(idSeleccionado);
      setAbierto(false);
      setBusqueda('');
      botonDisparadorRef.current?.focus();
    },
    [onChange]
  );

  // Al abrir, enfocar el campo de búsqueda
  useEffect(() => {
    if (!abierto) return;
    inputBusquedaRef.current?.focus();
  }, [abierto]);

  // Ajustar índice si cambia el filtro de búsqueda
  useEffect(() => {
    if (!abierto) return;
    setIndiceActivo((prev) => {
      if (opcionesVisibles.length === 0) return -1;
      return prev >= 0 && prev < opcionesVisibles.length ? prev : 0;
    });
  }, [abierto, opcionesVisibles.length]);

  // Mantener visible la opción resaltada durante navegación con teclado
  useEffect(() => {
    if (!abierto || indiceActivo < 0) return;
    opcionesRefs.current[indiceActivo]?.scrollIntoView?.({ block: 'nearest' });
  }, [abierto, indiceActivo]);

  // Cierre al hacer clic fuera (desktop) y captura de Escape sin cerrar modales padres
  useEffect(() => {
    if (!abierto) return;

    const manejarClickAfuera = (evento: MouseEvent) => {
      if (contenedorRef.current && !contenedorRef.current.contains(evento.target as Node)) {
        setAbierto(false);
        setBusqueda('');
      }
    };

    const manejarEscapeCaptura = (evento: KeyboardEvent) => {
      if (evento.key === 'Escape') {
        evento.preventDefault();
        evento.stopPropagation();
        evento.stopImmediatePropagation();
        cerrarYEnfocarTrigger();
      }
    };

    document.addEventListener('mousedown', manejarClickAfuera);
    window.addEventListener('keydown', manejarEscapeCaptura, true);

    return () => {
      document.removeEventListener('mousedown', manejarClickAfuera);
      window.removeEventListener('keydown', manejarEscapeCaptura, true);
    };
  }, [abierto, cerrarYEnfocarTrigger]);

  const manejarTecladoDisparador = (evento: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (evento.key === 'ArrowDown' || evento.key === 'ArrowUp') {
      evento.preventDefault();
      abrirSelector();
    }
  };

  const manejarTecladoLista = (evento: React.KeyboardEvent<HTMLElement>) => {
    if (evento.key === 'ArrowDown') {
      evento.preventDefault();
      if (opcionesVisibles.length === 0) return;
      setIndiceActivo((prev) => (prev + 1) % opcionesVisibles.length);
      return;
    }

    if (evento.key === 'ArrowUp') {
      evento.preventDefault();
      if (opcionesVisibles.length === 0) return;
      setIndiceActivo((prev) => (prev <= 0 ? opcionesVisibles.length - 1 : prev - 1));
      return;
    }

    if (evento.key === 'Enter') {
      evento.preventDefault();
      const opcion = opcionesVisibles[indiceActivo];
      if (opcion) {
        seleccionarOpcion(opcion.id);
      }
      return;
    }

    if (evento.key === 'Escape') {
      evento.preventDefault();
      evento.stopPropagation();
      cerrarYEnfocarTrigger();
    }
  };

  const textoMostrado = opcionSeleccionada
    ? opcionSeleccionada.etiqueta
    : valor === '' && permitirVacio && !placeholder
      ? etiquetaVacio
      : placeholder;

  const esPlaceholder = !opcionSeleccionada;

  return (
    <div ref={contenedorRef} className="relative w-full min-w-0">
      <button
        ref={botonDisparadorRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={abierto}
        aria-controls={abierto ? listboxId : undefined}
        onClick={() => {
          if (abierto) {
            cerrarYEnfocarTrigger();
          } else {
            abrirSelector();
          }
        }}
        onKeyDown={manejarTecladoDisparador}
        className="w-full min-w-0 flex items-center justify-between gap-2 text-left px-3.5 py-2.5 text-sm rounded-xl border shadow-sm transition-all
          bg-white dark:bg-[#1A1715]
          border-stone-300 dark:border-[#4A413B]
          text-stone-900 dark:text-[#F5F2E4]
          hover:border-stone-400 dark:hover:border-[#63574F]
          active:border-marca-canela dark:active:border-marca-canelaClaro
          focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro focus-visible:ring-offset-1 focus-visible:ring-offset-white dark:focus-visible:ring-offset-[#24201D]
          disabled:bg-stone-100 dark:disabled:bg-[#151210] disabled:text-stone-400 dark:disabled:text-stone-600 disabled:border-stone-200 dark:disabled:border-[#2E2824] disabled:cursor-not-allowed"
      >
        <span
          className={`truncate min-w-0 flex-1 ${
            esPlaceholder
              ? 'text-stone-500 dark:text-stone-400 font-normal'
              : 'text-stone-900 dark:text-[#F5F2E4] font-medium'
          }`}
        >
          {textoMostrado}
        </span>
        <svg
          className={`w-4 h-4 shrink-0 text-stone-500 dark:text-stone-400 transition-transform duration-150 ${
            abierto ? 'rotate-180' : ''
          }`}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          aria-hidden="true"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {abierto && (
        <div
          onClick={(evento) => {
            if (evento.target === evento.currentTarget) {
              cerrarYEnfocarTrigger();
            }
          }}
          className="fixed top-0 right-0 bottom-0 left-0 z-[70] bg-stone-950/60 flex items-end justify-center
            sm:absolute sm:top-full sm:bottom-auto sm:left-0 sm:right-0 sm:mt-1.5 sm:z-50 sm:bg-transparent sm:block"
        >
          <div
            onKeyDown={manejarTecladoLista}
            className="w-full bg-white dark:bg-[#24201D] rounded-t-2xl sm:rounded-xl border-t sm:border border-stone-200 dark:border-[#3A332E] shadow-2xl sm:shadow-lg overflow-hidden flex flex-col max-h-[82vh] sm:max-h-72"
          >
            {/* Cabecera mobile del bottom-sheet */}
            <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-stone-200 dark:border-[#3A332E] bg-stone-50 dark:bg-[#1E1A17] sm:hidden">
              <span className="text-sm font-bold text-stone-900 dark:text-[#F5F2E4] truncate">
                {tituloMovil}
              </span>
              <button
                type="button"
                onClick={cerrarYEnfocarTrigger}
                className="px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors
                  text-stone-700 dark:text-stone-200 bg-white dark:bg-[#2A2521] border border-stone-300 dark:border-[#4A413B]
                  hover:bg-stone-100 dark:hover:bg-[#352F2A]
                  active:bg-stone-200 dark:active:bg-[#403933]
                  focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro
                  disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Cerrar
              </button>
            </div>

            {/* Campo de búsqueda */}
            <div className="p-2.5 sm:p-2 border-b border-stone-200 dark:border-[#3A332E] bg-white dark:bg-[#24201D]">
              <input
                ref={inputBusquedaRef}
                type="text"
                value={busqueda}
                onChange={(evento) => setBusqueda(evento.target.value)}
                placeholder={placeholderBusqueda}
                aria-label={placeholderBusqueda}
                className="w-full px-3 py-2 sm:py-1.5 text-sm rounded-lg border transition-all
                  bg-stone-50 dark:bg-[#1A1715]
                  border-stone-300 dark:border-[#4A413B]
                  text-stone-900 dark:text-[#F5F2E4]
                  placeholder-stone-400 dark:placeholder-stone-500
                  hover:border-stone-400 dark:hover:border-[#63574F]
                  active:border-marca-canela dark:active:border-marca-canelaClaro
                  focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro focus-visible:border-marca-canela dark:focus-visible:border-marca-canelaClaro
                  disabled:opacity-50 disabled:cursor-not-allowed"
              />
            </div>

            {/* Lista de opciones */}
            <div
              id={listboxId}
              role="listbox"
              aria-label={tituloMovil}
              className="overflow-y-auto max-h-[55vh] sm:max-h-60 divide-y divide-stone-100 dark:divide-[#2F2925]"
            >
              {opcionesVisibles.length === 0 ? (
                <div className="px-4 py-6 text-center text-sm text-stone-500 dark:text-stone-400">
                  {mensajeVacio}
                </div>
              ) : (
                opcionesVisibles.map((opcion, indice) => {
                  const esSeleccionada = opcion.id === valor;
                  const estaActiva = indice === indiceActivo;

                  return (
                    <button
                      key={`${opcion.id}-${indice}`}
                      ref={(el) => {
                        opcionesRefs.current[indice] = el;
                      }}
                      type="button"
                      role="option"
                      aria-selected={esSeleccionada}
                      onMouseEnter={() => setIndiceActivo(indice)}
                      onClick={() => seleccionarOpcion(opcion.id)}
                      className={`w-full text-left px-4 py-2.5 sm:px-3 sm:py-2 min-h-[44px] sm:min-h-0 flex items-center justify-between gap-2 transition-colors
                        focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro
                        active:bg-marca-canela/15 dark:active:bg-marca-canelaClaro/20
                        disabled:opacity-50 disabled:cursor-not-allowed
                        ${
                          esSeleccionada
                            ? 'bg-marca-canela/15 dark:bg-marca-canelaClaro/20 text-marca-canela dark:text-marca-canelaClaro'
                            : estaActiva
                              ? 'bg-stone-100 dark:bg-[#2F2A26] text-stone-900 dark:text-[#F5F2E4]'
                              : 'bg-transparent text-stone-800 dark:text-[#F5F2E4] hover:bg-stone-100 dark:hover:bg-[#2F2A26]'
                        }`}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold truncate">
                          {opcion.etiqueta}
                        </span>
                        {opcion.detalle && (
                          <span className="block text-xs text-stone-600 dark:text-stone-400 truncate mt-0.5">
                            {opcion.detalle}
                          </span>
                        )}
                      </span>
                      {opcion.badge && (
                        <span className="shrink-0 text-[11px] font-semibold px-2 py-0.5 rounded-md bg-stone-100 dark:bg-[#322C28] text-stone-700 dark:text-stone-200 border border-stone-200 dark:border-[#4A413B]">
                          {opcion.badge}
                        </span>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
