import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Usuario } from '../../domain/models/auth.ts';
import { MateriaPrima } from '../../domain/models/materiaPrima.ts';
import { Producto, AjusteStockProductoInput } from '../../domain/models/producto.ts';
import { LoteProduccion } from '../../domain/models/loteProduccion.ts';
import { Venta, NuevaVentaInput } from '../../domain/models/venta.ts';
import {
  Cliente,
  NuevoClienteInput,
  PagoCliente,
  RegistroPagoClienteInput,
} from '../../domain/models/cliente.ts';
import { useMateriasPrimas } from '../hooks/useMateriasPrimas.ts';
import { useProductosRecetas } from '../hooks/useProductosRecetas.ts';
import { useProduccion } from '../hooks/useProduccion.ts';
import { useVentasCobranzas } from '../hooks/useVentasCobranzas.ts';
import { limpiarTodosLosBorradores } from '../hooks/useBorradorFormulario.ts';
import { useTema } from '../hooks/useTema.ts';
import { ListaMateriasPrimas } from './ListaMateriasPrimas.tsx';
import { ListaRecetas } from './ListaRecetas.tsx';
import { ListaProduccion } from './ListaProduccion.tsx';
import { ListaVentasCobranzas } from './ListaVentasCobranzas.tsx';
import { ListaGastos } from './ListaGastos.tsx';
import { TableroFinanzas } from './TableroFinanzas.tsx';
import { ModalNuevaMateriaPrima } from './ModalNuevaMateriaPrima.tsx';
import { ModalReceta } from './ModalReceta.tsx';
import { ModalRegistroProduccion } from './ModalRegistroProduccion.tsx';
import { ModalAjusteStockProducto } from './ModalAjusteStockProducto.tsx';
import { ModalNuevaVenta } from './ModalNuevaVenta.tsx';
import { ModalNuevoCliente } from './ModalNuevoCliente.tsx';
import { ModalCobrarDeuda } from './ModalCobrarDeuda.tsx';
import { ModalNuevoGasto } from './ModalNuevoGasto.tsx';
import { ModalConfirmacion } from './ModalConfirmacion.tsx';
import { ModalEditarCliente } from './ModalEditarCliente.tsx';
import { ModalConfiguracionGastoFijo } from './ModalConfiguracionGastoFijo.tsx';
import {
  configuracionRepositorio,
  ConfiguracionNegocio,
  META_MENSUAL_DEFAULT,
} from '../../infrastructure/repositories/configuracionRepositorio.ts';
import { Gasto, NuevoGastoInput } from '../../domain/models/gasto.ts';
import { useGastos } from '../hooks/useGastos.ts';

export type PestanaActiva = 'materiasPrimas' | 'recetas' | 'produccion' | 'ventas' | 'gastos' | 'finanzas';

const CLAVE_UI_ESTADO = 'lo_de_caro_ui_estado';

const PESTANAS_VALIDAS: readonly PestanaActiva[] = [
  'materiasPrimas',
  'recetas',
  'produccion',
  'ventas',
  'gastos',
  'finanzas',
];

type TipoModalPersistido =
  | 'insumo'
  | 'receta'
  | 'produccion'
  | 'ajusteStock'
  | 'venta'
  | 'nuevoCliente'
  | 'editarCliente'
  | 'cobrarDeuda'
  | 'editarPago'
  | 'gasto'
  | 'gastoFijo';

interface ModalActivoPersistido {
  tipo: TipoModalPersistido;
  entidadId?: string | null;
  productoIdAProducir?: string | null;
}

interface EstadoUiPersistido {
  pestana: PestanaActiva;
  modalActivo: ModalActivoPersistido | null;
}

function leerEstadoUiPersistido(): EstadoUiPersistido {
  const porDefecto: EstadoUiPersistido = { pestana: 'materiasPrimas', modalActivo: null };
  try {
    if (typeof window === 'undefined' || !window.localStorage) return porDefecto;
    const raw = window.localStorage.getItem(CLAVE_UI_ESTADO);
    if (!raw) return porDefecto;
    const parsed = JSON.parse(raw) as Partial<EstadoUiPersistido>;
    const pestana =
      parsed.pestana && PESTANAS_VALIDAS.includes(parsed.pestana)
        ? parsed.pestana
        : 'materiasPrimas';
    const modalActivo =
      parsed.modalActivo && typeof parsed.modalActivo.tipo === 'string'
        ? parsed.modalActivo
        : null;
    return { pestana, modalActivo };
  } catch {
    return porDefecto;
  }
}

function guardarEstadoUiPersistido(estado: EstadoUiPersistido): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(CLAVE_UI_ESTADO, JSON.stringify(estado));
  } catch {
    // Ignorar errores de cuota o modo privado
  }
}

function limpiarEstadoUiPersistido(): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.removeItem(CLAVE_UI_ESTADO);
  } catch {
    // Ignorar errores de almacenamiento
  }
}

export interface PanelPrincipalProps {
  usuario: Usuario;
  onCerrarSesion: () => Promise<void>;
}

interface ModuloNavegacion {
  id: PestanaActiva;
  labelDesktop: string;
  labelMobile: string;
  icono: (activo: boolean) => React.ReactNode;
}

const MODULOS: ModuloNavegacion[] = [
  {
    id: 'materiasPrimas',
    labelDesktop: 'Insumos',
    labelMobile: 'Insumos',
    icono: (activo) => (
      <svg
        className="w-5 h-5 shrink-0"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth={activo ? 2.2 : 1.8}
        aria-hidden="true"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4"
        />
      </svg>
    ),
  },
  {
    id: 'recetas',
    labelDesktop: 'Recetas',
    labelMobile: 'Recetas',
    icono: (activo) => (
      <svg
        className="w-5 h-5 shrink-0"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth={activo ? 2.2 : 1.8}
        aria-hidden="true"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"
        />
      </svg>
    ),
  },
  {
    id: 'produccion',
    labelDesktop: 'Producción',
    labelMobile: 'Cocina',
    icono: (activo) => (
      <svg
        className="w-5 h-5 shrink-0"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth={activo ? 2.2 : 1.8}
        aria-hidden="true"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M17.657 18.657A8 8 0 016.343 7.343S7 9 9 10c0-2 .5-5 2.986-7C14 5 16.09 5.777 17.656 7.343a7.975 7.975 0 010 11.314z"
        />
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M9.879 16.121A3 3 0 1012.015 11L11 14H9c0 .768.293 1.536.879 2.121z"
        />
      </svg>
    ),
  },
  {
    id: 'ventas',
    labelDesktop: 'Ventas',
    labelMobile: 'Ventas',
    icono: (activo) => (
      <svg
        className="w-5 h-5 shrink-0"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth={activo ? 2.2 : 1.8}
        aria-hidden="true"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z"
        />
      </svg>
    ),
  },
  {
    id: 'gastos',
    labelDesktop: 'Gastos',
    labelMobile: 'Gastos',
    icono: (activo) => (
      <svg
        className="w-5 h-5 shrink-0"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth={activo ? 2.2 : 1.8}
        aria-hidden="true"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M9 14l6-6m-5.5.5h.01m4.99 5h.01M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16l3.5-2 3.5 2 3.5-2 3.5 2z"
        />
      </svg>
    ),
  },
  {
    id: 'finanzas',
    labelDesktop: 'Finanzas',
    labelMobile: 'Finanzas',
    icono: (activo) => (
      <svg
        className="w-5 h-5 shrink-0"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth={activo ? 2.2 : 1.8}
        aria-hidden="true"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"
        />
      </svg>
    ),
  },
];

