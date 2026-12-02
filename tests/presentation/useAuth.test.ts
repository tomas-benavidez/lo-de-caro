// @vitest-environment happy-dom
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { useEffect } from 'react';
import { renderHook, act, waitFor, cleanup } from '@testing-library/react';
import { SupabaseClient } from '@supabase/supabase-js';
import { AuthRepositorio } from '../../src/infrastructure/repositories/authRepositorio.ts';
import { useAuth } from '../../src/presentation/hooks/useAuth.ts';

type ListenerAuth = (
  evento: string,
  session: { user: { id: string; email?: string } } | null
) => void;

function crearMockAuth(usuarioInicial: { id: string; email: string } | null) {
  let listenerRegistrado: ListenerAuth | null = null;
  const unsubscribe = vi.fn();

  const authMock = {
    getSession: vi.fn().mockResolvedValue({
      data: { session: usuarioInicial ? { user: usuarioInicial } : null },
      error: null,
    }),
    getUser: vi.fn().mockResolvedValue({
      data: { user: usuarioInicial },
      error: null,
    }),
    signInWithPassword: vi.fn(),
    signOut: vi.fn().mockResolvedValue({ error: null }),
    onAuthStateChange: vi.fn((cb: ListenerAuth) => {
      listenerRegistrado = cb;
      return {
        data: {
          subscription: {
            unsubscribe,
          },
        },
      };
    }),
  };

  const supabaseMock = { auth: authMock } as unknown as SupabaseClient;
  const repo = new AuthRepositorio(supabaseMock);

  return {
    repo,
    authMock,
    unsubscribe,
    emitirCambioAuth: (
      evento: string,
      session: { user: { id: string; email?: string } } | null
    ) => {
      listenerRegistrado?.(evento, session);
    },
  };
}

describe('Hook useAuth', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    window.localStorage.clear();
  });

  it('conserva la referencia exacta de usuario y evita re-disparar efectos ante TOKEN_REFRESHED con mismo id y email', async () => {
    const { repo, emitirCambioAuth } = crearMockAuth({
      id: 'user-caro-1',
      email: 'caro@lodecaro.com',
    });

    const onCambioUsuario = vi.fn();

    const { result } = renderHook(() => {
      const auth = useAuth(repo);
      useEffect(() => {
        onCambioUsuario(auth.usuario);
      }, [auth.usuario]);
      return auth;
    });

    await waitFor(() => {
      expect(result.current.cargandoSesion).toBe(false);
    });

    const referenciaInicial = result.current.usuario;
    expect(referenciaInicial).toEqual({
      id: 'user-caro-1',
      email: 'caro@lodecaro.com',
    });

    const invocacionesTrasCarga = onCambioUsuario.mock.calls.length;

    // Simula evento TOKEN_REFRESHED con un nuevo objeto { id, email } idéntico
    act(() => {
      emitirCambioAuth('TOKEN_REFRESHED', {
        user: {
          id: 'user-caro-1',
          email: 'caro@lodecaro.com',
        },
      });
    });

    expect(result.current.usuario).toBe(referenciaInicial);
    expect(onCambioUsuario).toHaveBeenCalledTimes(invocacionesTrasCarga);

    // Si cambia el email o usuario, sí actualiza la referencia y notifica a los consumidores
    act(() => {
      emitirCambioAuth('USER_UPDATED', {
        user: {
          id: 'user-caro-1',
          email: 'nuevo@lodecaro.com',
        },
      });
    });

    expect(result.current.usuario).not.toBe(referenciaInicial);
    expect(result.current.usuario).toEqual({
      id: 'user-caro-1',
      email: 'nuevo@lodecaro.com',
    });
    expect(onCambioUsuario).toHaveBeenCalledTimes(invocacionesTrasCarga + 1);
  });

  it('cerrarSesion limpia todos los borradores lo_de_caro_borrador_* y deja usuario en null', async () => {
    const { repo, authMock } = crearMockAuth({
      id: 'user-caro-1',
      email: 'caro@lodecaro.com',
    });

    window.localStorage.setItem(
      'lo_de_caro_borrador_venta_nuevo',
      '{"datos":{"items":[]},"guardadoEn":1700000000000}'
    );
    window.localStorage.setItem(
      'lo_de_caro_borrador_gasto_123',
      '{"datos":{"monto":"5000"},"guardadoEn":1700000000000}'
    );
    window.localStorage.setItem('clave_externa_no_borrador', 'preservada');

    const { result } = renderHook(() => useAuth(repo));

    await waitFor(() => {
      expect(result.current.cargandoSesion).toBe(false);
      expect(result.current.usuario).not.toBeNull();
    });

    await act(async () => {
      await result.current.cerrarSesion();
    });

    expect(authMock.signOut).toHaveBeenCalledTimes(1);
    expect(result.current.usuario).toBeNull();
    expect(window.localStorage.getItem('lo_de_caro_borrador_venta_nuevo')).toBeNull();
    expect(window.localStorage.getItem('lo_de_caro_borrador_gasto_123')).toBeNull();
    expect(window.localStorage.getItem('clave_externa_no_borrador')).toBe('preservada');
  });
});
