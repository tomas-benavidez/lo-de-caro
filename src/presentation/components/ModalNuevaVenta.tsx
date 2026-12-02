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

  const selectClienteRef = useRef<HTMLSelectElement>(null);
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
      selectClienteRef.current?.focus();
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
    selectClienteRef.current?.focus();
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

  if (!abierto) return null;

  const estiloInput =
    'w-full bg-white border border-stone-300 rounded-xl p-2.5 text-sm text-stone-900 placeholder:text-stone-400 ' +
    'hover:border-marca-canela active:border-marca-canela ' +
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela focus-visible:border-marca-canela ' +
    'disabled:bg-stone-100 disabled:opacity-50 disabled:cursor-not-allowed ' +
    'transition-all duration-150';

  const productoAAgregar = mapaProductos.get(productoAAgregarId);

  return (
    <div
      className="fixed inset-0 z-50 bg-stone-900/50 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-modal-venta"
      onClick={(e) => {
        if (e.target === e.currentTarget && !guardando) handleCerrarYLimpiar();
      }}
    >
      <div
        className="relative w-full max-w-lg bg-white/95 backdrop-blur-md rounded-2xl shadow-2xl border border-marca-canela/25 overflow-hidden flex flex-col max-h-[94vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Franja superior con acento en gradiente de marca */}
        <div className="h-1.5 w-full bg-gradient-to-r from-marca-tomate via-marca-canela to-marca-otono shrink-0" />

        {/* Cabecera */}
        <div className="px-5 py-4 border-b border-stone-200/80 flex items-center justify-between bg-stone-50/80 shrink-0 relative">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-marca-canela/10 border border-marca-canela/20 flex items-center justify-center text-marca-canela shrink-0">
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" />
              </svg>
            </div>
            <div>
              <h2 id="titulo-modal-venta" className="font-titular font-bold text-stone-900 text-lg sm:text-xl">
                {ventaAEditar ? 'Editar Venta de Mostrador' : 'Nueva Venta de Mostrador'}
              </h2>
              <p className="text-xs text-stone-500">
                {ventaAEditar
                  ? 'Actualizá fecha, método de pago o detalle del pedido'
                  : 'Salida de congelados y cobro al cliente'}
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
            className="min-h-[40px] min-w-[40px] flex items-center justify-center text-stone-400 hover:text-stone-700 hover:bg-stone-200/60 active:bg-stone-200 active:scale-95 rounded-xl transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela disabled:opacity-50 disabled:pointer-events-none"
          >
            <span className="text-xl leading-none font-bold" aria-hidden="true">&times;</span>
          </button>
        </div>

        {/* Contenido del formulario */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 space-y-4">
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

          {esVentaSaldadaCtaCte && (
            <div
              role="status"
              className="p-3 bg-amber-50 border border-amber-300/80 rounded-xl text-xs text-amber-950 space-y-0.5"
            >
              <p className="font-bold">Venta saldada desde Cuenta Corriente</p>
              <p className="text-[11px] text-amber-900">
                Solo podés editar la fecha, el método de pago o ítems sin alterar el importe total ni el cliente. Para cambiar el total o reabrirla, anulá o editá el cobro primero.
              </p>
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

          {/* 1. Cliente y Fecha */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="select-cliente" className="text-xs font-bold text-stone-700">
                  Cliente
                </label>
                {onAbrirNuevoCliente && (
                  <button
                    type="button"
                    onClick={onAbrirNuevoCliente}
                    disabled={guardando || esVentaSaldadaCtaCte}
                    className="text-[11px] text-marca-canela font-semibold hover:underline active:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela disabled:opacity-50 disabled:cursor-not-allowed rounded px-1"
                  >
                    + Nuevo cliente
                  </button>
                )}
              </div>
              <select
                id="select-cliente"
                ref={selectClienteRef}
                value={clienteId}
                onChange={(e) => setClienteId(e.target.value)}
                disabled={guardando || esVentaSaldadaCtaCte}
                className={estiloInput}
              >
                <option value="">Cliente Mostrador (Ocasional)</option>
                {clientes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nombreApellido} {c.saldoPendiente > 0 ? `(Debe $${c.saldoPendiente})` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="input-fecha-venta" className="block text-xs font-bold text-stone-700 mb-1">
                Fecha *
              </label>
              <input
                id="input-fecha-venta"
                type="date"
                value={fecha}
                onChange={(e) => setFecha(e.target.value)}
                disabled={guardando}
                className={estiloInput}
                required
              />
            </div>
          </div>

          {/* 2. Sección para agregar productos a la canasta */}
          <div className="bg-white p-3 rounded-xl border border-stone-200 space-y-3">
            <h3 className="text-xs font-bold text-stone-800">Agregar Plato a la Venta</h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-end">
              <div className="sm:col-span-2">
                <label htmlFor="select-producto-agregar" className="block text-[11px] font-semibold text-stone-600 mb-1">
                  Plato del Freezer
                </label>
                <select
                  id="select-producto-agregar"
                  value={productoAAgregarId}
                  onChange={(e) => setProductoAAgregarId(e.target.value)}
                  disabled={guardando || productos.length === 0}
                  className={estiloInput}
                >
                  {productos.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nombre} — Freezer: {p.stockActual} {p.unidadVenta} (${p.precioLista})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="input-cantidad-agregar" className="block text-[11px] font-semibold text-stone-600 mb-1">
                  Cantidad
                </label>
                <div className="flex gap-1">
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
                    className={estiloInput}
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
              <p className="text-[11px] text-stone-500">
                Stock actual en freezer:{' '}
                <span
                  className={`font-semibold ${
                    productoAAgregar.stockActual <= 0
                      ? 'text-marca-tomate'
                      : productoAAgregar.stockActual <= productoAAgregar.stockMinimo
                      ? 'text-marca-otono'
                      : 'text-stone-700'
                  }`}
                >
                  {productoAAgregar.stockActual} {productoAAgregar.unidadVenta}
                </span>{' '}
                | Precio lista: ${productoAAgregar.precioLista.toLocaleString('es-AR')}
              </p>
            )}
          </div>

          {/* 3. Canasta de productos seleccionados */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-bold text-stone-700">
                Productos en el Pedido ({items.length})
              </span>
            </div>

            {items.length === 0 ? (
              <div className="p-4 bg-white rounded-xl border border-dashed border-stone-300 text-center text-xs text-stone-400">
                No hay productos en el pedido. Seleccioná un plato arriba y presioná "+ Sumar".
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
                      className={`p-3 bg-white rounded-xl border transition-all ${
                        insuficiente ? 'border-marca-otono/60 bg-amber-50/30' : 'border-stone-200'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-bold text-stone-900 truncate">
                            {prod?.nombre || 'Producto'}
                          </p>
                          <div className="flex items-center gap-2 mt-0.5 text-[11px]">
                            <span className="text-stone-500">
                              Freezer: {prod?.stockActual ?? 0} {prod?.unidadVenta}
                            </span>
                            {insuficiente && (
                              <span className="text-marca-otono font-semibold bg-orange-100/70 px-1.5 py-0.5 rounded text-[10px]">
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
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center text-stone-400 hover:text-marca-tomate hover:bg-red-50 active:scale-95 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-tomate disabled:opacity-50 disabled:cursor-not-allowed rounded-lg"
                        >
                          🗑️
                        </button>
                      </div>

                      <div className="mt-2 pt-2 border-t border-stone-100 flex items-center justify-between gap-2 flex-wrap">
                        {/* Controles de cantidad */}
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] text-stone-500 font-medium">Cant:</span>
                          <button
                            type="button"
                            onClick={() => handleModificarCantidad(it.productoId, -1)}
                            disabled={guardando || it.cantidad <= 0.01}
                            aria-label={`Disminuir cantidad de ${prod?.nombre || 'producto'}`}
                            className="w-7 h-7 flex items-center justify-center bg-stone-100 hover:bg-stone-200 active:bg-stone-300 rounded text-xs font-bold text-stone-700 disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela transition-colors"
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
                            className="w-14 bg-stone-50 border border-stone-200 rounded px-1.5 py-1 text-xs font-bold text-stone-800 text-center hover:border-marca-canela active:border-marca-canela focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela disabled:opacity-50 disabled:bg-stone-100 disabled:cursor-not-allowed"
                          />
                          <button
                            type="button"
                            onClick={() => handleModificarCantidad(it.productoId, 1)}
                            disabled={guardando}
                            aria-label={`Aumentar cantidad de ${prod?.nombre || 'producto'}`}
                            className="w-7 h-7 flex items-center justify-center bg-stone-100 hover:bg-stone-200 active:bg-stone-300 rounded text-xs font-bold text-stone-700 disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela transition-colors"
                          >
                            +
                          </button>
                          <span className="text-[11px] text-stone-500">{prod?.unidadVenta}</span>
                        </div>

                        {/* Precio unitario cobrado */}
                        <div className="flex items-center gap-1.5">
                          <label
                            htmlFor={`input-precio-${it.productoId}`}
                            className="text-[11px] text-stone-500 font-medium"
                          >
                            Precio u:
                          </label>
                          <div className="relative w-24">
                            <span className="absolute left-2 top-2 text-[11px] text-stone-400">$</span>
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
                              className="w-full bg-stone-50 border border-stone-200 rounded pl-5 pr-2 py-1 text-xs text-stone-800 text-right hover:border-marca-canela active:border-marca-canela focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela disabled:opacity-50 disabled:bg-stone-100 disabled:cursor-not-allowed"
                            />
                          </div>
                        </div>

                        {/* Subtotal */}
                        <div className="text-right">
                          <span className="text-xs font-bold text-marca-canela">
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
          <div className="bg-white p-3 rounded-xl border border-stone-200 space-y-3">
            <div>
              <label className="block text-xs font-bold text-stone-700 mb-1.5">
                Estado de Cobranza *
              </label>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setEstadoCobranza('Cobrado')}
                  disabled={guardando || esVentaSaldadaCtaCte}
                  className={`py-2 px-2 rounded-lg text-xs font-semibold border transition-all min-h-[44px] flex items-center justify-center text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela disabled:opacity-50 disabled:cursor-not-allowed ${
                    estadoCobranza === 'Cobrado'
                      ? 'bg-marca-lima text-stone-900 border-[#9eb754] shadow-sm hover:bg-[#b5ce65] active:bg-[#a7c258]'
                      : 'bg-white text-stone-700 border-stone-300 hover:border-stone-400 active:bg-stone-50'
                  }`}
                >
                  ✓ Cobrado
                </button>
                <button
                  type="button"
                  onClick={() => setEstadoCobranza('Pendiente')}
                  disabled={guardando || esVentaSaldadaCtaCte}
                  className={`py-2 px-2 rounded-lg text-xs font-semibold border transition-all min-h-[44px] flex items-center justify-center text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela disabled:opacity-50 disabled:cursor-not-allowed ${
                    estadoCobranza === 'Pendiente'
                      ? 'bg-marca-otono text-white border-marca-otono shadow-sm hover:bg-[#d35d24] active:bg-[#bf521d]'
                      : 'bg-white text-stone-700 border-stone-300 hover:border-stone-400 active:bg-stone-50'
                  }`}
                >
                  ⏳ Pendiente
                </button>
                <button
                  type="button"
                  onClick={() => setEstadoCobranza('Regalo')}
                  disabled={guardando || esVentaSaldadaCtaCte}
                  className={`py-2 px-2 rounded-lg text-xs font-semibold border transition-all min-h-[44px] flex items-center justify-center text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela disabled:opacity-50 disabled:cursor-not-allowed ${
                    estadoCobranza === 'Regalo'
                      ? 'bg-purple-600 text-white border-purple-600 shadow-sm hover:bg-purple-700 active:bg-purple-800'
                      : 'bg-white text-stone-700 border-stone-300 hover:border-stone-400 active:bg-stone-50'
                  }`}
                >
                  🎁 Regalo
                </button>
              </div>
            </div>

            {/* Método de pago (solo si es Cobrado) */}
            {estadoCobranza === 'Cobrado' && (
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1.5">
                  Método de Pago *
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setMetodoPago('Efectivo')}
                    disabled={guardando}
                    className={`py-2 px-3 rounded-lg text-xs font-semibold border transition-all min-h-[44px] flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela disabled:opacity-50 disabled:cursor-not-allowed ${
                      metodoPago === 'Efectivo'
                        ? 'bg-marca-canela text-white border-marca-canela shadow-sm hover:bg-[#8e5230] active:bg-[#7b4629]'
                        : 'bg-white text-stone-700 border-stone-300 hover:border-stone-400 active:bg-stone-50'
                    }`}
                  >
                    💵 Efectivo
                  </button>
                  <button
                    type="button"
                    onClick={() => setMetodoPago('Transferencia')}
                    disabled={guardando}
                    className={`py-2 px-3 rounded-lg text-xs font-semibold border transition-all min-h-[44px] flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela disabled:opacity-50 disabled:cursor-not-allowed ${
                      metodoPago === 'Transferencia'
                        ? 'bg-marca-canela text-white border-marca-canela shadow-sm hover:bg-[#8e5230] active:bg-[#7b4629]'
                        : 'bg-white text-stone-700 border-stone-300 hover:border-stone-400 active:bg-stone-50'
                    }`}
                  >
                    📱 Transferencia
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Advertencia de stock insuficiente */}
          {hayStockInsuficiente && (
            <div className="p-3 bg-amber-50 border border-marca-otono/60 rounded-xl space-y-2 text-xs">
              <div className="flex items-start gap-2 text-marca-otono font-bold">
                <span>⚠️</span>
                <span>Stock insuficiente en freezer para uno o más productos.</span>
              </div>
              <p className="text-stone-600 text-[11px]">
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
                  className="rounded text-marca-canela hover:border-marca-canela active:border-marca-canela focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela disabled:opacity-50 disabled:cursor-not-allowed min-h-[20px] min-w-[20px]"
                />
                <span className="font-semibold text-stone-800 text-[11px]">
                  Confirmar venta y descontar stock igualmente
                </span>
              </label>
            </div>
          )}

          {/* Resumen Total */}
          <div className="bg-stone-900 text-white p-3.5 rounded-xl flex items-center justify-between">
            <div>
              <span className="text-xs text-stone-300">Total de la Venta</span>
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
          <div className="pt-3 border-t border-stone-200/80 flex items-center justify-end gap-2.5">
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
