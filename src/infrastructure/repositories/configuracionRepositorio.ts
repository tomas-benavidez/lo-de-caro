import { SupabaseClient } from '@supabase/supabase-js';
import { supabase as clientePorDefecto } from '../supabase/cliente.ts';

export const CLAVE_STORAGE_GASTO_FIJO = 'lo_de_caro_gasto_fijo_porcion';
export const CLAVE_STORAGE_META_MENSUAL = 'lo_de_caro_meta_mensual_default';
export const CLAVE_STORAGE_METAS_POR_MES = 'lo_de_caro_metas_por_mes';
export const META_MENSUAL_DEFAULT = 300000;

export const CLAVE_DB_GASTO_FIJO = 'gasto_fijo_porcion';
export const CLAVE_DB_META_DEFAULT = 'meta_mensual_default';
export const CLAVE_DB_METAS_MENSUALES = 'metas_mensuales';

export interface ConfiguracionNegocio {
  gastoFijoPorcion: number;
  metaMensualDefault: number;
  metasMensuales: Record<string, number>;
}

interface ConfiguracionFila {
  clave: string;
  valor: unknown;
}

function sanitizarNumero(valor: unknown, fallback: number, decimales: number = 0): number {
  if (valor === null || valor === undefined || typeof valor === 'boolean') {
    return fallback;
  }
  const num = Number(valor);
  if (!Number.isFinite(num) || num < 0) {
    return fallback;
  }
  const factor = 10 ** decimales;
  return Math.round(num * factor) / factor;
}

function sanitizarMetasMensuales(valor: unknown): Record<string, number> {
  if (typeof valor !== 'object' || valor === null || Array.isArray(valor)) {
    return {};
  }
  const resultado: Record<string, number> = {};
  for (const [clave, monto] of Object.entries(valor as Record<string, unknown>)) {
    if (monto !== null && monto !== undefined && typeof monto !== 'boolean') {
      const num = Number(monto);
      if (Number.isFinite(num) && num >= 0) {
        resultado[clave] = Math.round(num);
      }
    }
  }
  return resultado;
}

/**
 * Resuelve la meta mensual aplicable para un período ('YYYY-MM' o 'TODOS').
 */
export function obtenerMetaParaPeriodo(
  config: ConfiguracionNegocio,
  periodo?: string
): number {
  if (periodo && periodo !== 'TODOS') {
    const especifica = config.metasMensuales[periodo];
    if (typeof especifica === 'number' && Number.isFinite(especifica) && especifica >= 0) {
      return especifica;
    }
  }
  return config.metaMensualDefault;
}

export class ConfiguracionRepositorio {
  constructor(private cliente: SupabaseClient = clientePorDefecto) {}

  private async upsertClave(clave: string, valor: unknown): Promise<void> {
    const { error } = await this.cliente.from('configuracion').upsert(
      {
        clave,
        valor,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'clave' }
    );

    if (error) {
      throw new Error(`Error al guardar configuración (${clave}): ${error.message}`);
    }
  }

