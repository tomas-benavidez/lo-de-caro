// @vitest-environment happy-dom
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act, cleanup } from '@testing-library/react';
import {
  useBorradorFormulario,
  limpiarTodosLosBorradores,
} from '../../src/presentation/hooks/useBorradorFormulario.ts';

interface DatosPrueba {
  concepto: string;
  monto: string;
}

const TTL_24H_MS = 24 * 60 * 60 * 1000;

describe('Hook useBorradorFormulario', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    window.localStorage.clear();
  });

  it('guarda un borrador, sobrevive al desmontaje y lo restaura exactamente al volver a montar', () => {
    const { result, unmount } = renderHook(() =>
      useBorradorFormulario<DatosPrueba>('gasto_nuevo')
    );

    const borrador: DatosPrueba = {
      concepto: 'Harina 0000 x 25kg',
      monto: '24500',
    };

    act(() => {
      result.current.guardarBorrador(borrador);
    });

    // Simula cierre de pestaña o descarte de app móvil al ir a WhatsApp
    unmount();

    const { result: resultadoRemontado } = renderHook(() =>
      useBorradorFormulario<DatosPrueba>('gasto_nuevo')
    );

    expect(resultadoRemontado.current.leerBorrador()).toEqual(borrador);
    expect(window.localStorage.getItem('lo_de_caro_borrador_gasto_nuevo')).not.toBeNull();
  });

  it('descarta borradores vencidos luego de superar el TTL de 24 horas', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-01T10:00:00-03:00'));

    const { result } = renderHook(() =>
      useBorradorFormulario<DatosPrueba>('venta_nuevo')
    );

    act(() => {
      result.current.guardarBorrador({ concepto: 'Pedido Caro', monto: '9000' });
    });

    // A las 23h 59m todavía debe estar vigente
    vi.advanceTimersByTime(TTL_24H_MS - 60_000);
    expect(result.current.leerBorrador()).toEqual({
      concepto: 'Pedido Caro',
      monto: '9000',
    });

    // Pasadas las 24h debe descartarse y limpiarse del almacenamiento
    vi.advanceTimersByTime(61_000);
    expect(result.current.leerBorrador()).toBeNull();
    expect(window.localStorage.getItem('lo_de_caro_borrador_venta_nuevo')).toBeNull();
  });

  it('limpia el borrador solo con limpiarBorrador y no al desmontar ni ante errores simulados', () => {
    const { result, unmount } = renderHook(() =>
      useBorradorFormulario<DatosPrueba>('insumo_nuevo')
    );

    act(() => {
      result.current.guardarBorrador({ concepto: 'Ricotta fresca', monto: '8500' });
      result.current.marcarBorradorRestaurado(true);
    });

    expect(result.current.borradorRestaurado).toBe(true);

    // Un error externo o un desmontaje NO deben borrar el borrador
    try {
      throw new Error('Error de red al guardar');
    } catch {
      // Flujo de error capturado por el formulario
    }
    unmount();
    expect(window.localStorage.getItem('lo_de_caro_borrador_insumo_nuevo')).not.toBeNull();

    // Sólo limpiarBorrador lo elimina explícitamente
    const { result: nuevoMount } = renderHook(() =>
      useBorradorFormulario<DatosPrueba>('insumo_nuevo')
    );
    act(() => {
      nuevoMount.current.marcarBorradorRestaurado(true);
      nuevoMount.current.limpiarBorrador();
    });

    expect(nuevoMount.current.borradorRestaurado).toBe(false);
    expect(nuevoMount.current.leerBorrador()).toBeNull();
    expect(window.localStorage.getItem('lo_de_caro_borrador_insumo_nuevo')).toBeNull();
  });

  it('limpiarTodosLosBorradores elimina todas las claves lo_de_caro_borrador_* sin tocar otras claves', () => {
    window.localStorage.setItem('lo_de_caro_borrador_gasto_nuevo', '{"datos":{},"guardadoEn":1}');
    window.localStorage.setItem('lo_de_caro_borrador_venta_123', '{"datos":{},"guardadoEn":1}');
    window.localStorage.setItem('otra_clave_sistema', 'valor_preservado');

    limpiarTodosLosBorradores();

    expect(window.localStorage.getItem('lo_de_caro_borrador_gasto_nuevo')).toBeNull();
    expect(window.localStorage.getItem('lo_de_caro_borrador_venta_123')).toBeNull();
    expect(window.localStorage.getItem('otra_clave_sistema')).toBe('valor_preservado');
  });
});
