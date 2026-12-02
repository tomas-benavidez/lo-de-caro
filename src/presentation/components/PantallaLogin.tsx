import React, { useState } from 'react';
import { CredencialesLogin } from '../../domain/models/auth.ts';
import { useTema } from '../hooks/useTema.ts';
import { Boton } from './Boton.tsx';

export interface PantallaLoginProps {
  onIniciarSesion: (credenciales: CredencialesLogin) => Promise<void>;
  error?: string | null;
  onLimpiarError?: () => void;
}

/**
 * Pantalla de inicio de sesión privada y mobile-first para "Lo de Caro".
 * Cumple con los 5 estados obligatorios en cada control UI y soporte Claro/Oscuro.
 */
export const PantallaLogin: React.FC<PantallaLoginProps> = ({
  onIniciarSesion,
  error: errorExterno,
  onLimpiarError,
}) => {
  const { esOscuro, alternarTema } = useTema();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mostrarPassword, setMostrarPassword] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [errorLocal, setErrorLocal] = useState<string | null>(null);

  const errorActual = errorExterno || errorLocal;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorLocal(null);
    if (onLimpiarError) onLimpiarError();

    const emailTrim = email.trim().toLowerCase();
    if (!emailTrim) {
      setErrorLocal('Ingresá tu correo electrónico.');
      return;
    }

    const regexEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!regexEmail.test(emailTrim)) {
      setErrorLocal('Ingresá un correo electrónico válido.');
      return;
    }

    if (!password) {
      setErrorLocal('Ingresá tu contraseña.');
      return;
    }

    setCargando(true);
    try {
      await onIniciarSesion({ email: emailTrim, password });
    } catch (err) {
      const mensaje =
        err instanceof Error
          ? err.message
          : 'El correo electrónico o la contraseña son incorrectos.';
      setErrorLocal(mensaje);
    } finally {
      setCargando(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex flex-col justify-center items-center px-4 py-8 sm:px-6 relative bg-[url('/backgrounds/back_mobile_1.png')] md:bg-[url('/backgrounds/back_desktop_1.png')] bg-cover bg-center bg-fixed">
      {/* Velo reforzado para contraste nítido en modo claro y oscuro */}
      <div className="absolute inset-0 bg-[#F3EFE0]/88 dark:bg-[#181513]/88 backdrop-blur-[2px] pointer-events-none" />

      {/* Botón de cambio de tema Claro/Oscuro con 5 estados UI */}
      <div className="absolute top-4 right-4 z-20">
        <button
          type="button"
          onClick={alternarTema}
          aria-label={esOscuro ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
          className="inline-flex items-center gap-2 px-3 py-2 text-xs font-semibold rounded-xl border shadow-md transition-all
            bg-white/95 dark:bg-[#24201D]/95
            border-stone-300 dark:border-[#3A332E]
            text-stone-800 dark:text-[#F5F2E4]
            hover:bg-stone-100 dark:hover:bg-[#2E2925] hover:border-stone-400 dark:hover:border-[#524841]
            active:scale-[0.98] active:bg-stone-200 dark:active:bg-[#3A332E]
            focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro focus-visible:ring-offset-2 focus-visible:ring-offset-[#F3EFE0] dark:focus-visible:ring-offset-[#181513]
            disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {esOscuro ? (
            <svg className="w-4 h-4 text-marca-canelaClaro" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                d="M12 3v1m0 16v1m8.66-10h-1M4.34 12h-1m15.07 6.07l-.7-.7M6.34 6.34l-.7-.7m12.02 0l-.7.7M6.34 17.66l-.7.7M12 8a4 4 0 100 8 4 4 0 000-8z"
              />
            </svg>
          ) : (
            <svg className="w-4 h-4 text-marca-canela" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z"
              />
            </svg>
          )}
          <span>{esOscuro ? 'Claro' : 'Oscuro'}</span>
        </button>
      </div>

      {/* Tarjeta opaca con borde y sombra reales */}
      <div className="relative z-10 w-full max-w-[400px] sm:max-w-md bg-white dark:bg-[#24201D] rounded-3xl shadow-2xl border border-stone-200 dark:border-[#3A332E] overflow-hidden">
        <div className="h-2 w-full bg-gradient-to-r from-marca-tomate via-marca-canela to-marca-otono" />

        {/* Cabecera minimalista */}
        <div className="pt-6 pb-5 px-6 text-center border-b border-stone-200 dark:border-[#3A332E]">
          <div className="mb-3 flex justify-center">
            <img
              src={esOscuro ? '/logos/png beige.svg' : '/logos/png rojo.svg'}
              alt="Logo Lo de Caro"
              className="h-11 sm:h-12 w-auto object-contain"
              onError={(e) => {
                (e.target as HTMLElement).style.display = 'none';
              }}
            />
          </div>

          <img
            src="/personajes/personaje_principal.png"
            alt="Caro, cocinera y creadora de Lo de Caro"
            className="w-24 h-24 sm:w-28 sm:h-28 object-contain mx-auto mb-2 drop-shadow-md"
          />

          <h1 className="text-xl sm:text-2xl font-bold text-marca-canela dark:text-marca-canelaClaro tracking-tight">
            Iniciar sesión
          </h1>
          <p className="text-xs sm:text-sm text-stone-600 dark:text-stone-300 mt-1">
            Ingresá para administrar recetas, stock y ventas.
          </p>
        </div>

        {/* Formulario de Login */}
        <form onSubmit={handleSubmit} className="p-6 sm:p-8 space-y-4" noValidate>
          {errorActual && (
            <div
              role="alert"
              aria-live="assertive"
              className="p-3.5 rounded-xl bg-red-50 dark:bg-[#3A1C19] border border-red-300 dark:border-[#7A2F27] text-marca-tomate dark:text-[#F7A399] text-xs sm:text-sm font-medium flex items-start gap-2 shadow-sm"
            >
              <svg
                className="w-5 h-5 flex-shrink-0 mt-0.5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                />
              </svg>
              <span className="flex-1">{errorActual}</span>
            </div>
          )}

          {/* Campo: Correo Electrónico */}
          <div className="space-y-1.5 text-left">
            <label
              htmlFor="email"
              className="block text-xs sm:text-sm font-bold text-stone-800 dark:text-[#F5F2E4]"
            >
              Correo electrónico
            </label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              required
              disabled={cargando}
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (errorActual) {
                  setErrorLocal(null);
                  if (onLimpiarError) onLimpiarError();
                }
              }}
              placeholder="caro@lodecaro.com"
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border shadow-sm transition-all
                bg-white dark:bg-[#1A1715]
                border-stone-300 dark:border-[#4A413B]
                text-stone-900 dark:text-[#F5F2E4]
                placeholder-stone-400 dark:placeholder-stone-500
                hover:border-stone-400 dark:hover:border-[#63574F]
                active:border-marca-canela dark:active:border-marca-canelaClaro
                focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro focus-visible:border-marca-canela dark:focus-visible:border-marca-canelaClaro focus-visible:ring-offset-1 focus-visible:ring-offset-white dark:focus-visible:ring-offset-[#24201D]
                disabled:bg-stone-100 dark:disabled:bg-[#151210] disabled:text-stone-400 dark:disabled:text-stone-600 disabled:cursor-not-allowed"
            />
          </div>

          {/* Campo: Contraseña */}
          <div className="space-y-1.5 text-left">
            <label
              htmlFor="password"
              className="block text-xs sm:text-sm font-bold text-stone-800 dark:text-[#F5F2E4]"
            >
              Contraseña
            </label>
            <div className="relative">
              <input
                id="password"
                name="password"
                type={mostrarPassword ? 'text' : 'password'}
                autoComplete="current-password"
                required
                disabled={cargando}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (errorActual) {
                    setErrorLocal(null);
                    if (onLimpiarError) onLimpiarError();
                  }
                }}
                placeholder="••••••••"
                className="w-full px-3.5 py-2.5 pr-10 text-sm rounded-xl border shadow-sm transition-all
                  bg-white dark:bg-[#1A1715]
                  border-stone-300 dark:border-[#4A413B]
                  text-stone-900 dark:text-[#F5F2E4]
                  placeholder-stone-400 dark:placeholder-stone-500
                  hover:border-stone-400 dark:hover:border-[#63574F]
                  active:border-marca-canela dark:active:border-marca-canelaClaro
                  focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro focus-visible:border-marca-canela dark:focus-visible:border-marca-canelaClaro focus-visible:ring-offset-1 focus-visible:ring-offset-white dark:focus-visible:ring-offset-[#24201D]
                  disabled:bg-stone-100 dark:disabled:bg-[#151210] disabled:text-stone-400 dark:disabled:text-stone-600 disabled:cursor-not-allowed"
              />
              <button
                type="button"
                onClick={() => setMostrarPassword((prev) => !prev)}
                disabled={cargando}
                aria-label={mostrarPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
                className="absolute inset-y-0 right-0 px-3 flex items-center text-stone-500 dark:text-stone-400 transition-colors rounded-r-xl
                  hover:text-stone-800 dark:hover:text-[#F5F2E4]
                  active:text-marca-canela dark:active:text-marca-canelaClaro
                  focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro
                  disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {mostrarPassword ? (
                  <svg
                    className="h-5 w-5"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    aria-hidden="true"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                      d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l18 18"
                    />
                  </svg>
                ) : (
                  <svg
                    className="h-5 w-5"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    aria-hidden="true"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                      d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                    />
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                      d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"
                    />
                  </svg>
                )}
              </button>
            </div>
          </div>

          <div className="pt-2">
            <Boton
              type="submit"
              variante="primario"
              tamano="grande"
              disabled={cargando}
              className="w-full flex justify-center py-3 text-sm font-bold shadow-md tracking-wide rounded-xl"
            >
              {cargando ? (
                <span className="inline-flex items-center gap-2">
                  <svg
                    className="animate-spin h-4 w-4 text-white"
                    xmlns="http://www.w3.org/2000/svg"
                    fill="none"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <circle
                      className="opacity-25"
                      cx="12"
                      cy="12"
                      r="10"
                      stroke="currentColor"
                      strokeWidth="4"
                    />
                    <path
                      className="opacity-75"
                      fill="currentColor"
                      d="M4 12a8 8 0 018-8v8H4z"
                    />
                  </svg>
                  <span>Ingresando...</span>
                </span>
              ) : (
                'Ingresar'
              )}
            </Boton>
          </div>
        </form>

        {/* Pie de tarjeta */}
        <div className="bg-stone-50 dark:bg-[#1E1A17] border-t border-stone-200 dark:border-[#3A332E] py-3 px-6 text-center">
          <p className="text-xs text-stone-600 dark:text-stone-400 font-medium">
            Lo de Caro — Comida Casera
          </p>
        </div>
      </div>
    </div>
  );
};