  private async migrarDesdeLocalStorage(
    config: ConfiguracionNegocio
  ): Promise<ConfiguracionNegocio> {
    const actualizada: ConfiguracionNegocio = {
      gastoFijoPorcion: config.gastoFijoPorcion,
      metaMensualDefault: config.metaMensualDefault,
      metasMensuales: { ...config.metasMensuales },
    };

    try {
      if (typeof localStorage === 'undefined') {
        return actualizada;
      }

      const rawGastoFijo = localStorage.getItem(CLAVE_STORAGE_GASTO_FIJO);
      if (rawGastoFijo !== null) {
        const localGasto = sanitizarNumero(rawGastoFijo, 0, 2);
        if (actualizada.gastoFijoPorcion === 0 && localGasto > 0) {
          await this.upsertClave(CLAVE_DB_GASTO_FIJO, localGasto);
          actualizada.gastoFijoPorcion = localGasto;
        }
        localStorage.removeItem(CLAVE_STORAGE_GASTO_FIJO);
      }

      const rawMetaDefault = localStorage.getItem(CLAVE_STORAGE_META_MENSUAL);
      if (rawMetaDefault !== null) {
        const localMeta = sanitizarNumero(rawMetaDefault, META_MENSUAL_DEFAULT, 0);
        if (
          actualizada.metaMensualDefault === META_MENSUAL_DEFAULT &&
          localMeta !== META_MENSUAL_DEFAULT
        ) {
          await this.upsertClave(CLAVE_DB_META_DEFAULT, localMeta);
          actualizada.metaMensualDefault = localMeta;
        }
        localStorage.removeItem(CLAVE_STORAGE_META_MENSUAL);
      }

      const rawMetasMes = localStorage.getItem(CLAVE_STORAGE_METAS_POR_MES);
      if (rawMetasMes !== null) {
        let localMetas: Record<string, number> = {};
        try {
          localMetas = sanitizarMetasMensuales(JSON.parse(rawMetasMes));
        } catch {
          localMetas = {};
        }
        if (
          Object.keys(actualizada.metasMensuales).length === 0 &&
          Object.keys(localMetas).length > 0
        ) {
          await this.upsertClave(CLAVE_DB_METAS_MENSUALES, localMetas);
          actualizada.metasMensuales = localMetas;
        }
        localStorage.removeItem(CLAVE_STORAGE_METAS_POR_MES);
      }
    } catch {
      // Migración silenciosa best-effort ante fallos de storage o red
    }

    return actualizada;
  }

  /**
   * Obtiene toda la configuración del negocio desde `public.configuracion` en Supabase,
   * migrando de forma silenciosa y única valores legados de `localStorage` si existieran.
   */
  async obtenerConfiguracion(): Promise<ConfiguracionNegocio> {
    const { data, error } = await this.cliente
      .from('configuracion')
      .select('clave, valor');

    if (error) {
      throw new Error(`Error al obtener configuración: ${error.message}`);
    }

    const filas = (data || []) as ConfiguracionFila[];
    const mapa = new Map<string, unknown>(filas.map((f) => [f.clave, f.valor]));

    const configBase: ConfiguracionNegocio = {
      gastoFijoPorcion: sanitizarNumero(mapa.get(CLAVE_DB_GASTO_FIJO), 0, 2),
      metaMensualDefault: sanitizarNumero(
        mapa.get(CLAVE_DB_META_DEFAULT),
        META_MENSUAL_DEFAULT,
        0
      ),
      metasMensuales: sanitizarMetasMensuales(mapa.get(CLAVE_DB_METAS_MENSUALES)),
    };

    return this.migrarDesdeLocalStorage(configBase);
  }

  /**
   * Persiste el gasto fijo por porción configurado en Supabase.
   */
  async guardarGastoFijoPorcion(valor: number): Promise<void> {
    const limpio = sanitizarNumero(valor, 0, 2);
    await this.upsertClave(CLAVE_DB_GASTO_FIJO, limpio);
  }

  /**
   * Guarda la meta de retiro mensual en Supabase.
   * Si `mes` es `'YYYY-MM'`, actualiza `metas_mensuales`; si es `'TODOS'` o vacío, actualiza `meta_mensual_default`.
   */
  async guardarMetaMensual(mes: string, monto: number): Promise<void> {
    const limpio = sanitizarNumero(monto, 0, 0);

    if (!mes || mes === 'TODOS') {
      await this.upsertClave(CLAVE_DB_META_DEFAULT, limpio);
      return;
    }

    const { data, error } = await this.cliente
      .from('configuracion')
      .select('valor')
      .eq('clave', CLAVE_DB_METAS_MENSUALES)
      .maybeSingle();

    if (error) {
      throw new Error(`Error al leer metas mensuales: ${error.message}`);
    }

    const actuales = sanitizarMetasMensuales((data as { valor?: unknown } | null)?.valor);
    actuales[mes] = limpio;

    await this.upsertClave(CLAVE_DB_METAS_MENSUALES, actuales);
  }
}

export const configuracionRepositorio = new ConfiguracionRepositorio();
