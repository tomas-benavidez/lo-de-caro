import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Producto } from '../../domain/models/producto.ts';
import { Cliente } from '../../domain/models/cliente.ts';
import {
  Venta,
  NuevaVentaInput,
  EstadoCobranza,
  MetodoPago,
} from '../../domain/models/venta.ts';
import {
  calcularTotalVenta,
  verificarDisponibilidadStock,
} from '../../domain/services/ventaServicio.ts';
import { obtenerFechaHoyLocal } from '../../domain/utils/fechas.ts';
import { useBorradorFormulario } from '../hooks/useBorradorFormulario.ts';
import { Boton } from './Boton.tsx';
import { SelectorBuscable, OpcionSelector } from './SelectorBuscable.tsx';

function formatearMoneda(valor: number): string {
  return new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(valor);
}

export interface ItemVentaSeleccionado {
  productoId: string;
  cantidad: number;
  precioUnitario: number;
}

interface ItemVentaForm extends ItemVentaSeleccionado {
  cantidadTexto: string;
  precioUnitarioTexto: string;
}

interface BorradorNuevaVenta {
  clienteId: string;
  fecha: string;
  estadoCobranza: EstadoCobranza;
  metodoPago: MetodoPago;
  items: ItemVentaForm[];
}

export interface ModalNuevaVentaProps {
  abierto: boolean;
  ventaAEditar?: Venta | null;
  clienteRecienCreadoId?: string | null;
  clientes: Cliente[];
  productos: Producto[];
  onCerrar: () => void;
  onGuardar: (venta: NuevaVentaInput) => Promise<void>;
  onAbrirNuevoCliente?: () => void;
}