const obtenerFondosPestana = (p: PestanaActiva) => {
  switch (p) {
    case 'materiasPrimas':
    case 'recetas':
      return {
        mobile: '/backgrounds/back_mobile_1.png',
        desktop: '/backgrounds/back_desktop_1.png',
      };
    case 'produccion':
    case 'ventas':
      return {
        mobile: '/backgrounds/back_mobile_2.png',
        desktop: '/backgrounds/back_desktop_2.png',
      };
    case 'gastos':
    case 'finanzas':
      return {
        mobile: '/backgrounds/back_mobile_3.png',
        desktop: '/backgrounds/back_desktop_3.png',
      };
  }
};

/**
 * Panel Principal de Gestión para "Lo de Caro".
 * Solo se monta en el árbol de React cuando existe una sesión autenticada.
 */
export const PanelPrincipal: React.FC<PanelPrincipalProps> = ({
  usuario,
  onCerrarSesion,
}) => {
  const { esOscuro, alternarTema } = useTema();
  const estadoInicialUi = useMemo(() => leerEstadoUiPersistido(), []);

  const [cerrandoSesion, setCerrandoSesion] = useState(false);
  const [pestana, setPestana] = useState<PestanaActiva>(estadoInicialUi.pestana);
  const [modalPendienteRestaurar, setModalPendienteRestaurar] =
    useState<ModalActivoPersistido | null>(estadoInicialUi.modalActivo);

  const [modalInsumoAbierto, setModalInsumoAbierto] = useState(false);
  const [materiaAEditar, setMateriaAEditar] = useState<MateriaPrima | null>(null);
  const [materiaAEliminar, setMateriaAEliminar] = useState<MateriaPrima | null>(null);
  const [confirmandoEliminacion, setConfirmandoEliminacion] = useState(false);
  const [errorEliminacion, setErrorEliminacion] = useState<string | null>(null);

  // Estados para el módulo de Recetas y Costeo
  const [modalRecetaAbierto, setModalRecetaAbierto] = useState(false);
  const [productoAEditar, setProductoAEditar] = useState<Producto | null>(null);
  const [productoADuplicar, setProductoADuplicar] = useState<Producto | null>(null);
  const [productoAEliminar, setProductoAEliminar] = useState<Producto | null>(null);
  const [confirmandoEliminacionReceta, setConfirmandoEliminacionReceta] = useState(false);
  const [errorEliminacionReceta, setErrorEliminacionReceta] = useState<string | null>(null);

  // Hook de ciclo de vida y datos para el módulo de materias primas
  const {
    materiasPrimas,
    cargando: cargandoMaterias,
    error: errorMaterias,
    recargar: recargarMaterias,
    crearMateriaPrima,
    actualizarMateriaPrima,
    eliminarMateriaPrima,
  } = useMateriasPrimas();

  // Hook de ciclo de vida y datos para el módulo de productos y recetas
  const {
    productos,
    cargando: cargandoRecetas,
    error: errorRecetas,
    recargar: recargarRecetas,
    crearProductoReceta,
    actualizarProductoReceta,
    ajustarStockProducto,
    eliminarProductoReceta,
  } = useProductosRecetas();

  // Estados para el módulo de Producción y Stock de Congelados
  const [modalProduccionAbierto, setModalProduccionAbierto] = useState(false);
  const [productoIdAProducir, setProductoIdAProducir] = useState<string | null>(null);
  const [loteAEditar, setLoteAEditar] = useState<LoteProduccion | null>(null);
  const [loteAEliminar, setLoteAEliminar] = useState<LoteProduccion | null>(null);
  const [confirmandoEliminacionLote, setConfirmandoEliminacionLote] = useState(false);
  const [errorEliminacionLote, setErrorEliminacionLote] = useState<string | null>(null);

  // Estados para Ajuste Manual de Stock de Congelados (SPEC-003.1)
  const [modalAjusteStockAbierto, setModalAjusteStockAbierto] = useState(false);
  const [productoAAjustarStock, setProductoAAjustarStock] = useState<Producto | null>(null);

  // Hook de ciclo de vida y datos para el módulo de producción
  const {
    lotes,
    cargando: cargandoProduccion,
    error: errorProduccion,
    recargar: recargarProduccion,
    registrarProduccion,
    editarLote,
    eliminarLote,
  } = useProduccion();

  // Estados para el módulo de Ventas y Cobranzas (SPEC-004)
  const [modalNuevaVentaAbierto, setModalNuevaVentaAbierto] = useState(false);
  const [ventaAEditar, setVentaAEditar] = useState<Venta | null>(null);
  const [clienteRecienCreadoId, setClienteRecienCreadoId] = useState<string | null>(null);
  const [modalNuevoClienteAbierto, setModalNuevoClienteAbierto] = useState(false);
  const [clienteAEditar, setClienteAEditar] = useState<Cliente | null>(null);
  const [clienteAEliminar, setClienteAEliminar] = useState<Cliente | null>(null);
  const [confirmandoEliminacionCliente, setConfirmandoEliminacionCliente] = useState(false);
  const [errorEliminacionCliente, setErrorEliminacionCliente] = useState<string | null>(null);
  const [modalCobrarDeudaAbierto, setModalCobrarDeudaAbierto] = useState(false);
  const [clienteACobrar, setClienteACobrar] = useState<Cliente | null>(null);
  const [pagoAEditar, setPagoAEditar] = useState<PagoCliente | null>(null);
  const [pagoAEliminar, setPagoAEliminar] = useState<PagoCliente | null>(null);
  const [confirmandoEliminacionPago, setConfirmandoEliminacionPago] = useState(false);
  const [errorEliminacionPago, setErrorEliminacionPago] = useState<string | null>(null);
  const [ventaAAnular, setVentaAAnular] = useState<Venta | null>(null);
  const [confirmandoAnulacionVenta, setConfirmandoAnulacionVenta] = useState(false);
  const [errorAnulacionVenta, setErrorAnulacionVenta] = useState<string | null>(null);

  // Hook de ciclo de vida y datos para el módulo de ventas y cobranzas
  const {
    ventas,
    clientes,
    pagosClientes,
    resumen: resumenVentas,
    cargando: cargandoVentas,
    error: errorVentas,
    recargar: recargarVentas,
    registrarVenta,
    editarVenta,
    anularVenta,
    crearCliente,
    actualizarCliente,
    eliminarCliente,
    cobrarDeudaCliente,
    editarPagoCliente,
    eliminarPagoCliente,
  } = useVentasCobranzas();

  // Estados para configuración persistida en Supabase (`public.configuracion`)
  const [configuracion, setConfiguracion] = useState<ConfiguracionNegocio>({
    gastoFijoPorcion: 0,
    metaMensualDefault: META_MENSUAL_DEFAULT,
    metasMensuales: {},
  });
  const [modalGastoFijoAbierto, setModalGastoFijoAbierto] = useState(false);

  // Estados para el módulo de Gastos y Egresos (SPEC-005)
  const [modalNuevoGastoAbierto, setModalNuevoGastoAbierto] = useState(false);
  const [gastoAEditar, setGastoAEditar] = useState<Gasto | null>(null);
  const [gastoAEliminar, setGastoAEliminar] = useState<Gasto | null>(null);
  const [confirmandoEliminacionGasto, setConfirmandoEliminacionGasto] = useState(false);
  const [errorEliminacionGasto, setErrorEliminacionGasto] = useState<string | null>(null);

  // Hook de ciclo de vida y datos para el módulo de gastos
  const {
    gastos,
    resumen: resumenGastos,
    cargando: cargandoGastos,
    error: errorGastos,
    recargar: recargarGastos,
    registrarGasto,
    editarGasto,
    eliminarGasto,
  } = useGastos();

  // Cargar configuración persistida desde Supabase al montar el panel
  useEffect(() => {
    let montado = true;
    configuracionRepositorio
      .obtenerConfiguracion()
      .then((cfg) => {
        if (montado) {
          setConfiguracion(cfg);
        }
      })
      .catch(() => {
        // Mantener valores por defecto si falla la lectura inicial
      });
    return () => {
      montado = false;
    };
  }, []);

  // Restaurar modal activo pendiente una vez que su lista asociada terminó de cargar
  useEffect(() => {
    if (!modalPendienteRestaurar) return;

    const { tipo, entidadId, productoIdAProducir: prodInicial } = modalPendienteRestaurar;

    switch (tipo) {
      case 'insumo': {
        if (!entidadId) {
          setMateriaAEditar(null);
          setModalInsumoAbierto(true);
          setModalPendienteRestaurar(null);
          return;
        }
        if (cargandoMaterias) return;
        const encontrada = materiasPrimas.find((m) => m.id === entidadId) || null;
        if (encontrada) {
          setMateriaAEditar(encontrada);
          setModalInsumoAbierto(true);
        }
        setModalPendienteRestaurar(null);
        return;
      }
      case 'receta': {
        setProductoADuplicar(null);
        if (!entidadId) {
          setProductoAEditar(null);
          setModalRecetaAbierto(true);
          setModalPendienteRestaurar(null);
          return;
        }
        if (cargandoRecetas) return;
        const encontrado = productos.find((p) => p.id === entidadId) || null;
        if (encontrado) {
          setProductoAEditar(encontrado);
          setModalRecetaAbierto(true);
        }
        setModalPendienteRestaurar(null);
        return;
      }
      case 'produccion': {
        if (!entidadId) {
          setLoteAEditar(null);
          setProductoIdAProducir(prodInicial || null);
          setModalProduccionAbierto(true);
          setModalPendienteRestaurar(null);
          return;
        }
        if (cargandoProduccion) return;
        const encontrado = lotes.find((l) => l.id === entidadId) || null;
        if (encontrado) {
          setLoteAEditar(encontrado);
          setProductoIdAProducir(null);
          setModalProduccionAbierto(true);
        }
        setModalPendienteRestaurar(null);
        return;
      }
      case 'ajusteStock': {
        if (cargandoRecetas) return;
        const encontrado = entidadId ? productos.find((p) => p.id === entidadId) || null : null;
        if (encontrado) {
          setProductoAAjustarStock(encontrado);
          setModalAjusteStockAbierto(true);
        }
        setModalPendienteRestaurar(null);
        return;
      }
      case 'venta': {
        if (!entidadId) {
          setVentaAEditar(null);
          setModalNuevaVentaAbierto(true);
          setModalPendienteRestaurar(null);
          return;
        }
        if (cargandoVentas) return;
        const encontrada = ventas.find((v) => v.id === entidadId) || null;
        if (encontrada) {
          setVentaAEditar(encontrada);
          setModalNuevaVentaAbierto(true);
        }
        setModalPendienteRestaurar(null);
        return;
      }
      case 'nuevoCliente': {
        setModalNuevoClienteAbierto(true);
        setModalPendienteRestaurar(null);
        return;
      }
      case 'editarCliente': {
        if (cargandoVentas) return;
        const encontrado = entidadId ? clientes.find((c) => c.id === entidadId) || null : null;
        if (encontrado) {
          setClienteAEditar(encontrado);
        }
        setModalPendienteRestaurar(null);
        return;
      }
      case 'cobrarDeuda': {
        if (cargandoVentas) return;
        const encontrado = entidadId ? clientes.find((c) => c.id === entidadId) || null : null;
        if (encontrado) {
          setPagoAEditar(null);
          setClienteACobrar(encontrado);
          setModalCobrarDeudaAbierto(true);
        }
        setModalPendienteRestaurar(null);
        return;
      }
      case 'editarPago': {
        if (cargandoVentas) return;
        const pagoEncontrado = entidadId
          ? pagosClientes.find((p) => p.id === entidadId) || null
          : null;
        if (pagoEncontrado) {
          const cli = clientes.find((c) => c.id === pagoEncontrado.clienteId) || null;
          setPagoAEditar(pagoEncontrado);
          setClienteACobrar(cli);
          setModalCobrarDeudaAbierto(true);
        }
        setModalPendienteRestaurar(null);
        return;
      }
      case 'gasto': {
        if (!entidadId) {
          setGastoAEditar(null);
          setModalNuevoGastoAbierto(true);
          setModalPendienteRestaurar(null);
          return;
        }
        if (cargandoGastos) return;
        const encontrado = gastos.find((g) => g.id === entidadId) || null;
        if (encontrado) {
          setGastoAEditar(encontrado);
          setModalNuevoGastoAbierto(true);
        }
        setModalPendienteRestaurar(null);
        return;
      }
      case 'gastoFijo': {
        setModalGastoFijoAbierto(true);
        setModalPendienteRestaurar(null);
        return;
      }
      default: {
        setModalPendienteRestaurar(null);
      }
    }
  }, [
    modalPendienteRestaurar,
    cargandoMaterias,
    materiasPrimas,
    cargandoRecetas,
    productos,
    cargandoProduccion,
    lotes,
    cargandoVentas,
    ventas,
    clientes,
    pagosClientes,
    cargandoGastos,
    gastos,
  ]);

  // Determinar modal activo actual para persistencia entre recargas mobile
  const modalActivoActual: ModalActivoPersistido | null = useMemo(() => {
    if (modalNuevoClienteAbierto) return { tipo: 'nuevoCliente' };
    if (modalNuevaVentaAbierto) {
      return { tipo: 'venta', entidadId: ventaAEditar?.id || null };
    }
    if (modalInsumoAbierto) {
      return { tipo: 'insumo', entidadId: materiaAEditar?.id || null };
    }
    if (modalRecetaAbierto) {
      return { tipo: 'receta', entidadId: productoAEditar?.id || null };
    }
    if (modalProduccionAbierto) {
      return {
        tipo: 'produccion',
        entidadId: loteAEditar?.id || null,
        productoIdAProducir,
      };
    }
    if (modalAjusteStockAbierto && productoAAjustarStock) {
      return { tipo: 'ajusteStock', entidadId: productoAAjustarStock.id };
    }
    if (clienteAEditar) {
      return { tipo: 'editarCliente', entidadId: clienteAEditar.id };
    }
    if (modalCobrarDeudaAbierto) {
      if (pagoAEditar) {
        return { tipo: 'editarPago', entidadId: pagoAEditar.id };
      }
      if (clienteACobrar) {
        return { tipo: 'cobrarDeuda', entidadId: clienteACobrar.id };
      }
    }
    if (modalNuevoGastoAbierto) {
      return { tipo: 'gasto', entidadId: gastoAEditar?.id || null };
    }
    if (modalGastoFijoAbierto) {
      return { tipo: 'gastoFijo' };
    }
    return null;
  }, [
    modalNuevoClienteAbierto,
    modalNuevaVentaAbierto,
    ventaAEditar,
    modalInsumoAbierto,
    materiaAEditar,
    modalRecetaAbierto,
    productoAEditar,
    modalProduccionAbierto,
    loteAEditar,
    productoIdAProducir,
    modalAjusteStockAbierto,
    productoAAjustarStock,
    clienteAEditar,
    modalCobrarDeudaAbierto,
    pagoAEditar,
    clienteACobrar,
    modalNuevoGastoAbierto,
    gastoAEditar,
    modalGastoFijoAbierto,
  ]);

  // Persistir pestaña y modal activo (solo una vez resuelto cualquier modal pendiente de restaurar)
  useEffect(() => {
    if (modalPendienteRestaurar) return;
    guardarEstadoUiPersistido({
      pestana,
      modalActivo: modalActivoActual,
    });
  }, [pestana, modalActivoActual, modalPendienteRestaurar]);

  const handleCerrarSesion = async () => {
    setCerrandoSesion(true);
    try {
      limpiarEstadoUiPersistido();
      limpiarTodosLosBorradores();
      await onCerrarSesion();
    } catch {
      // Garantizar que la interfaz no quede bloqueada ante fallas de red
    } finally {
      setCerrandoSesion(false);
    }
  };

  const handleAbrirNuevoInsumo = () => {
    setMateriaAEditar(null);
    setModalInsumoAbierto(true);
  };

  const handleAbrirEditarInsumo = (materia: MateriaPrima) => {
    setMateriaAEditar(materia);
    setModalInsumoAbierto(true);
  };

  const handleCerrarModalInsumo = useCallback(() => {
    setModalInsumoAbierto(false);
    setMateriaAEditar(null);
  }, []);

  const handleGuardarInsumo = async (datos: Parameters<typeof crearMateriaPrima>[0]) => {
    if (materiaAEditar) {
      await actualizarMateriaPrima(materiaAEditar.id, datos);
    } else {
      await crearMateriaPrima(datos);
    }
    await Promise.all([recargarRecetas(), recargarProduccion()]);
  };

  const handleAbrirEliminarInsumo = (materia: MateriaPrima) => {
    setErrorEliminacion(null);
    setMateriaAEliminar(materia);
  };

  const handleConfirmarEliminacion = async () => {
    if (!materiaAEliminar) return;

    setConfirmandoEliminacion(true);
    setErrorEliminacion(null);
    try {
      await eliminarMateriaPrima(materiaAEliminar.id);
      setMateriaAEliminar(null);
      await Promise.all([recargarRecetas(), recargarProduccion()]);
    } catch (err) {
      const mensaje = err instanceof Error ? err.message : 'Error al eliminar el insumo.';
      setErrorEliminacion(mensaje);
    } finally {
      setConfirmandoEliminacion(false);
    }
  };

  const handleCancelarEliminacion = useCallback(() => {
    if (confirmandoEliminacion) return;
    setMateriaAEliminar(null);
    setErrorEliminacion(null);
  }, [confirmandoEliminacion]);

  // Categorías únicas existentes en las recetas para sugerencias abiertas
  const categoriasExistentes = useMemo(() => {
    const vistas = new Set<string>();
    const resultado: string[] = [];
    for (const prod of productos) {
      const limpia = prod.categoria.trim();
      if (!limpia) continue;
      const clave = limpia.toLowerCase();
      if (!vistas.has(clave)) {
        vistas.add(clave);
        resultado.push(limpia);
      }
    }
    return resultado;
  }, [productos]);

  // Handlers para el módulo de Recetas y Costeo
  const handleAbrirNuevaReceta = () => {
    setProductoAEditar(null);
    setProductoADuplicar(null);
    setModalRecetaAbierto(true);
  };

  const handleAbrirEditarReceta = (producto: Producto) => {
    setProductoADuplicar(null);
    setProductoAEditar(producto);
    setModalRecetaAbierto(true);
  };

  const handleAbrirDuplicarReceta = (producto: Producto) => {
    setProductoAEditar(null);
    setProductoADuplicar(producto);
    setModalRecetaAbierto(true);
  };

  const handleCerrarModalReceta = useCallback(() => {
    setModalRecetaAbierto(false);
    setProductoAEditar(null);
    setProductoADuplicar(null);
  }, []);

  const handleGuardarReceta = async (
    producto: Parameters<typeof crearProductoReceta>[0],
    ingredientes: Parameters<typeof crearProductoReceta>[1]
  ) => {
    if (productoAEditar) {
      await actualizarProductoReceta(productoAEditar.id, producto, ingredientes);
    } else {
      await crearProductoReceta(producto, ingredientes);
    }
  };

  const handleAbrirEliminarReceta = (producto: Producto) => {
    setErrorEliminacionReceta(null);
    setProductoAEliminar(producto);
  };

  const handleConfirmarEliminacionReceta = async () => {
    if (!productoAEliminar) return;

    setConfirmandoEliminacionReceta(true);
    setErrorEliminacionReceta(null);
    try {
      await eliminarProductoReceta(productoAEliminar.id);
      setProductoAEliminar(null);
    } catch (err) {
      const mensaje = err instanceof Error ? err.message : 'Error al eliminar la receta.';
      setErrorEliminacionReceta(mensaje);
    } finally {
      setConfirmandoEliminacionReceta(false);
    }
  };

  const handleCancelarEliminacionReceta = useCallback(() => {
    if (confirmandoEliminacionReceta) return;
    setProductoAEliminar(null);
    setErrorEliminacionReceta(null);
  }, [confirmandoEliminacionReceta]);

  // Handlers para el módulo de Producción y Stock de Congelados
  const handleAbrirNuevaProduccion = (productoId?: string) => {
    setLoteAEditar(null);
    setProductoIdAProducir(productoId || null);
    setModalProduccionAbierto(true);
  };

  const handleAbrirEditarLote = (lote: LoteProduccion) => {
    setLoteAEditar(lote);
    setProductoIdAProducir(null);
    setModalProduccionAbierto(true);
  };

  const handleCerrarModalProduccion = useCallback(() => {
    setModalProduccionAbierto(false);
    setProductoIdAProducir(null);
    setLoteAEditar(null);
  }, []);

  const handleGuardarProduccion = async (
    lote: Parameters<typeof registrarProduccion>[0],
    ingredientes: Parameters<typeof registrarProduccion>[1]
  ) => {
    if (loteAEditar) {
      await editarLote(loteAEditar.id, lote);
    } else {
      await registrarProduccion(lote, ingredientes);
    }
    await Promise.all([recargarMaterias(), recargarRecetas()]);
  };

  const handleAbrirAjusteStock = (producto: Producto) => {
    setProductoAAjustarStock(producto);
    setModalAjusteStockAbierto(true);
  };

  const handleCerrarAjusteStock = useCallback(() => {
    setModalAjusteStockAbierto(false);
    setProductoAAjustarStock(null);
  }, []);

  const handleGuardarAjusteStock = async (datos: AjusteStockProductoInput) => {
    if (!productoAAjustarStock) return;
    await ajustarStockProducto(productoAAjustarStock.id, datos);
  };

  const handleAbrirEliminarLote = (lote: LoteProduccion) => {
    setErrorEliminacionLote(null);
    setLoteAEliminar(lote);
  };

  const handleConfirmarEliminacionLote = async () => {
    if (!loteAEliminar) return;

    setConfirmandoEliminacionLote(true);
    setErrorEliminacionLote(null);
    try {
      await eliminarLote(loteAEliminar.id);
      setLoteAEliminar(null);
      await Promise.all([recargarMaterias(), recargarRecetas()]);
    } catch (err) {
      const mensaje = err instanceof Error ? err.message : 'Error al anular el lote de producción.';
      setErrorEliminacionLote(mensaje);
    } finally {
      setConfirmandoEliminacionLote(false);
    }
  };

  const handleCancelarEliminacionLote = useCallback(() => {
    if (confirmandoEliminacionLote) return;
    setLoteAEliminar(null);
    setErrorEliminacionLote(null);
  }, [confirmandoEliminacionLote]);

  // Handlers para el módulo de Ventas y Cobranzas
  const handleAbrirNuevaVenta = () => {
    setVentaAEditar(null);
    setClienteRecienCreadoId(null);
    setModalNuevaVentaAbierto(true);
  };

  const handleAbrirEditarVenta = (venta: Venta) => {
    setVentaAEditar(venta);
    setClienteRecienCreadoId(null);
    setModalNuevaVentaAbierto(true);
  };

  const handleCerrarNuevaVenta = useCallback(() => {
    setModalNuevaVentaAbierto(false);
    setVentaAEditar(null);
    setClienteRecienCreadoId(null);
  }, []);

  const handleGuardarVenta = async (datos: NuevaVentaInput) => {
    if (ventaAEditar) {
      await editarVenta(ventaAEditar.id, datos, productos);
    } else {
      await registrarVenta(datos, productos);
    }
    await recargarRecetas();
  };

  const handleAbrirNuevoCliente = useCallback(() => {
    setModalNuevoClienteAbierto(true);
  }, []);

  const handleCerrarNuevoCliente = useCallback(() => {
    setModalNuevoClienteAbierto(false);
  }, []);

  const handleGuardarCliente = async (datos: NuevoClienteInput) => {
    const nuevoCliente = await crearCliente(datos);
    if (modalNuevaVentaAbierto) {
      setClienteRecienCreadoId(nuevoCliente.id);
    }
    return nuevoCliente;
  };

  const handleAbrirEditarCliente = (cliente: Cliente) => {
    setClienteAEditar(cliente);
  };

  const handleCerrarEditarCliente = useCallback(() => {
    setClienteAEditar(null);
  }, []);

  const handleGuardarEditarCliente = async (id: string, datos: NuevoClienteInput) => {
    return await actualizarCliente(id, datos);
  };

  const handleAbrirEliminarCliente = (cliente: Cliente) => {
    setErrorEliminacionCliente(null);
    setClienteAEliminar(cliente);
  };

  const handleCancelarEliminacionCliente = useCallback(() => {
    if (confirmandoEliminacionCliente) return;
    setClienteAEliminar(null);
    setErrorEliminacionCliente(null);
  }, [confirmandoEliminacionCliente]);

  const handleConfirmarEliminacionCliente = async () => {
    if (!clienteAEliminar) return;

    setConfirmandoEliminacionCliente(true);
    setErrorEliminacionCliente(null);
    try {
      await eliminarCliente(clienteAEliminar.id);
      setClienteAEliminar(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error al eliminar cliente.';
      setErrorEliminacionCliente(msg);
    } finally {
      setConfirmandoEliminacionCliente(false);
    }
  };

  const handleAbrirConfigurarGastoFijo = () => {
    setModalGastoFijoAbierto(true);
  };

  const handleCerrarConfigurarGastoFijo = useCallback(() => {
    setModalGastoFijoAbierto(false);
  }, []);

  const handleGuardarConfigurarGastoFijo = async (nuevoMonto: number) => {
    setConfiguracion((prev) => ({
      ...prev,
      gastoFijoPorcion: nuevoMonto,
    }));
    await configuracionRepositorio.guardarGastoFijoPorcion(nuevoMonto);
  };

  const handleGuardarMetaMensual = async (mes: string, monto: number) => {
    setConfiguracion((prev) => {
      if (!mes || mes === 'TODOS') {
        return {
          ...prev,
          metaMensualDefault: monto,
        };
      }
      return {
        ...prev,
        metasMensuales: {
          ...prev.metasMensuales,
          [mes]: monto,
        },
      };
    });
    await configuracionRepositorio.guardarMetaMensual(mes, monto);
  };

  const handleAbrirCobrarDeuda = (cliente: Cliente) => {
    setPagoAEditar(null);
    setClienteACobrar(cliente);
    setModalCobrarDeudaAbierto(true);
  };

  const handleAbrirEditarPago = (pago: PagoCliente) => {
    const cli = clientes.find((c) => c.id === pago.clienteId) || null;
    setPagoAEditar(pago);
    setClienteACobrar(cli);
    setModalCobrarDeudaAbierto(true);
  };

  const handleCerrarCobrarDeuda = useCallback(() => {
    setModalCobrarDeudaAbierto(false);
    setClienteACobrar(null);
    setPagoAEditar(null);
  }, []);

  const handleGuardarCobroDeuda = async (datos: RegistroPagoClienteInput) => {
    if (pagoAEditar) {
      await editarPagoCliente(pagoAEditar.id, {
        fecha: datos.fecha,
        monto: datos.monto,
        metodoPago: datos.metodoPago,
        observaciones: datos.observaciones,
      });
    } else {
      await cobrarDeudaCliente(datos);
    }
  };

  const handleAbrirEliminarPago = (pago: PagoCliente) => {
    setErrorEliminacionPago(null);
    setPagoAEliminar(pago);
  };

  const handleCancelarEliminacionPago = useCallback(() => {
    if (confirmandoEliminacionPago) return;
    setPagoAEliminar(null);
    setErrorEliminacionPago(null);
  }, [confirmandoEliminacionPago]);

  const handleConfirmarEliminacionPago = async () => {
    if (!pagoAEliminar) return;
    setConfirmandoEliminacionPago(true);
    setErrorEliminacionPago(null);
    try {
      await eliminarPagoCliente(pagoAEliminar.id);
      setPagoAEliminar(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error al anular el cobro.';
      setErrorEliminacionPago(msg);
    } finally {
      setConfirmandoEliminacionPago(false);
    }
  };

  const handleAbrirAnularVenta = (venta: Venta) => {
    setErrorAnulacionVenta(null);
    setVentaAAnular(venta);
  };

  const handleCancelarAnulacionVenta = useCallback(() => {
    if (confirmandoAnulacionVenta) return;
    setVentaAAnular(null);
    setErrorAnulacionVenta(null);
  }, [confirmandoAnulacionVenta]);

  const handleConfirmarAnulacionVenta = async () => {
    if (!ventaAAnular) return;
    setConfirmandoAnulacionVenta(true);
    setErrorAnulacionVenta(null);
    try {
      await anularVenta(ventaAAnular.id);
      setVentaAAnular(null);
      await recargarRecetas();
    } catch (err) {
      const mensaje = err instanceof Error ? err.message : 'Error al anular la venta.';
      setErrorAnulacionVenta(mensaje);
    } finally {
      setConfirmandoAnulacionVenta(false);
    }
  };

  const handleAbrirNuevoGasto = () => {
    setGastoAEditar(null);
    setModalNuevoGastoAbierto(true);
  };

  const handleAbrirEditarGasto = (gasto: Gasto) => {
    setGastoAEditar(gasto);
    setModalNuevoGastoAbierto(true);
  };

  const handleCerrarModalNuevoGasto = useCallback(() => {
    setModalNuevoGastoAbierto(false);
    setGastoAEditar(null);
  }, []);

  const handleGuardarGasto = async (
    datos: NuevoGastoInput,
    materiaPrimaSeleccionada?: MateriaPrima
  ) => {
    const teniaMpPrevia = Boolean(gastoAEditar?.compraMateriaPrima);
    const tieneMpNueva = Boolean(datos.compraMateriaPrima);

    if (gastoAEditar) {
      await editarGasto(gastoAEditar.id, datos, materiaPrimaSeleccionada);
    } else {
      await registrarGasto(datos, materiaPrimaSeleccionada);
    }

    if (teniaMpPrevia || tieneMpNueva) {
      await Promise.all([recargarMaterias(), recargarRecetas()]);
    }
  };

  const handleAbrirEliminarGasto = (gasto: Gasto) => {
    setErrorEliminacionGasto(null);
    setGastoAEliminar(gasto);
  };

  const handleConfirmarEliminacionGasto = async () => {
    if (!gastoAEliminar) return;
    setConfirmandoEliminacionGasto(true);
    setErrorEliminacionGasto(null);
    try {
      let materiaVinculada: MateriaPrima | undefined;
      if (gastoAEliminar.compraMateriaPrima) {
        materiaVinculada = materiasPrimas.find(
          (m) => m.id === gastoAEliminar.compraMateriaPrima?.materiaPrimaId
        );
      }
      await eliminarGasto(gastoAEliminar.id, materiaVinculada);
      if (gastoAEliminar.compraMateriaPrima) {
        await Promise.all([recargarMaterias(), recargarRecetas()]);
      }
      setGastoAEliminar(null);
    } catch (err) {
      setErrorEliminacionGasto(
        err instanceof Error ? err.message : 'Error al anular el gasto.'
      );
    } finally {
      setConfirmandoEliminacionGasto(false);
    }
  };

  const handleCancelarEliminacionGasto = useCallback(() => {
    if (confirmandoEliminacionGasto) return;
    setGastoAEliminar(null);
    setErrorEliminacionGasto(null);
  }, [confirmandoEliminacionGasto]);

  const fondosActuales = obtenerFondosPestana(pestana);

  return (
    <div className="min-h-screen flex flex-col bg-[#F3EFE0] dark:bg-[#181513] text-stone-900 dark:text-[#F5F2E4] relative selection:bg-marca-tomate selection:text-white">
      {/* Fondos dinámicos fijos según solapa activa */}
      <div
        className="fixed inset-0 pointer-events-none z-0 bg-cover bg-center bg-fixed transition-all duration-500 block lg:hidden"
        style={{ backgroundImage: `url('${fondosActuales.mobile}')` }}
        aria-hidden="true"
      />
      <div
        className="fixed inset-0 pointer-events-none z-0 bg-cover bg-center bg-fixed transition-all duration-500 hidden lg:block"
        style={{ backgroundImage: `url('${fondosActuales.desktop}')` }}
        aria-hidden="true"
      />
      {/* Capa de contraste mandatoria para legibilidad total de datos */}
      <div
        className="fixed inset-0 pointer-events-none z-0 bg-[#F3EFE0]/88 dark:bg-[#181513]/88 backdrop-blur-[1px]"
        aria-hidden="true"
      />

      {/* Encabezado Principal Responsivo (Desktop y Mobile) */}
      <header className="bg-white/95 dark:bg-[#24201D]/95 backdrop-blur-md border-b border-stone-300/90 dark:border-[#3A332E] sticky top-0 z-30 px-3 sm:px-6 py-2.5 lg:py-3 transition-colors shadow-[0_1px_3px_rgba(28,25,23,0.08)] dark:shadow-none">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-2 sm:gap-3">
          {/* Logo e Identidad Visual */}
          <div className="flex items-center gap-2.5 shrink-0">
            <img
              src={esOscuro ? '/logos/png beige.svg' : '/logos/png rojo.svg'}
              alt="Logo Lo de Caro"
              className="h-8 sm:h-9 w-auto object-contain"
              onError={(e) => {
                (e.target as HTMLElement).style.display = 'none';
              }}
            />
            <h1 className="sm:hidden md:block text-base sm:text-lg font-bold font-titular text-marca-tomate dark:text-marca-tomateClaro leading-tight tracking-tight">
              Lo de Caro
            </h1>
          </div>

          {/* Barra Horizontal de Pestañas (Desktop >= 640px) */}
          <nav
            className="hidden sm:flex items-center gap-1 bg-stone-100 dark:bg-[#1A1715] p-1 rounded-xl border border-stone-300/80 dark:border-[#3A332E]"
            aria-label="Módulos del Obrador"
          >
            {MODULOS.map((item) => {
              const activa = pestana === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setPestana(item.id)}
                  type="button"
                  aria-current={activa ? 'page' : undefined}
                  className={`px-2.5 lg:px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap transition-all duration-150 flex items-center gap-1.5 cursor-pointer
                    focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-tomate dark:focus-visible:ring-marca-tomateClaro focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-[#24201D]
                    disabled:opacity-50 disabled:cursor-not-allowed
                    ${
                      activa
                        ? 'bg-marca-tomate text-white shadow-sm hover:bg-[#a82e20] active:bg-[#92261a]'
                        : 'text-stone-700 dark:text-[#D7CFC7] hover:text-stone-900 dark:hover:text-[#F5F2E4] hover:bg-white dark:hover:bg-[#24201D] active:bg-stone-200 dark:active:bg-[#2E2925]'
                    }`}
                >
                  <span className="hidden lg:inline-flex">{item.icono(activa)}</span>
                  <span>{item.labelDesktop}</span>
                </button>
              );
            })}
          </nav>

          {/* Tema, Avatar de Caro y Cierre de Sesión */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={alternarTema}
              aria-label={esOscuro ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
              title={esOscuro ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
              className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border transition-all duration-150 cursor-pointer
                bg-white dark:bg-[#1A1715]
                border-stone-300 dark:border-[#4A413B]
                text-stone-800 dark:text-[#F5F2E4]
                hover:bg-stone-100 dark:hover:bg-[#2E2925] hover:border-stone-400 dark:hover:border-[#63574F]
                active:scale-[0.98] active:bg-stone-200 dark:active:bg-[#3A332E]
                focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-[#24201D]
                disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {esOscuro ? (
                <svg className="w-4 h-4 text-marca-canelaClaro shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                    d="M12 3v1m0 16v1m8.66-10h-1M4.34 12h-1m15.07 6.07l-.7-.7M6.34 6.34l-.7-.7m12.02 0l-.7.7M6.34 17.66l-.7.7M12 8a4 4 0 100 8 4 4 0 000-8z"
                  />
                </svg>
              ) : (
                <svg className="w-4 h-4 text-marca-canela shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                    d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z"
                  />
                </svg>
              )}
              <span className="hidden xl:inline">{esOscuro ? 'Claro' : 'Oscuro'}</span>
            </button>

            <div className="flex items-center gap-2">
              <img
                src="/personajes/personaje_principal.png"
                alt="Caro"
                className="w-8 h-8 rounded-full object-cover border border-stone-300 dark:border-[#4A413B] bg-[#F3EFE0] dark:bg-[#1A1715]"
                onError={(e) => {
                  (e.target as HTMLElement).style.display = 'none';
                }}
              />
              <div className="hidden xl:block text-left">
                <span className="block text-xs font-bold text-stone-900 dark:text-[#F5F2E4] leading-tight">
                  Caro
                </span>
                {usuario.email && (
                  <span
                    className="block text-[11px] text-stone-600 dark:text-[#B8AFA6] truncate max-w-[140px]"
                    title={usuario.email}
                  >
                    {usuario.email}
                  </span>
                )}
              </div>
            </div>

            <button
              onClick={handleCerrarSesion}
              disabled={cerrandoSesion}
              type="button"
              aria-label="Cerrar sesión"
              title="Cerrar sesión"
              className="inline-flex items-center justify-center px-2.5 py-1.5 text-xs font-semibold rounded-lg border transition-all duration-150 cursor-pointer
                bg-white dark:bg-[#1A1715]
                border-stone-300 dark:border-[#4A413B]
                text-stone-800 dark:text-[#F5F2E4]
                hover:bg-stone-100 dark:hover:bg-[#2E2925] hover:border-stone-400 dark:hover:border-[#63574F]
                active:scale-[0.98] active:bg-stone-200 dark:active:bg-[#3A332E]
                focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-tomate dark:focus-visible:ring-marca-tomateClaro focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-[#24201D]
                disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <svg
                className="w-4 h-4 lg:mr-1.5 text-stone-600 dark:text-[#B8AFA6] shrink-0"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"
                />
              </svg>
              <span className="hidden lg:inline">
                {cerrandoSesion ? 'Saliendo...' : 'Cerrar sesión'}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Área de Contenido Principal con padding inferior mobile para proteger la bottom bar */}
      <main className="flex-1 max-w-2xl md:max-w-3xl lg:max-w-6xl w-full mx-auto p-4 pb-24 sm:pb-8 relative z-10">
        {pestana === 'materiasPrimas' && (
          <ListaMateriasPrimas
            materiasPrimas={materiasPrimas}
            gastos={gastos}
            cargando={cargandoMaterias}
            error={errorMaterias}
            onAbrirNuevoModal={handleAbrirNuevoInsumo}
            onEditar={handleAbrirEditarInsumo}
            onEliminar={handleAbrirEliminarInsumo}
            onReintentar={recargarMaterias}
          />
        )}

        {pestana === 'recetas' && (
          <ListaRecetas
            productos={productos}
            cargando={cargandoRecetas}
            error={errorRecetas}
            gastoFijoPorcion={configuracion.gastoFijoPorcion}
            onConfigurarGastoFijo={handleAbrirConfigurarGastoFijo}
            onAbrirNuevoModal={handleAbrirNuevaReceta}
            onEditar={handleAbrirEditarReceta}
            onDuplicar={handleAbrirDuplicarReceta}
            onEliminar={handleAbrirEliminarReceta}
            onReintentar={recargarRecetas}
          />
        )}

        {pestana === 'produccion' && (
          <ListaProduccion
            lotes={lotes}
            productos={productos}
            cargando={cargandoProduccion}
            error={errorProduccion}
            onAbrirNuevoModal={() => handleAbrirNuevaProduccion()}
            onCocinarProducto={(prodId) => handleAbrirNuevaProduccion(prodId)}
            onAjustarStock={handleAbrirAjusteStock}
            onEditarLote={handleAbrirEditarLote}
            onEliminarLote={handleAbrirEliminarLote}
            onReintentar={() => {
              recargarProduccion();
              recargarMaterias();
              recargarRecetas();
            }}
          />
        )}

        {pestana === 'ventas' && (
          <ListaVentasCobranzas
            ventas={ventas}
            clientes={clientes}
            pagosClientes={pagosClientes}
            resumen={resumenVentas}
            cargando={cargandoVentas}
            error={errorVentas}
            onAbrirNuevaVenta={handleAbrirNuevaVenta}
            onAbrirNuevoCliente={handleAbrirNuevoCliente}
            onCobrarDeuda={handleAbrirCobrarDeuda}
            onEditarCliente={handleAbrirEditarCliente}
            onEliminarCliente={handleAbrirEliminarCliente}
            onEditarVenta={handleAbrirEditarVenta}
            onAnularVenta={handleAbrirAnularVenta}
            onEditarPago={handleAbrirEditarPago}
            onEliminarPago={handleAbrirEliminarPago}
            onReintentar={() => {
              recargarVentas();
              recargarRecetas();
            }}
          />
        )}

        {pestana === 'gastos' && (
          <ListaGastos
            gastos={gastos}
            resumen={resumenGastos}
            cargando={cargandoGastos}
            error={errorGastos}
            onAbrirNuevoGasto={handleAbrirNuevoGasto}
            onEditarGasto={handleAbrirEditarGasto}
            onEliminarGasto={handleAbrirEliminarGasto}
            onReintentar={recargarGastos}
          />
        )}

        {pestana === 'finanzas' && (
          <TableroFinanzas
            ventas={ventas}
            gastos={gastos}
            pagosClientes={pagosClientes}
            configuracion={configuracion}
            onGuardarMetaMensual={handleGuardarMetaMensual}
          />
        )}
      </main>

      {/* Modal accesible de nueva / edición de materia prima */}
      <ModalNuevaMateriaPrima
        abierto={modalInsumoAbierto}
        materiaPrimaAEditar={materiaAEditar}
        onCerrar={handleCerrarModalInsumo}
        onGuardar={handleGuardarInsumo}
      />

      {/* Modal accesible de confirmación de eliminación */}
      <ModalConfirmacion
        abierto={Boolean(materiaAEliminar)}
        titulo="Eliminar Materia Prima"
        mensaje={
          materiaAEliminar
            ? `¿Estás segura de que deseás eliminar "${materiaAEliminar.nombre}"? Esta acción borrará el insumo del listado.`
            : ''
        }
        textoConfirmar="Eliminar definitivamente"
        textoCancelar="Cancelar"
        confirmando={confirmandoEliminacion}
        error={errorEliminacion}
        onConfirmar={handleConfirmarEliminacion}
        onCancelar={handleCancelarEliminacion}
      />

      {/* Modal accesible de nueva / duplicación / edición de receta y costeo */}
      <ModalReceta
        abierto={modalRecetaAbierto}
        productoAEditar={productoAEditar}
        recetaBaseDuplicar={productoADuplicar}
        categoriasExistentes={categoriasExistentes}
        materiasPrimas={materiasPrimas}
        gastoFijoPorcion={configuracion.gastoFijoPorcion}
        onCrearMateriaPrima={crearMateriaPrima}
        onCerrar={handleCerrarModalReceta}
        onGuardar={handleGuardarReceta}
      />

      {/* Modal accesible de confirmación de eliminación de receta */}
      <ModalConfirmacion
        abierto={Boolean(productoAEliminar)}
        titulo="Eliminar Receta de Producto"
        mensaje={
          productoAEliminar
            ? `¿Estás segura de que deseás eliminar la receta "${productoAEliminar.nombre}"? Esta acción borrará el producto y sus relaciones de ingredientes.`
            : ''
        }
        textoConfirmar="Eliminar definitivamente"
        textoCancelar="Cancelar"
        confirmando={confirmandoEliminacionReceta}
        error={errorEliminacionReceta}
        onConfirmar={handleConfirmarEliminacionReceta}
        onCancelar={handleCancelarEliminacionReceta}
      />

      {/* Modal accesible de registro / edición de lote de producción */}
      <ModalRegistroProduccion
        abierto={modalProduccionAbierto}
        productoIdInicial={productoIdAProducir}
        loteAEditar={loteAEditar}
        productos={productos}
        materiasPrimas={materiasPrimas}
        onCerrar={handleCerrarModalProduccion}
        onGuardar={handleGuardarProduccion}
      />

      {/* Modal accesible de ajuste manual de stock de freezer (SPEC-003.1) */}
      <ModalAjusteStockProducto
        abierto={modalAjusteStockAbierto}
        producto={productoAAjustarStock}
        onCerrar={handleCerrarAjusteStock}
        onGuardar={handleGuardarAjusteStock}
      />

      {/* Modal accesible de confirmación de anulación de lote de producción */}
      <ModalConfirmacion
        abierto={Boolean(loteAEliminar)}
        titulo="Anular Lote de Producción"
        mensaje={
          loteAEliminar
            ? `¿Estás segura de que deseás anular el lote de "${loteAEliminar.nombreProducto}" (${loteAEliminar.cantidadElaborada} ${loteAEliminar.unidadVenta}) del ${loteAEliminar.fecha}? Esta acción descontará las unidades elaboradas del freezer y restituirá los insumos consumidos al stock de materias primas.`
            : ''
        }
        textoConfirmar="Anular lote y restituir stock"
        textoCancelar="Cancelar"
        confirmando={confirmandoEliminacionLote}
        error={errorEliminacionLote}
        onConfirmar={handleConfirmarEliminacionLote}
        onCancelar={handleCancelarEliminacionLote}
      />

      {/* Modal accesible de nueva / edición de venta de mostrador (SPEC-004) */}
      <ModalNuevaVenta
        abierto={modalNuevaVentaAbierto}
        ventaAEditar={ventaAEditar}
        clienteRecienCreadoId={clienteRecienCreadoId}
        clientes={clientes}
        productos={productos}
        onCerrar={handleCerrarNuevaVenta}
        onGuardar={handleGuardarVenta}
        onAbrirNuevoCliente={handleAbrirNuevoCliente}
      />

      {/* Modal accesible de nuevo cliente (SPEC-004) */}
      <ModalNuevoCliente
        abierto={modalNuevoClienteAbierto}
        onCerrar={handleCerrarNuevoCliente}
        onGuardar={handleGuardarCliente}
      />

      {/* Modal accesible de edición de cliente */}
      <ModalEditarCliente
        abierto={Boolean(clienteAEditar)}
        cliente={clienteAEditar}
        onCerrar={handleCerrarEditarCliente}
        onGuardar={handleGuardarEditarCliente}
      />

      {/* Modal accesible de confirmación de eliminación de cliente */}
      <ModalConfirmacion
        abierto={Boolean(clienteAEliminar)}
        titulo="Eliminar Cliente"
        mensaje={
          clienteAEliminar
            ? clienteAEliminar.saldoPendiente > 0
              ? `¿Estás segura de que deseás eliminar a "${clienteAEliminar.nombreApellido}"? ADVERTENCIA: El cliente registra una deuda pendiente de $${clienteAEliminar.saldoPendiente.toLocaleString('es-AR')}. Si lo eliminás, no podrás registrar cobranzas sobre su cuenta.`
              : `¿Estás segura de que deseás eliminar a "${clienteAEliminar.nombreApellido}"? Sus ventas anteriores quedarán registradas en el historial pero ya no figurará en la agenda de clientes.`
            : ''
        }
        textoConfirmar="Eliminar cliente"
        textoCancelar="Cancelar"
        confirmando={confirmandoEliminacionCliente}
        error={errorEliminacionCliente}
        onConfirmar={handleConfirmarEliminacionCliente}
        onCancelar={handleCancelarEliminacionCliente}
      />

      {/* Modal accesible de configuración de gasto fijo por porción */}
      <ModalConfiguracionGastoFijo
        abierto={modalGastoFijoAbierto}
        valorActual={configuracion.gastoFijoPorcion}
        onCerrar={handleCerrarConfigurarGastoFijo}
        onGuardar={handleGuardarConfigurarGastoFijo}
      />

      {/* Modal accesible para cobrar o editar cobro de deuda de cliente (SPEC-004) */}
      <ModalCobrarDeuda
        abierto={modalCobrarDeudaAbierto}
        cliente={clienteACobrar}
        pagoAEditar={pagoAEditar}
        onCerrar={handleCerrarCobrarDeuda}
        onGuardar={handleGuardarCobroDeuda}
      />

      {/* Modal accesible de confirmación de anulación de cobro de cuenta corriente */}
      <ModalConfirmacion
        abierto={Boolean(pagoAEliminar)}
        titulo="Anular Cobro de Cuenta Corriente"
        mensaje={
          pagoAEliminar
            ? `¿Estás segura de que deseás anular el cobro de "${pagoAEliminar.nombreCliente || 'Cliente eliminado'}" por $${pagoAEliminar.monto.toLocaleString('es-AR')} del ${pagoAEliminar.fecha}? Esta acción revertirá el saldo pendiente del cliente y reabrirá las ventas asociadas si corresponde.`
            : ''
        }
        textoConfirmar="Anular cobro"
        textoCancelar="Cancelar"
        confirmando={confirmandoEliminacionPago}
        error={errorEliminacionPago}
        onConfirmar={handleConfirmarEliminacionPago}
        onCancelar={handleCancelarEliminacionPago}
      />

      {/* Modal accesible de confirmación de anulación de venta (SPEC-004) */}
      <ModalConfirmacion
        abierto={Boolean(ventaAAnular)}
        titulo="Anular Venta"
        mensaje={
          ventaAAnular
            ? `¿Estás segura de que deseás anular la venta de "${ventaAAnular.nombreCliente}" por $${ventaAAnular.total.toLocaleString('es-AR')} del ${ventaAAnular.fecha}? Esta acción restituirá los productos al freezer y ajustará el saldo adeudado si la venta estaba pendiente.`
            : ''
        }
        textoConfirmar="Anular venta y restituir freezer"
        textoCancelar="Cancelar"
        confirmando={confirmandoAnulacionVenta}
        error={errorAnulacionVenta}
        onConfirmar={handleConfirmarAnulacionVenta}
        onCancelar={handleCancelarAnulacionVenta}
      />

      {/* Modal accesible de nuevo / edición de gasto o compra (SPEC-005) */}
      <ModalNuevoGasto
        abierto={modalNuevoGastoAbierto}
        gastoAEditar={gastoAEditar}
        materiasPrimas={materiasPrimas}
        onCerrar={handleCerrarModalNuevoGasto}
        onGuardar={handleGuardarGasto}
      />

      {/* Modal accesible de confirmación de anulación de gasto (SPEC-005) */}
      <ModalConfirmacion
        abierto={Boolean(gastoAEliminar)}
        titulo="Anular Gasto o Egreso"
        mensaje={
          gastoAEliminar
            ? `¿Estás segura de que deseás anular el gasto "${gastoAEliminar.concepto}" por $${gastoAEliminar.monto.toLocaleString('es-AR')} del ${gastoAEliminar.fecha}? ${
                gastoAEliminar.compraMateriaPrima
                  ? `Esta acción además descontará las ${gastoAEliminar.compraMateriaPrima.cantidadComprada} ${gastoAEliminar.compraMateriaPrima.unidadMedida} sumadas al stock de "${gastoAEliminar.compraMateriaPrima.nombreMateriaPrima}".`
                  : 'Esta acción borrará el registro del libro diario.'
              }`
            : ''
        }
        textoConfirmar="Anular gasto"
        textoCancelar="Cancelar"
        confirmando={confirmandoEliminacionGasto}
        error={errorEliminacionGasto}
        onConfirmar={handleConfirmarEliminacionGasto}
        onCancelar={handleCancelarEliminacionGasto}
      />

      {/* Sticky Bottom Navigation Bar en Mobile (< 640px) */}
      <nav
        className="fixed bottom-0 left-0 w-full z-40 bg-white dark:bg-[#24201D] border-t border-stone-300 dark:border-[#3A332E] sm:hidden px-1"
        style={{ paddingBottom: 'max(0.25rem, env(safe-area-inset-bottom))' }}
        aria-label="Navegación táctil del obrador"
      >
        <div className="grid grid-cols-6 items-center">
          {MODULOS.map((item) => {
            const activa = pestana === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setPestana(item.id)}
                type="button"
                aria-current={activa ? 'page' : undefined}
                aria-label={item.labelDesktop}
                className={`relative min-h-[52px] py-1.5 px-0.5 flex flex-col items-center justify-center rounded-lg transition-colors cursor-pointer
                  focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-tomate dark:focus-visible:ring-marca-tomateClaro focus-visible:ring-offset-1 focus-visible:ring-offset-white dark:focus-visible:ring-offset-[#24201D]
                  disabled:opacity-50 disabled:cursor-not-allowed
                  ${
                    activa
                      ? 'text-marca-tomate dark:text-marca-tomateClaro font-bold'
                      : 'text-stone-600 dark:text-[#B8AFA6] font-medium hover:text-stone-900 dark:hover:text-[#F5F2E4] hover:bg-stone-100 dark:hover:bg-[#2E2925] active:bg-stone-200 dark:active:bg-[#3A332E]'
                  }`}
              >
                {activa && (
                  <span
                    className="absolute top-0 left-2 right-2 h-0.5 rounded-full bg-marca-tomate dark:bg-marca-tomateClaro"
                    aria-hidden="true"
                  />
                )}
                <div className="p-0.5">{item.icono(activa)}</div>
                <span className="text-[10px] leading-tight tracking-tight truncate max-w-full mt-0.5">
                  {item.labelMobile}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
