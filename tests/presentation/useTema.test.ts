// @vitest-environment happy-dom
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, renderHook, act, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  CLAVE_TEMA_STORAGE,
  ProveedorTema,
  useTema,
} from '../../src/presentation/hooks/useTema.ts';

function mockearMatchMedia(prefiereOscuro: boolean): void {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query === '(prefers-color-scheme: dark)' ? prefiereOscuro : false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

function ConsumidorTema({ testId }: { testId: string }) {
  const { tema, esOscuro, alternarTema, establecerTema } = useTema();
  return React.createElement(
    'div',
    null,
    React.createElement('span', { 'data-testid': `tema-${testId}` }, tema),
    React.createElement('span', { 'data-testid': `oscuro-${testId}` }, String(esOscuro)),
    React.createElement('button', { type: 'button', onClick: alternarTema }, `Alternar ${testId}`),
    React.createElement(
      'button',
      { type: 'button', onClick: () => establecerTema('claro') },
      `Forzar claro ${testId}`
    )
  );
}

describe('useTema y ProveedorTema', () => {
  const matchMediaOriginal = window.matchMedia;
  let metaThemeColor: HTMLMetaElement;

  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.classList.remove('dark');
    metaThemeColor = document.createElement('meta');
    metaThemeColor.setAttribute('name', 'theme-color');
    metaThemeColor.setAttribute('content', '#A6613A');
    document.head.appendChild(metaThemeColor);
    mockearMatchMedia(false);
  });

  afterEach(() => {
    cleanup();
    window.localStorage.clear();
    document.documentElement.classList.remove('dark');
    metaThemeColor.remove();
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      configurable: true,
      value: matchMediaOriginal,
    });
  });

  it('lee el tema inicial desde localStorage (lo_de_caro_tema) por sobre matchMedia', () => {
    mockearMatchMedia(false);
    window.localStorage.setItem(CLAVE_TEMA_STORAGE, 'oscuro');

    const { result } = renderHook(() => useTema(), { wrapper: ProveedorTema });

    expect(result.current.tema).toBe('oscuro');
    expect(result.current.esOscuro).toBe(true);
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(metaThemeColor.getAttribute('content')).toBe('#181513');
  });

  it('usa matchMedia("(prefers-color-scheme: dark)") como fallback cuando no hay tema guardado', () => {
    mockearMatchMedia(true);

    const { result } = renderHook(() => useTema(), { wrapper: ProveedorTema });

    expect(result.current.tema).toBe('oscuro');
    expect(result.current.esOscuro).toBe(true);
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(metaThemeColor.getAttribute('content')).toBe('#181513');
  });

  it('funciona dentro de ProveedorTema sincronizando consumidores, clase .dark, localStorage y meta theme-color', async () => {
    const user = userEvent.setup();

    render(
      React.createElement(
        ProveedorTema,
        null,
        React.createElement(ConsumidorTema, { testId: 'uno' }),
        React.createElement(ConsumidorTema, { testId: 'dos' })
      )
    );

    expect(screen.getByTestId('tema-uno')).toHaveTextContent('claro');
    expect(screen.getByTestId('tema-dos')).toHaveTextContent('claro');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(metaThemeColor.getAttribute('content')).toBe('#A6613A');

    await user.click(screen.getByRole('button', { name: 'Alternar uno' }));

    expect(screen.getByTestId('tema-uno')).toHaveTextContent('oscuro');
    expect(screen.getByTestId('oscuro-uno')).toHaveTextContent('true');
    expect(screen.getByTestId('tema-dos')).toHaveTextContent('oscuro');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(window.localStorage.getItem(CLAVE_TEMA_STORAGE)).toBe('oscuro');
    expect(metaThemeColor.getAttribute('content')).toBe('#181513');

    await user.click(screen.getByRole('button', { name: 'Forzar claro dos' }));

    expect(screen.getByTestId('tema-uno')).toHaveTextContent('claro');
    expect(screen.getByTestId('oscuro-dos')).toHaveTextContent('false');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(window.localStorage.getItem(CLAVE_TEMA_STORAGE)).toBe('claro');
    expect(metaThemeColor.getAttribute('content')).toBe('#A6613A');
  });

  it('funciona en modo standalone sin ProveedorTema actualizando DOM, localStorage y meta theme-color', () => {
    mockearMatchMedia(false);

    const { result } = renderHook(() => useTema());

    expect(result.current.tema).toBe('claro');
    expect(result.current.esOscuro).toBe(false);
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(metaThemeColor.getAttribute('content')).toBe('#A6613A');

    act(() => {
      result.current.alternarTema();
    });

    expect(result.current.tema).toBe('oscuro');
    expect(result.current.esOscuro).toBe(true);
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(window.localStorage.getItem(CLAVE_TEMA_STORAGE)).toBe('oscuro');
    expect(metaThemeColor.getAttribute('content')).toBe('#181513');

    act(() => {
      result.current.alternarTema();
    });

    expect(result.current.tema).toBe('claro');
    expect(result.current.esOscuro).toBe(false);
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(window.localStorage.getItem(CLAVE_TEMA_STORAGE)).toBe('claro');
    expect(metaThemeColor.getAttribute('content')).toBe('#A6613A');
  });
});
