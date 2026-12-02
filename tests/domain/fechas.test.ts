import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  obtenerFechaHoyLocal,
  obtenerMesActualLocal,
  formatearFechaArgentina,
} from '../../src/domain/utils/fechas.ts';

describe('Utilidades de fechas en zona horaria Argentina (UTC-3)', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  describe('obtenerFechaHoyLocal y obtenerMesActualLocal en el límite UTC-3', () => {
    it('mantiene el día 2026-11-30 y mes 2026-11 a las 21:30 ART (00:30 UTC del 1 de diciembre)', () => {
      const fechaLimite = new Date('2026-11-30T21:30:00-03:00');
      expect(fechaLimite.toISOString()).toBe('2026-12-01T00:30:00.000Z');

      expect(obtenerFechaHoyLocal(fechaLimite)).toBe('2026-11-30');
      expect(obtenerMesActualLocal(fechaLimite)).toBe('2026-11');
    });

    it('mantiene noviembre hasta las 23:59:59 ART y cambia a diciembre recién a las 00:00:00 ART', () => {
      const finNoviembreArt = new Date('2026-11-30T23:59:59-03:00');
      const inicioDiciembreArt = new Date('2026-12-01T00:00:00-03:00');

      expect(obtenerFechaHoyLocal(finNoviembreArt)).toBe('2026-11-30');
      expect(obtenerMesActualLocal(finNoviembreArt)).toBe('2026-11');

      expect(obtenerFechaHoyLocal(inicioDiciembreArt)).toBe('2026-12-01');
      expect(obtenerMesActualLocal(inicioDiciembreArt)).toBe('2026-12');
    });

    it('usa la hora del sistema en zona horaria Argentina cuando se invoca sin argumentos', () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-12-01T00:30:00Z'));

      expect(obtenerFechaHoyLocal()).toBe('2026-11-30');
      expect(obtenerMesActualLocal()).toBe('2026-11');
    });
  });

  describe('formatearFechaArgentina', () => {
    it('formatea YYYY-MM-DD a DD/MM/YYYY sin desplazamiento de día por UTC', () => {
      expect(formatearFechaArgentina('2026-11-30')).toBe('30/11/2026');
      expect(formatearFechaArgentina('2026-01-05')).toBe('05/01/2026');
    });

    it('extrae correctamente la fecha desde timestamps ISO y maneja cadenas vacías', () => {
      expect(formatearFechaArgentina('2026-11-30T23:45:00-03:00')).toBe('30/11/2026');
      expect(formatearFechaArgentina('')).toBe('');
    });
  });
});
