import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  ConfiguracionRepositorio,
  CLAVE_STORAGE_GASTO_FIJO,
  CLAVE_STORAGE_META_MENSUAL,
  CLAVE_STORAGE_METAS_POR_MES,
  META_MENSUAL_DEFAULT,
  obtenerMetaParaPeriodo,
} from '../../src/infrastructure/repositories/configuracionRepositorio.ts';

describe('ConfiguracionRepositorio (Supabase + Migración Silenciosa)', () => {
  let almacenamiento: Record<string, string>;
  let mockSupabase: { from: ReturnType<typeof vi.fn> };
  let repo: ConfiguracionRepositorio;

  beforeEach(() => {
    almacenamiento = {};
    vi.stubGlobal('localStorage', {
      getItem: vi.fn((clave: string) => almacenamiento[clave] ?? null),
      setItem: vi.fn((clave: string, valor: string) => {
        almacenamiento[clave] = valor;
      }),
      removeItem: vi.fn((clave: string) => {
        delete almacenamiento[clave];
      }),
    });

    mockSupabase = {
      from: vi.fn(),
    };
    repo = new ConfiguracionRepositorio(mockSupabase as unknown as never);
  });

  it('debe leer configuración desde Supabase y aplicar defaults ante valores faltantes o inválidos', async () => {
    mockSupabase.from.mockReturnValue({
      select: vi.fn().mockResolvedValue({
        data: [
          { clave: 'gasto_fijo_porcion', valor: 250.5 },
          { clave: 'meta_mensual_default', valor: 'invalido' },
          { clave: 'metas_mensuales', valor: { '2026-10': 450000, '2026-11': 'malo' } },
        ],
        error: null,
      }),
    });

    const config = await repo.obtenerConfiguracion();

    expect(config).toEqual({
      gastoFijoPorcion: 250.5,
      metaMensualDefault: META_MENSUAL_DEFAULT,
      metasMensuales: { '2026-10': 450000 },
    });
    expect(obtenerMetaParaPeriodo(config, '2026-10')).toBe(450000);
    expect(obtenerMetaParaPeriodo(config, '2026-12')).toBe(META_MENSUAL_DEFAULT);
    expect(obtenerMetaParaPeriodo(config, 'TODOS')).toBe(META_MENSUAL_DEFAULT);
  });

  it('debe migrar silenciosamente valores personalizados de localStorage cuando DB tiene defaults y limpiar claves', async () => {
    almacenamiento[CLAVE_STORAGE_GASTO_FIJO] = '180.75';
    almacenamiento[CLAVE_STORAGE_META_MENSUAL] = '420000';
    almacenamiento[CLAVE_STORAGE_METAS_POR_MES] = JSON.stringify({ '2026-10': 500000 });

    const mockUpsert = vi.fn().mockResolvedValue({ error: null });
    mockSupabase.from.mockReturnValue({
      select: vi.fn().mockResolvedValue({
        data: [
          { clave: 'gasto_fijo_porcion', valor: 0 },
          { clave: 'meta_mensual_default', valor: 300000 },
          { clave: 'metas_mensuales', valor: {} },
        ],
        error: null,
      }),
      upsert: mockUpsert,
    });

    const config = await repo.obtenerConfiguracion();

    expect(config).toEqual({
      gastoFijoPorcion: 180.75,
      metaMensualDefault: 420000,
      metasMensuales: { '2026-10': 500000 },
    });
    expect(mockUpsert).toHaveBeenCalledTimes(3);
    expect(almacenamiento[CLAVE_STORAGE_GASTO_FIJO]).toBeUndefined();
    expect(almacenamiento[CLAVE_STORAGE_META_MENSUAL]).toBeUndefined();
    expect(almacenamiento[CLAVE_STORAGE_METAS_POR_MES]).toBeUndefined();
  });

  it('no debe sobrescribir configuración personalizada ya existente en DB durante la migración', async () => {
    almacenamiento[CLAVE_STORAGE_GASTO_FIJO] = '999';
    const mockUpsert = vi.fn().mockResolvedValue({ error: null });

    mockSupabase.from.mockReturnValue({
      select: vi.fn().mockResolvedValue({
        data: [
          { clave: 'gasto_fijo_porcion', valor: 350 },
          { clave: 'meta_mensual_default', valor: 300000 },
          { clave: 'metas_mensuales', valor: {} },
        ],
        error: null,
      }),
      upsert: mockUpsert,
    });

    const config = await repo.obtenerConfiguracion();

    expect(config.gastoFijoPorcion).toBe(350);
    expect(mockUpsert).not.toHaveBeenCalled();
    expect(almacenamiento[CLAVE_STORAGE_GASTO_FIJO]).toBeUndefined();
  });

  it('debe guardar gasto fijo por porción sanitizado a 2 decimales y >= 0', async () => {
    const mockUpsert = vi.fn().mockResolvedValue({ error: null });
    mockSupabase.from.mockReturnValue({ upsert: mockUpsert });

    await repo.guardarGastoFijoPorcion(350.556);
    expect(mockUpsert).toHaveBeenCalledWith(
      expect.objectContaining({ clave: 'gasto_fijo_porcion', valor: 350.56 }),
      { onConflict: 'clave' }
    );

    await repo.guardarGastoFijoPorcion(-100);
    expect(mockUpsert).toHaveBeenCalledWith(
      expect.objectContaining({ clave: 'gasto_fijo_porcion', valor: 0 }),
      { onConflict: 'clave' }
    );
  });

  it('debe guardar meta mensual específica en metas_mensuales y meta general en meta_mensual_default', async () => {
    const mockUpsert = vi.fn().mockResolvedValue({ error: null });
    const mockMaybeSingle = vi.fn().mockResolvedValue({
      data: { valor: { '2026-09': 280000 } },
      error: null,
    });
    const mockEq = vi.fn().mockReturnValue({ maybeSingle: mockMaybeSingle });
    const mockSelect = vi.fn().mockReturnValue({ eq: mockEq });

    mockSupabase.from.mockReturnValue({
      select: mockSelect,
      upsert: mockUpsert,
    });

    await repo.guardarMetaMensual('2026-10', 480000);
    expect(mockUpsert).toHaveBeenCalledWith(
      expect.objectContaining({
        clave: 'metas_mensuales',
        valor: { '2026-09': 280000, '2026-10': 480000 },
      }),
      { onConflict: 'clave' }
    );

    await repo.guardarMetaMensual('TODOS', 350000);
    expect(mockUpsert).toHaveBeenCalledWith(
      expect.objectContaining({
        clave: 'meta_mensual_default',
        valor: 350000,
      }),
      { onConflict: 'clave' }
    );
  });
});
