// @vitest-environment happy-dom
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, act, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { RegisterSWOptions } from 'vite-plugin-pwa/types';
import { BannerActualizacionPwa } from '../../src/presentation/components/BannerActualizacionPwa.tsx';

const actualizarSwMock = vi.fn<() => Promise<void>>();
let opcionesRegistradas: RegisterSWOptions | undefined;

vi.mock('virtual:pwa-register', () => ({
  registerSW: vi.fn((opciones?: RegisterSWOptions) => {
    opcionesRegistradas = opciones;
    return actualizarSwMock;
  }),
}));

describe('BannerActualizacionPwa', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-04T17:00:00Z'));
    opcionesRegistradas = undefined;
    actualizarSwMock.mockReset().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'onLine', {
      configurable: true,
      value: true,
    });
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'visible',
    });
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('busca actualizaciones al volver a primer plano o recuperar foco respetando el intervalo mínimo', () => {
    const updateMock = vi.fn().mockResolvedValue(undefined);
    const registroSimulado = { update: updateMock } as unknown as ServiceWorkerRegistration;

    render(<BannerActualizacionPwa />);
    expect(opcionesRegistradas?.onRegisteredSW).toBeTypeOf('function');

    act(() => {
      opcionesRegistradas?.onRegisteredSW?.('/sw.js', registroSimulado);
    });

    // Al volver visible luego de superar el intervalo mínimo, debe invocar update()
    vi.advanceTimersByTime(31_000);
    act(() => {
      Object.defineProperty(document, 'visibilityState', {
        configurable: true,
        value: 'visible',
      });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(updateMock).toHaveBeenCalledTimes(1);

    // Un focus inmediato (<30s) no debe duplicar la petición
    act(() => {
      window.dispatchEvent(new Event('focus'));
    });
    expect(updateMock).toHaveBeenCalledTimes(1);

    // Pasado el intervalo mínimo, focus sí vuelve a consultar
    vi.advanceTimersByTime(31_000);
    act(() => {
      window.dispatchEvent(new Event('focus'));
    });
    expect(updateMock).toHaveBeenCalledTimes(2);
  });

  it('no consulta actualizaciones si la pestaña queda oculta o sin conexión, ni tras desmontarse', () => {
    const updateMock = vi.fn().mockResolvedValue(undefined);
    const registroSimulado = { update: updateMock } as unknown as ServiceWorkerRegistration;

    const { unmount } = render(<BannerActualizacionPwa />);
    act(() => {
      opcionesRegistradas?.onRegisteredSW?.('/sw.js', registroSimulado);
    });

    vi.advanceTimersByTime(31_000);
    act(() => {
      Object.defineProperty(document, 'visibilityState', {
        configurable: true,
        value: 'hidden',
      });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(updateMock).not.toHaveBeenCalled();

    Object.defineProperty(navigator, 'onLine', {
      configurable: true,
      value: false,
    });
    act(() => {
      window.dispatchEvent(new Event('focus'));
    });
    expect(updateMock).not.toHaveBeenCalled();

    // Al reconectar vuelve a consultar
    Object.defineProperty(navigator, 'onLine', {
      configurable: true,
      value: true,
    });
    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    expect(updateMock).toHaveBeenCalledTimes(1);

    // Al desmontar limpia listeners y no vuelve a llamar update()
    unmount();
    vi.advanceTimersByTime(31_000);
    act(() => {
      window.dispatchEvent(new Event('focus'));
      window.dispatchEvent(new Event('online'));
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(updateMock).toHaveBeenCalledTimes(1);
  });

  it('muestra el aviso al detectar nueva versión y permite actualizar o posponer', async () => {
    vi.useRealTimers();
    const user = userEvent.setup();
    render(<BannerActualizacionPwa />);

    expect(screen.queryByText('Nueva versión disponible')).not.toBeInTheDocument();

    act(() => {
      opcionesRegistradas?.onNeedRefresh?.();
    });

    expect(screen.getByText('Nueva versión disponible')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Actualizar' }));
    expect(actualizarSwMock).toHaveBeenCalledWith(true);

    fireEvent.click(screen.getByRole('button', { name: 'Más tarde' }));
    expect(screen.queryByText('Nueva versión disponible')).not.toBeInTheDocument();
  });
});
