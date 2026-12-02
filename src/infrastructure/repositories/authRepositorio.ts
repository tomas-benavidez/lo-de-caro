import { SupabaseClient } from '@supabase/supabase-js';
import { supabase as clientePorDefecto } from '../supabase/cliente.ts';
import {
  Usuario,
  CredencialesLogin,
  mapearErrorAuth,
} from '../../domain/models/auth.ts';

interface ErrorAuthShape {
  status?: number;
  code?: string;
  message?: string;
}

function esRechazoAutenticacion(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }

  const err = error as ErrorAuthShape;
  if (err.status === 401 || err.status === 403) {
    return true;
  }

  const codigosRechazo = new Set([
    'bad_jwt',
    'session_not_found',
    'session_expired',
    'user_not_found',
    'invalid_credentials',
    'refresh_token_not_found',
  ]);
  if (err.code && codigosRechazo.has(err.code)) {
    return true;
  }

  const mensaje = (err.message || '').toLowerCase();
  return (
    mensaje.includes('invalid jwt') ||
    mensaje.includes('jwt expired') ||
    mensaje.includes('invalid claim') ||
    mensaje.includes('token expired') ||
    mensaje.includes('invalid token') ||
    mensaje.includes('session_not_found') ||
    mensaje.includes('user from sub claim in jwt does not exist') ||
    mensaje.includes('unauthorized')
  );
}

/**
 * Repositorio de infraestructura para la gestión de autenticación sobre Supabase Auth.
 */
export class AuthRepositorio {
  constructor(private cliente: SupabaseClient = clientePorDefecto) {}

  /**
   * Inicia sesión con correo electrónico y contraseña.
   */
  async iniciarSesion(credenciales: CredencialesLogin): Promise<Usuario> {
    const emailLimpio = credenciales.email.trim().toLowerCase();
    const password = credenciales.password;

    const { data, error } = await this.cliente.auth.signInWithPassword({
      email: emailLimpio,
      password,
    });

    if (error) {
      throw new Error(mapearErrorAuth(error));
    }

    if (!data.user) {
      throw new Error('No se pudo obtener la información de usuario.');
    }

    return {
      id: data.user.id,
      email: data.user.email ?? emailLimpio,
    };
  }

  /**
   * Cierra la sesión activa actual.
   */
  async cerrarSesion(): Promise<void> {
    const { error } = await this.cliente.auth.signOut();
    if (error) {
      throw new Error(mapearErrorAuth(error));
    }
  }

  /**
   * Obtiene la sesión activa y la verifica contra el servidor con `getUser()`.
   * Ante rechazo explícito de autenticación (401/403/JWT inválido) cierra sesión y retorna null.
   * Ante error transitorio de red (offline móvil) preserva la sesión local.
   */
  async obtenerSesion(): Promise<Usuario | null> {
    try {
      const { data: sessionData, error: sessionError } = await this.cliente.auth.getSession();
      if (sessionError || !sessionData.session?.user) {
        return null;
      }

      const usuarioLocal = sessionData.session.user;

      try {
        const { data: userData, error: userError } = await this.cliente.auth.getUser();
        if (userError) {
          if (esRechazoAutenticacion(userError)) {
            try {
              await this.cliente.auth.signOut();
            } catch {
              // Ignorar error secundario al limpiar sesión rechazada
            }
            return null;
          }
          return {
            id: usuarioLocal.id,
            email: usuarioLocal.email ?? '',
          };
        }

        const usuarioVerificado = userData?.user ?? usuarioLocal;
        return {
          id: usuarioVerificado.id,
          email: usuarioVerificado.email ?? '',
        };
      } catch (err) {
        if (esRechazoAutenticacion(err)) {
          try {
            await this.cliente.auth.signOut();
          } catch {
            // Ignorar error secundario al limpiar sesión rechazada
          }
          return null;
        }
        return {
          id: usuarioLocal.id,
          email: usuarioLocal.email ?? '',
        };
      }
    } catch {
      return null;
    }
  }

  /**
   * Se suscribe a los cambios de estado de autenticación (login, logout, refresh de token).
   * Retorna una función para cancelar la suscripción (cleanup).
   */
  alCambiarEstadoAuth(callback: (usuario: Usuario | null) => void): () => void {
    const { data } = this.cliente.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        callback({
          id: session.user.id,
          email: session.user.email ?? '',
        });
      } else {
        callback(null);
      }
    });

    return () => {
      data.subscription.unsubscribe();
    };
  }
}

/**
 * Instancia singleton para uso en toda la aplicación.
 */
export const authRepositorio = new AuthRepositorio();