export const ModalNuevaVenta: React.FC<ModalNuevaVentaProps> = ({
  abierto,
  ventaAEditar = null,
  clienteRecienCreadoId = null,
  clientes,
  productos,
  onCerrar,
  onGuardar,
  onAbrirNuevoCliente,
}) => {
  const [clienteId, setClienteId] = useState<string>('');
  const [fecha, setFecha] = useState<string>('');
  const [estadoCobranza, setEstadoCobranza] = useState<EstadoCobranza>('Cobrado');
  const [metodoPago, setMetodoPago] = useState<MetodoPago>('Efectivo');
  const [items, setItems] = useState<ItemVentaForm[]>([]);

  // Estado para el selector de producto a agregar
  const [productoAAgregarId, setProductoAAgregarId] = useState<string>('');
  const [cantidadAAgregar, setCantidadAAgregar] = useState<string>('1');

  const [confirmarStockInsuficiente, setConfirmarStockInsuficiente] = useState<boolean>(false);
  const [guardando, setGuardando] = useState<boolean>(false);
  const [errorValidacion, setErrorValidacion] = useState<string | null>(null);
  const [claveInicializada, setClaveInicializada] = useState<string | null>(null);

  const onCerrarRef = useRef(onCerrar);
  const snapshotInicialRef = useRef<string>('');
  const clienteCreadoAplicadoRef = useRef<string | null>(null);

  const claveBorrador = ventaAEditar ? `venta_${ventaAEditar.id}` : 'venta_nuevo';
  const esVentaSaldadaCtaCte = Boolean(
    ventaAEditar?.esCuentaCorriente && ventaAEditar.estadoPago === 'Cobrado'
  );
  const {
    borradorRestaurado,
    leerBorrador,
    guardarBorrador,
    limpiarBorrador,
    marcarBorradorRestaurado,
  } = useBorradorFormulario<BorradorNuevaVenta>(claveBorrador);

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

  // Inicialización de campos únicamente en transición abierto: false -> true o cambio de ventaAEditar
  useEffect(() => {
    if (!abierto) {
      setClaveInicializada(null);
      clienteCreadoAplicadoRef.current = null;
      marcarBorradorRestaurado(false);
      return;
    }

    if (claveInicializada === claveBorrador) return;

    const borrador = leerBorrador();
    const hoy = obtenerFechaHoyLocal();
    const iniciales: BorradorNuevaVenta = borrador
      ? {
          clienteId: borrador.clienteId || '',
          fecha: borrador.fecha || hoy,
          estadoCobranza: borrador.estadoCobranza || 'Cobrado',
          metodoPago: borrador.metodoPago || 'Efectivo',
          items: Array.isArray(borrador.items)
            ? borrador.items.map((it) => ({
                productoId: it.productoId,
                cantidad: it.cantidad,
                precioUnitario: it.precioUnitario,
                cantidadTexto: it.cantidadTexto ?? String(it.cantidad),
                precioUnitarioTexto: it.precioUnitarioTexto ?? String(it.precioUnitario),
              }))
            : [],
        }
      : ventaAEditar
      ? {
          clienteId: ventaAEditar.clienteId || '',
          fecha: ventaAEditar.fecha || hoy,
          estadoCobranza: ventaAEditar.estadoPago,
          metodoPago: ventaAEditar.metodoPago || 'Efectivo',
          items: ventaAEditar.items.map((it) => ({
            productoId: it.productoId,
            cantidad: it.cantidad,
            precioUnitario: it.precioUnitario,
            cantidadTexto: String(it.cantidad),
            precioUnitarioTexto: String(it.precioUnitario),
          })),
        }
      : {
          clienteId: '',
          fecha: hoy,
          estadoCobranza: 'Cobrado',
          metodoPago: 'Efectivo',
          items: [],
        };

    setClienteId(iniciales.clienteId);
    setFecha(iniciales.fecha);
    setEstadoCobranza(iniciales.estadoCobranza);
    setMetodoPago(iniciales.metodoPago);
    setItems(iniciales.items);
    setConfirmarStockInsuficiente(false);
    setErrorValidacion(null);
    setCantidadAAgregar('1');
    setProductoAAgregarId(productos.length > 0 ? productos[0].id : '');
    marcarBorradorRestaurado(Boolean(borrador));
    snapshotInicialRef.current = JSON.stringify(iniciales);
    setClaveInicializada(claveBorrador);

    const timer = setTimeout(() => {
      document.getElementById('select-cliente-venta')?.focus();
    }, 50);
    return () => clearTimeout(timer);
  }, [
    abierto,
    ventaAEditar,
    claveInicializada,
    claveBorrador,
    leerBorrador,
    marcarBorradorRestaurado,
    productos,
  ]);

  // Auto-seleccionar cliente recién creado desde el acceso rápido "+ Nuevo cliente"
  useEffect(() => {
    if (!abierto || !clienteRecienCreadoId) return;
    if (clienteCreadoAplicadoRef.current === clienteRecienCreadoId) return;
    if (clientes.some((c) => c.id === clienteRecienCreadoId)) {
      clienteCreadoAplicadoRef.current = clienteRecienCreadoId;
      setClienteId(clienteRecienCreadoId);
    }
  }, [abierto, clienteRecienCreadoId, clientes]);

  // Sincronizar selector de producto cuando llegan productos sin alterar el resto del formulario
  useEffect(() => {
    if (!abierto) return;
    if (productos.length > 0) {
      const existe = productos.some((p) => p.id === productoAAgregarId);
      if (!existe) {
        setProductoAAgregarId(productos[0].id);
      }
    } else if (productoAAgregarId !== '') {
      setProductoAAgregarId('');
    }
  }, [abierto, productos, productoAAgregarId]);

  // Persistir borrador mientras el usuario edita
  useEffect(() => {
    if (!abierto || claveInicializada !== claveBorrador) return;
    const actual: BorradorNuevaVenta = {
      clienteId,
      fecha,
      estadoCobranza,
      metodoPago,
      items,
    };
    if (JSON.stringify(actual) === snapshotInicialRef.current) return;
    guardarBorrador(actual);
  }, [
    abierto,
    claveInicializada,
    claveBorrador,
    clienteId,
    fecha,
    estadoCobranza,
    metodoPago,
    items,
    guardarBorrador,
  ]);

  // Soporte separado de tecla Escape
  useEffect(() => {
    if (!abierto) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !guardando) {
        handleCerrarYLimpiarRef.current();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [abierto, guardando]);

  const handleDescartarBorrador = () => {
    limpiarBorrador();
    const hoy = obtenerFechaHoyLocal();
    const defaults: BorradorNuevaVenta = ventaAEditar
      ? {
          clienteId: ventaAEditar.clienteId || '',
          fecha: ventaAEditar.fecha || hoy,
          estadoCobranza: ventaAEditar.estadoPago,
          metodoPago: ventaAEditar.metodoPago || 'Efectivo',
          items: ventaAEditar.items.map((it) => ({
            productoId: it.productoId,
            cantidad: it.cantidad,
            precioUnitario: it.precioUnitario,
            cantidadTexto: String(it.cantidad),
            precioUnitarioTexto: String(it.precioUnitario),
          })),
        }
      : {
          clienteId: '',
          fecha: hoy,
          estadoCobranza: 'Cobrado',
          metodoPago: 'Efectivo',
          items: [],
        };
    setClienteId(defaults.clienteId);
    setFecha(defaults.fecha);
    setEstadoCobranza(defaults.estadoCobranza);
    setMetodoPago(defaults.metodoPago);
    setItems(defaults.items);
    setConfirmarStockInsuficiente(false);
    setErrorValidacion(null);
    setCantidadAAgregar('1');
    snapshotInicialRef.current = JSON.stringify(defaults);
    document.getElementById('select-cliente-venta')?.focus();
  };

  // Mapa de productos por ID para acceso rápido
  const mapaProductos = useMemo(() => {
    return new Map<string, Producto>(productos.map((p) => [p.id, p]));
  }, [productos]);

  // Al editar una venta, devolvemos virtualmente sus cantidades previas al freezer para verificar disponibilidad real
  const productosConStockAjustado = useMemo(() => {
    if (!ventaAEditar) return productos;
    const previasPorProducto = new Map<string, number>();
    for (const it of ventaAEditar.items) {
      previasPorProducto.set(
        it.productoId,
        (previasPorProducto.get(it.productoId) ?? 0) + Number(it.cantidad || 0)
      );
    }
    return productos.map((p) => {
      const previa = previasPorProducto.get(p.id) ?? 0;
      return previa > 0
        ? { ...p, stockActual: Math.round((p.stockActual + previa) * 10000) / 10000 }
        : p;
    });
  }, [productos, ventaAEditar]);

  // Verificación de disponibilidad de stock en el freezer
  const disponibilidadStock = useMemo(() => {
    return verificarDisponibilidadStock(items, productosConStockAjustado);
  }, [items, productosConStockAjustado]);

  const hayStockInsuficiente = useMemo(() => {
    return disponibilidadStock.some((d) => !d.suficiente);
  }, [disponibilidadStock]);

  // Cálculo del monto total
  const totalVenta = useMemo(() => {
    return calcularTotalVenta(
      items.map((it) => ({ cantidad: it.cantidad, precioUnitario: it.precioUnitario })),
      estadoCobranza
    );
  }, [items, estadoCobranza]);

  const handleAgregarProducto = () => {
    if (!productoAAgregarId) return;
    const prod = mapaProductos.get(productoAAgregarId);
    if (!prod) return;

    const cant = parseFloat(cantidadAAgregar);
    if (isNaN(cant) || cant <= 0) {
      setErrorValidacion('La cantidad a agregar debe ser mayor a cero.');
      return;
    }

    setErrorValidacion(null);

    // Si ya existe el producto en la canasta, sumamos la cantidad
    setItems((prev) => {
      const existeIndex = prev.findIndex((it) => it.productoId === prod.id);
      if (existeIndex >= 0) {
        const copia = [...prev];
        const nuevaCantidad = Math.round((copia[existeIndex].cantidad + cant) * 1000) / 1000;
        copia[existeIndex] = {
          ...copia[existeIndex],
          cantidad: nuevaCantidad,
          cantidadTexto: nuevaCantidad.toString(),
        };
        return copia;
      }
      return [
        ...prev,
        {
          productoId: prod.id,
          cantidad: cant,
          cantidadTexto: cant.toString(),
          precioUnitario: prod.precioLista,
          precioUnitarioTexto: prod.precioLista.toString(),
        },
      ];
    });

    setCantidadAAgregar('1');
  };

  const handleModificarCantidad = (productoId: string, direccion: 1 | -1) => {
    setItems((prev) =>
      prev.map((it) => {
        if (it.productoId !== productoId) return it;
        const paso =
          direccion === 1
            ? 1
            : it.cantidad > 1
            ? -1
            : it.cantidad > 0.5
            ? -0.5
            : -0.1;
        const nueva = Math.max(0.01, Math.round((it.cantidad + paso) * 1000) / 1000);
        return {
          ...it,
          cantidad: nueva,
          cantidadTexto: nueva.toString(),
        };
      })
    );
  };

  const handleModificarCantidadTexto = (productoId: string, nuevaCantidadStr: string) => {
    const parsed = parseFloat(nuevaCantidadStr);
    const cantidad = nuevaCantidadStr.trim() === '' || isNaN(parsed) || parsed < 0 ? 0 : parsed;
    setItems((prev) =>
      prev.map((it) =>
        it.productoId === productoId
          ? { ...it, cantidadTexto: nuevaCantidadStr, cantidad }
          : it
      )
    );
  };

  const handleModificarPrecio = (productoId: string, nuevoPrecioStr: string) => {
    const parsed = parseFloat(nuevoPrecioStr);
    const precio = nuevoPrecioStr.trim() === '' || isNaN(parsed) || parsed < 0 ? 0 : parsed;
    setItems((prev) =>
      prev.map((it) =>
        it.productoId === productoId
          ? { ...it, precioUnitarioTexto: nuevoPrecioStr, precioUnitario: precio }
          : it
      )
    );
  };

  const handleEliminarItem = (productoId: string) => {
    setItems((prev) => prev.filter((it) => it.productoId !== productoId));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (items.length === 0) {
      setErrorValidacion('Agregá al menos un producto a la venta.');
      return;
    }

    const tieneCantidadInvalida = items.some((it) => {
      const cant = parseFloat(it.cantidadTexto);
      return it.cantidadTexto.trim() === '' || isNaN(cant) || cant <= 0;
    });
    if (tieneCantidadInvalida) {
      setErrorValidacion('La cantidad de cada producto debe ser mayor a cero.');
      return;
    }

    const tienePrecioInvalido = items.some((it) => {
      const precio = parseFloat(it.precioUnitarioTexto);
      return it.precioUnitarioTexto.trim() === '' || isNaN(precio) || precio < 0;
    });
    if (tienePrecioInvalido) {
      setErrorValidacion('Ingresá un precio unitario válido (mayor o igual a $0) para todos los productos.');
      return;
    }

    if (estadoCobranza === 'Pendiente' && !clienteId) {
      setErrorValidacion(
        'Para registrar una venta "Pendiente de cobro", debés seleccionar un cliente registrado.'
      );
      return;
    }

    if (esVentaSaldadaCtaCte && ventaAEditar) {
      if (
        totalVenta !== ventaAEditar.total ||
        estadoCobranza !== ventaAEditar.estadoPago ||
        (clienteId || null) !== (ventaAEditar.clienteId || null)
      ) {
        setErrorValidacion(
          'Esta venta ya fue saldada desde Cuenta Corriente. No podés modificar el cliente, estado de cobro ni el total sin anular o editar el cobro primero.'
        );
        return;
      }
    }

    if (hayStockInsuficiente && !confirmarStockInsuficiente) {
      setErrorValidacion(
        'Hay productos con stock insuficiente en el freezer. Marcá la casilla de confirmación si deseás registrarla igual.'
      );
      return;
    }

    setGuardando(true);
    setErrorValidacion(null);
    try {
      await onGuardar({
        fecha: fecha || obtenerFechaHoyLocal(),
        clienteId: clienteId || null,
        estadoPago: estadoCobranza,
        metodoPago,
        items: items.map((it) => ({
          productoId: it.productoId,
          cantidad: it.cantidad,
          precioUnitario: it.precioUnitario,
        })),
      });
      limpiarBorrador();
      onCerrarRef.current();
    } catch (err) {
      const mensaje = err instanceof Error ? err.message : 'Error al registrar la venta.';
      setErrorValidacion(mensaje);
    } finally {
      setGuardando(false);
    }
  };

  const opcionesClientes = useMemo<OpcionSelector[]>(
    () =>
      clientes.map((c) => ({
        id: c.id,
        etiqueta: c.nombreApellido,
        detalle: c.saldoPendiente > 0 ? `Debe ${formatearMoneda(c.saldoPendiente)}` : 'Al día',
      })),
    [clientes]
  );

  const opcionesProductos = useMemo<OpcionSelector[]>(
    () =>
      productos.map((p) => ({
        id: p.id,
        etiqueta: p.nombre,
        detalle: `En freezer: ${p.stockActual} ${p.unidadVenta} · ${formatearMoneda(p.precioLista)}`,
      })),
    [productos]
  );

  if (!abierto) return null;

  const estiloInput =
    'w-full bg-white dark:bg-[#1A1715] border border-stone-300 dark:border-[#4A413B] rounded-xl p-2.5 text-sm text-stone-900 dark:text-[#F5F2E4] placeholder:text-stone-400 dark:placeholder:text-stone-500 ' +
    'hover:border-stone-400 dark:hover:border-[#63574F] active:border-marca-canela dark:active:border-marca-canelaClaro ' +
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro focus-visible:border-marca-canela dark:focus-visible:border-marca-canelaClaro ' +
    'disabled:bg-stone-100 dark:disabled:bg-[#151210] disabled:text-stone-400 dark:disabled:text-stone-600 disabled:border-stone-200 dark:disabled:border-[#2E2824] disabled:cursor-not-allowed ' +
    'transition-colors duration-150';

  const productoAAgregar = mapaProductos.get(productoAAgregarId);

  return (
    <div
      className="fixed inset-0 z-50 bg-stone-900/60 dark:bg-black/75 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-modal-venta"
      onClick={(e) => {
        if (e.target === e.currentTarget && !guardando) handleCerrarYLimpiar();
      }}
    >
      <div
        className="relative w-full max-w-lg bg-white dark:bg-[#24201D] rounded-2xl shadow-2xl border border-stone-300 dark:border-[#3A332E] overflow-hidden flex flex-col max-h-[94vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Franja superior con acento en gradiente de marca */}
        <div className="h-1 w-full bg-gradient-to-r from-marca-tomate via-marca-canela to-marca-otono shrink-0" />

        {/* Cabecera */}
        <div className="px-5 py-3.5 border-b border-stone-200 dark:border-[#3A332E] flex items-center justify-between gap-3 bg-stone-50 dark:bg-[#1E1A17] shrink-0">
          <h2 id="titulo-modal-venta" className="font-titular font-bold text-stone-900 dark:text-[#F5F2E4] text-lg sm:text-xl leading-tight">
            {ventaAEditar ? 'Editar Venta de Mostrador' : 'Nueva Venta de Mostrador'}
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

        {/* Contenido del formulario */}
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

          {esVentaSaldadaCtaCte && (
            <div
              role="status"
              className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700/60 rounded-xl text-xs text-amber-950 dark:text-amber-200 space-y-0.5"
            >
              <p className="font-bold">Venta saldada desde Cuenta Corriente</p>
              <p className="text-[11px] text-amber-900 dark:text-amber-200/90">
                Solo podés editar la fecha, el método de pago o ítems sin alterar el importe total ni el cliente. Para cambiar el total o reabrirla, anulá o editá el cobro primero.
              </p>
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

          {/* 1. Cliente y Fecha */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="min-w-0">
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="select-cliente-venta" className="text-xs font-semibold text-stone-800 dark:text-[#E7E0D6]">
                  Cliente
                </label>
                {onAbrirNuevoCliente && (
                  <button
                    type="button"
                    onClick={onAbrirNuevoCliente}
                    disabled={guardando || esVentaSaldadaCtaCte}
                    className="text-[11px] text-marca-canela dark:text-marca-canelaClaro font-semibold hover:underline active:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro disabled:opacity-50 disabled:cursor-not-allowed rounded px-1"
                  >
                    + Nuevo cliente
                  </button>
                )}
              </div>
              <SelectorBuscable
                id="select-cliente-venta"
                opciones={opcionesClientes}
                valor={clienteId}
                onChange={setClienteId}
                permitirVacio
                etiquetaVacio="Venta mostrador (sin cliente)"
                disabled={guardando || esVentaSaldadaCtaCte}
                tituloMovil="Elegir cliente"
                placeholderBusqueda="Buscar cliente..."
              />
            </div>

            <div className="min-w-0">
              <label htmlFor="input-fecha-venta" className="block text-xs font-semibold text-stone-800 dark:text-[#E7E0D6] mb-1">
                Fecha *
              </label>
              <input
                id="input-fecha-venta"
                type="date"
                value={fecha}
                onChange={(e) => setFecha(e.target.value)}
                disabled={guardando}
                className={`${estiloInput} dark:[color-scheme:dark]`}
                required
              />
            </div>
          </div>

          {/* 2. Sección para agregar productos a la canasta */}
          <div className="bg-stone-50 dark:bg-[#1E1A17] p-3.5 rounded-xl border border-stone-200 dark:border-[#3A332E] space-y-3">
            <h3 className="text-xs font-bold text-stone-900 dark:text-[#F5F2E4]">Agregar Plato a la Venta</h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
              <div className="sm:col-span-2 min-w-0">
                <label htmlFor="select-producto-venta" className="block text-[11px] font-semibold text-stone-700 dark:text-[#D5CCC3] mb-1">
                  Plato del Freezer
                </label>
                <SelectorBuscable
                  id="select-producto-venta"
                  opciones={opcionesProductos}
                  valor={productoAAgregarId}
                  onChange={setProductoAAgregarId}
                  disabled={guardando || productos.length === 0}
                  tituloMovil="Elegir producto"
                  placeholderBusqueda="Buscar producto..."
                />
              </div>

              <div className="min-w-0">
                <label htmlFor="input-cantidad-agregar" className="block text-[11px] font-semibold text-stone-700 dark:text-[#D5CCC3] mb-1">
                  Cantidad
                </label>
                <div className="flex gap-1.5">
                  <input
                    id="input-cantidad-agregar"
                    type="number"
                    min="0.01"
                    step="any"
                    value={cantidadAAgregar}
                    onChange={(e) => setCantidadAAgregar(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAgregarProducto();
                      }
                    }}
                    disabled={guardando}
                    className={`${estiloInput} min-w-0`}
                  />
                  <Boton
                    type="button"
                    variante="primario"
                    tamano="chico"
                    onClick={handleAgregarProducto}
                    disabled={guardando || !productoAAgregarId}
                    className="shrink-0"
                  >
                    + Sumar
                  </Boton>
                </div>
              </div>
            </div>

            {productoAAgregar && (
              <p className="text-[11px] text-stone-600 dark:text-[#B8AFA6]">
                Stock actual en freezer:{' '}
                <span
                  className={`font-semibold ${
                    productoAAgregar.stockActual <= 0
                      ? 'text-marca-tomate dark:text-marca-tomateClaro'
                      : productoAAgregar.stockActual <= productoAAgregar.stockMinimo
                      ? 'text-marca-otono dark:text-orange-400'
                      : 'text-stone-800 dark:text-[#F5F2E4]'
                  }`}
                >
                  {productoAAgregar.stockActual} {productoAAgregar.unidadVenta}
                </span>{' '}
                | Precio de venta: ${productoAAgregar.precioLista.toLocaleString('es-AR')}
              </p>
            )}
          </div>

          {/* 3. Canasta de productos seleccionados */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-semibold text-stone-800 dark:text-[#E7E0D6]">
                Productos en el Pedido ({items.length})
              </span>
            </div>

            {items.length === 0 ? (
              <div className="p-4 bg-stone-50 dark:bg-[#1E1A17] rounded-xl border border-dashed border-stone-300 dark:border-[#4A413B] text-center text-xs text-stone-600 dark:text-[#B8AFA6]">
                No hay productos en el pedido. Seleccioná un plato arriba y presioná &ldquo;+ Sumar&rdquo;.
              </div>
            ) : (
              <div className="space-y-2">
                {items.map((it) => {
                  const prod = mapaProductos.get(it.productoId);
                  const subtotal = Math.round(it.cantidad * it.precioUnitario * 100) / 100;
                  const stockInfo = disponibilidadStock.find((d) => d.productoId === it.productoId);
                  const insuficiente = stockInfo && !stockInfo.suficiente;

                  return (
                    <div
                      key={it.productoId}
                      className={`p-3 rounded-xl border transition-colors ${
                        insuficiente
                          ? 'bg-amber-50/50 dark:bg-amber-950/30 border-marca-otono/60 dark:border-amber-700/60'
                          : 'bg-white dark:bg-[#1E1A17] border-stone-200 dark:border-[#3A332E]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-bold text-stone-900 dark:text-[#F5F2E4] truncate">
                            {prod?.nombre || 'Producto'}
                          </p>
                          <div className="flex items-center gap-2 mt-0.5 text-[11px]">
                            <span className="text-stone-600 dark:text-[#B8AFA6]">
                              Freezer: {prod?.stockActual ?? 0} {prod?.unidadVenta}
                            </span>
                            {insuficiente && (
                              <span className="text-marca-otono dark:text-orange-300 font-semibold bg-orange-100/80 dark:bg-orange-950/60 px-1.5 py-0.5 rounded text-[10px]">
                                Falta stock ({stockInfo?.remanente} {prod?.unidadVenta})
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Botón eliminar ítem */}
                        <button
                          type="button"
                          onClick={() => handleEliminarItem(it.productoId)}
                          disabled={guardando}
                          aria-label={`Quitar ${prod?.nombre} de la venta`}
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center text-stone-600 dark:text-[#B8AFA6] hover:text-marca-tomate dark:hover:text-marca-tomateClaro hover:bg-red-50 dark:hover:bg-red-950/40 active:bg-red-100 dark:active:bg-red-950/60 active:scale-95 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-tomate dark:focus-visible:ring-marca-tomateClaro disabled:opacity-50 disabled:cursor-not-allowed rounded-lg"
                        >
                          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                          </svg>
                        </button>
                      </div>

                      <div className="mt-2 pt-2 border-t border-stone-200 dark:border-[#3A332E] flex items-center justify-between gap-2 flex-wrap">
                        {/* Controles de cantidad */}
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] text-stone-600 dark:text-[#B8AFA6] font-medium">Cant:</span>
                          <button
                            type="button"
                            onClick={() => handleModificarCantidad(it.productoId, -1)}
                            disabled={guardando || it.cantidad <= 0.01}
                            aria-label={`Disminuir cantidad de ${prod?.nombre || 'producto'}`}
                            className="w-7 h-7 flex items-center justify-center bg-stone-100 dark:bg-[#2A2521] hover:bg-stone-200 dark:hover:bg-[#352F2A] active:bg-stone-300 dark:active:bg-[#403933] border border-stone-300 dark:border-[#4A413B] rounded text-xs font-bold text-stone-800 dark:text-[#F5F2E4] disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro transition-colors"
                          >
                            -
                          </button>
                          <input
                            id={`input-cantidad-item-${it.productoId}`}
                            name={`cantidadItem_${it.productoId}`}
                            aria-label={`Cantidad para ${prod?.nombre || 'producto'}`}
                            type="number"
                            min="0.01"
                            step="any"
                            value={it.cantidadTexto}
                            onChange={(e) => handleModificarCantidadTexto(it.productoId, e.target.value)}
                            disabled={guardando}
                            className="w-14 bg-white dark:bg-[#1A1715] border border-stone-300 dark:border-[#4A413B] rounded px-1.5 py-1 text-xs font-bold text-stone-900 dark:text-[#F5F2E4] text-center hover:border-stone-400 dark:hover:border-[#63574F] active:border-marca-canela dark:active:border-marca-canelaClaro focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro disabled:opacity-50 disabled:bg-stone-100 dark:disabled:bg-[#151210] disabled:cursor-not-allowed"
                          />
                          <button
                            type="button"
                            onClick={() => handleModificarCantidad(it.productoId, 1)}
                            disabled={guardando}
                            aria-label={`Aumentar cantidad de ${prod?.nombre || 'producto'}`}
                            className="w-7 h-7 flex items-center justify-center bg-stone-100 dark:bg-[#2A2521] hover:bg-stone-200 dark:hover:bg-[#352F2A] active:bg-stone-300 dark:active:bg-[#403933] border border-stone-300 dark:border-[#4A413B] rounded text-xs font-bold text-stone-800 dark:text-[#F5F2E4] disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro transition-colors"
                          >
                            +
                          </button>
                          <span className="text-[11px] text-stone-600 dark:text-[#B8AFA6]">{prod?.unidadVenta}</span>
                        </div>

                        {/* Precio unitario cobrado */}
                        <div className="flex items-center gap-1.5">
                          <label
                            htmlFor={`input-precio-${it.productoId}`}
                            className="text-[11px] text-stone-600 dark:text-[#B8AFA6] font-medium"
                          >
                            Precio u:
                          </label>
                          <div className="relative w-24">
                            <span className="absolute left-2 top-1.5 text-[11px] text-stone-500 dark:text-[#B8AFA6]">$</span>
                            <input
                              id={`input-precio-${it.productoId}`}
                              name={`precioUnitario_${it.productoId}`}
                              aria-label={`Precio unitario para ${prod?.nombre || 'producto'}`}
                              type="number"
                              min="0"
                              step="any"
                              value={it.precioUnitarioTexto}
                              onChange={(e) => handleModificarPrecio(it.productoId, e.target.value)}
                              disabled={guardando}
                              className="w-full bg-white dark:bg-[#1A1715] border border-stone-300 dark:border-[#4A413B] rounded pl-5 pr-2 py-1 text-xs text-stone-900 dark:text-[#F5F2E4] text-right hover:border-stone-400 dark:hover:border-[#63574F] active:border-marca-canela dark:active:border-marca-canelaClaro focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro disabled:opacity-50 disabled:bg-stone-100 dark:disabled:bg-[#151210] disabled:cursor-not-allowed"
                            />
                          </div>
                        </div>

                        {/* Subtotal */}
                        <div className="text-right">
                          <span className="text-xs font-bold text-marca-canela dark:text-marca-canelaClaro">
                            ${subtotal.toLocaleString('es-AR')}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* 4. Estado de Cobranza y Método de Pago */}
          <div className="bg-stone-50 dark:bg-[#1E1A17] p-3.5 rounded-xl border border-stone-200 dark:border-[#3A332E] space-y-3">
            <div>
              <label className="block text-xs font-semibold text-stone-800 dark:text-[#E7E0D6] mb-1.5">
                Estado de Cobranza *
              </label>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setEstadoCobranza('Cobrado')}
                  disabled={guardando || esVentaSaldadaCtaCte}
                  className={`py-2 px-2 rounded-xl text-xs font-semibold border transition-all min-h-[44px] flex items-center justify-center text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro disabled:opacity-50 disabled:cursor-not-allowed ${
                    estadoCobranza === 'Cobrado'
                      ? 'bg-marca-lima text-stone-900 border-[#9eb754] shadow-sm hover:bg-[#b5ce65] active:bg-[#a7c258]'
                      : 'bg-white dark:bg-[#1A1715] text-stone-800 dark:text-[#E7E0D6] border-stone-300 dark:border-[#4A413B] hover:border-stone-400 dark:hover:border-[#63574F] active:bg-stone-100 dark:active:bg-[#2F2A26]'
                  }`}
                >
                  Cobrado
                </button>
                <button
                  type="button"
                  onClick={() => setEstadoCobranza('Pendiente')}
                  disabled={guardando || esVentaSaldadaCtaCte}
                  className={`py-2 px-2 rounded-xl text-xs font-semibold border transition-all min-h-[44px] flex items-center justify-center text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro disabled:opacity-50 disabled:cursor-not-allowed ${
                    estadoCobranza === 'Pendiente'
                      ? 'bg-marca-otono text-white border-marca-otono shadow-sm hover:bg-[#d35d24] active:bg-[#bf521d]'
                      : 'bg-white dark:bg-[#1A1715] text-stone-800 dark:text-[#E7E0D6] border-stone-300 dark:border-[#4A413B] hover:border-stone-400 dark:hover:border-[#63574F] active:bg-stone-100 dark:active:bg-[#2F2A26]'
                  }`}
                >
                  Pendiente
                </button>
                <button
                  type="button"
                  onClick={() => setEstadoCobranza('Regalo')}
                  disabled={guardando || esVentaSaldadaCtaCte}
                  className={`py-2 px-2 rounded-xl text-xs font-semibold border transition-all min-h-[44px] flex items-center justify-center text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro disabled:opacity-50 disabled:cursor-not-allowed ${
                    estadoCobranza === 'Regalo'
                      ? 'bg-purple-600 text-white border-purple-600 shadow-sm hover:bg-purple-700 active:bg-purple-800'
                      : 'bg-white dark:bg-[#1A1715] text-stone-800 dark:text-[#E7E0D6] border-stone-300 dark:border-[#4A413B] hover:border-stone-400 dark:hover:border-[#63574F] active:bg-stone-100 dark:active:bg-[#2F2A26]'
                  }`}
                >
                  Regalo
                </button>
              </div>
            </div>

            {/* Método de pago (solo si es Cobrado) */}
            {estadoCobranza === 'Cobrado' && (
              <div>
                <label className="block text-xs font-semibold text-stone-800 dark:text-[#E7E0D6] mb-1.5">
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
            )}
          </div>

          {/* Advertencia de stock insuficiente */}
          {hayStockInsuficiente && (
            <div className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700/60 rounded-xl space-y-2 text-xs">
              <p className="text-amber-900 dark:text-amber-200 font-bold">
                Stock insuficiente en freezer para uno o más productos.
              </p>
              <p className="text-stone-700 dark:text-[#D5CCC3] text-[11px]">
                La venta continuará y el stock quedará en negativo o actualizado según la entrega real.
              </p>
              <label htmlFor="check-confirmar-stock-insuficiente" className="flex items-center gap-2 cursor-pointer pt-1">
                <input
                  id="check-confirmar-stock-insuficiente"
                  name="confirmarStockInsuficiente"
                  aria-label="Confirmar venta y descontar stock igualmente"
                  type="checkbox"
                  checked={confirmarStockInsuficiente}
                  onChange={(e) => setConfirmarStockInsuficiente(e.target.checked)}
                  disabled={guardando}
                  className="rounded border-stone-300 dark:border-[#4A413B] bg-white dark:bg-[#1A1715] text-marca-canela hover:border-stone-400 dark:hover:border-[#63574F] active:border-marca-canela focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro disabled:opacity-50 disabled:cursor-not-allowed min-h-[20px] min-w-[20px]"
                />
                <span className="font-semibold text-stone-800 dark:text-[#E7E0D6] text-[11px]">
                  Confirmar venta y descontar stock igualmente
                </span>
              </label>
            </div>
          )}

          {/* Resumen Total */}
          <div className="bg-stone-900 dark:bg-[#1A1715] border border-stone-800 dark:border-[#3A332E] text-white p-3.5 rounded-xl flex items-center justify-between">
            <div>
              <span className="text-xs text-stone-300 dark:text-[#B8AFA6]">Total de la Venta</span>
              {estadoCobranza === 'Regalo' && (
                <span className="block text-[11px] text-purple-300 font-semibold">
                  (Regalo / Degustación)
                </span>
              )}
              {estadoCobranza === 'Pendiente' && (
                <span className="block text-[11px] text-amber-300 font-semibold">
                  (Pasa a Cuenta Corriente)
                </span>
              )}
            </div>
            <div className="text-right">
              <span className="text-xl font-bold text-marca-beige">
                ${totalVenta.toLocaleString('es-AR')}
              </span>
            </div>
          </div>

          {/* Botones de acción */}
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
              disabled={guardando || items.length === 0}
            >
              {guardando
                ? 'Guardando...'
                : ventaAEditar
                ? 'Guardar Cambios'
                : 'Confirmar Venta'}
            </Boton>
          </div>
        </form>
      </div>
    </div>
  );
};
