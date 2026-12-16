import React, { useEffect, useState } from 'react';
import { User as FirebaseUser } from 'firebase/auth';
import {
  ShieldCheck,
  Lock,
  User,
  Eye,
  EyeOff,
  AlertCircle,
  ArrowRight,
  RefreshCw,
  Server
} from 'lucide-react';
import { SystemUser } from '../types';
import {
  fetchBootstrapStatus,
  loginWithCredentials,
  loginWithGoogleIdToken
} from '../lib/authService';
import { loginWithGoogle, logoutUser } from '../lib/firestoreService';
import gymflowIcon from '../assets/images/gymflow_app_icon_1788414825210.jpg';

interface LoginViewProps {
  onLoginSuccess: (user: SystemUser, firebaseUser?: FirebaseUser | null) => void;
}

export const LoginView: React.FC<LoginViewProps> = ({ onLoginSuccess }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [requiresInitialSetup, setRequiresInitialSetup] = useState(true);

  useEffect(() => {
    let active = true;
    fetchBootstrapStatus().then((flag) => {
      if (active) setRequiresInitialSetup(flag);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const rawUser = username || String(formData.get('username') || '');
    const rawPassword = password || String(formData.get('password') || '');
    const cleanUser = rawUser.trim();
    if (!cleanUser || !rawPassword) {
      setErrorMessage('Ingresa tu usuario y contraseña para continuar.');
      return;
    }

    setErrorMessage(null);
    setIsLoading(true);
    try {
      const { user } = await loginWithCredentials(cleanUser, rawPassword);
      if (!user || !user.id) {
        throw new Error('No se pudo validar la sesión del usuario. Intenta nuevamente.');
      }
      onLoginSuccess(user);
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error && err.message
          ? err.message
          : 'Credenciales inválidas. Verifica tus datos e inténtalo nuevamente.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setErrorMessage(null);
    setIsGoogleLoading(true);
    try {
      const { user: fbUser } = await loginWithGoogle();
      const idToken = await fbUser.getIdToken();
      try {
        const { user: sysUser } = await loginWithGoogleIdToken(idToken);
        onLoginSuccess(sysUser, fbUser);
      } catch (backendErr: unknown) {
        await logoutUser().catch(() => {});
        throw backendErr;
      }
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setErrorMessage('Se cerró la ventana de acceso de Google antes de completar el inicio de sesión.');
      } else if (code === 'auth/popup-blocked') {
        setErrorMessage('El navegador bloqueó la ventana emergente de Google. Permite ventanas emergentes e intenta de nuevo.');
      } else {
        setErrorMessage(
          err instanceof Error && err.message
            ? err.message
            : 'No se pudo iniciar sesión con Google. Intenta nuevamente.'
        );
      }
    } finally {
      setIsGoogleLoading(false);
    }
  };

  const handleFillInitialCredentials = () => {
    setUsername('admin');
    setPassword('admin');
    setErrorMessage(null);
  };

  const busy = isLoading || isGoogleLoading;

  return (
    <div className="min-h-screen w-full bg-[#1a0046] text-[#eaddff] font-body flex items-center justify-center p-4 sm:p-6 relative overflow-hidden selection:bg-[#c3f400] selection:text-[#161e00]">
      {/* Ambient kinetic glow accents */}
      <div className="pointer-events-none absolute -top-32 -left-32 w-96 h-96 rounded-full bg-[#c3f400]/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-32 -right-32 w-96 h-96 rounded-full bg-[#4700a6]/40 blur-3xl" />

      <div className="w-full max-w-md relative z-10 animate-in fade-in zoom-in-95 duration-300">
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center mb-7">
          <div className="w-16 h-16 rounded-full bg-[#c3f400] p-1 shadow-[0_0_25px_rgba(195,244,0,0.35)] mb-4 overflow-hidden">
            <img
              src={gymflowIcon}
              alt="Gymflow"
              className="w-full h-full rounded-full object-cover"
              referrerPolicy="no-referrer"
            />
          </div>
          <h1 className="font-headline text-3xl text-[#c3f400] tracking-tight uppercase">
            GYMFLOW
          </h1>
          <p className="text-xs text-[#c4c9ac] mt-1.5 tracking-wide uppercase font-semibold">
            Control Administrativo & Acceso Biométrico
          </p>
        </div>

        {/* Main Login Card */}
        <div className="bg-[#290065] border border-[#35007f] rounded-[2rem] p-6 sm:p-8 shadow-[0_25px_60px_-15px_rgba(0,0,0,0.6)]">
          <div className="flex items-center gap-3 mb-6 pb-4 border-b border-[#35007f]/70">
            <div className="w-10 h-10 rounded-2xl bg-[#140039] border border-[#35007f] text-[#c3f400] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-headline text-lg text-white leading-tight">
                Iniciar Sesión
              </h2>
              <p className="text-xs text-[#c4c9ac] mt-0.5">
                Acceso protegido por perfiles y permisos del sistema
              </p>
            </div>
          </div>

          {errorMessage && (
            <div className="mb-5 p-3.5 rounded-2xl bg-[#690005]/50 border border-[#ffb4ab]/40 flex items-start gap-2.5 text-xs text-[#ffb4ab]">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span className="leading-relaxed">{errorMessage}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="gymflow-login-username"
                className="block text-[11px] uppercase tracking-wider font-semibold text-[#c4c9ac] mb-1.5"
              >
                Usuario
              </label>
              <div className="flex items-center bg-[#140039] border border-[#35007f] focus-within:border-[#c3f400] rounded-2xl px-3.5 transition-colors">
                <User className="w-4 h-4 text-[#c4c9ac] mr-2.5 shrink-0" />
                <input
                  id="gymflow-login-username"
                  name="username"
                  type="text"
                  autoComplete="username"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  required
                  maxLength={40}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Ingresa tu usuario"
                  className="w-full bg-transparent py-3 text-sm text-white placeholder-[#c4c9ac]/50 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="gymflow-login-password"
                className="block text-[11px] uppercase tracking-wider font-semibold text-[#c4c9ac] mb-1.5"
              >
                Contraseña
              </label>
              <div className="flex items-center bg-[#140039] border border-[#35007f] focus-within:border-[#c3f400] rounded-2xl px-3.5 transition-colors">
                <Lock className="w-4 h-4 text-[#c4c9ac] mr-2.5 shrink-0" />
                <input
                  id="gymflow-login-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  required
                  maxLength={128}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Ingresa tu contraseña"
                  className="w-full bg-transparent py-3 text-sm text-white placeholder-[#c4c9ac]/50 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="text-[#c4c9ac] hover:text-white p-1 transition-colors"
                  aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full mt-2 py-3.5 px-6 rounded-full bg-[#c3f400] hover:bg-[#abd600] disabled:opacity-60 text-[#161e00] font-bold text-sm flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(195,244,0,0.3)] active:scale-[0.99] transition-all"
            >
              {isLoading ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Verificando credenciales...</span>
                </>
              ) : (
                <>
                  <span>Acceder al Sistema</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          {/* Divider */}
          <div className="relative my-5 flex items-center justify-center">
            <div className="w-full border-t border-[#35007f]" />
            <span className="px-3 bg-[#290065] text-[11px] uppercase tracking-wider text-[#c4c9ac] font-semibold shrink-0">
              o continúa con
            </span>
            <div className="w-full border-t border-[#35007f]" />
          </div>

          {/* Google Sign-In Button */}
          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={busy}
            className="w-full py-3 px-5 rounded-full bg-[#140039] hover:bg-[#35007f] disabled:opacity-60 text-white border border-[#42009b] hover:border-[#c3f400]/50 font-semibold text-sm flex items-center justify-center gap-3 transition-all active:scale-[0.99]"
          >
            {isGoogleLoading ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin text-[#c3f400]" />
                <span>Conectando con Google...</span>
              </>
            ) : (
              <>
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  />
                </svg>
                <span>Iniciar sesión con Google</span>
              </>
            )}
          </button>

          {/* Initial Super Admin bootstrap hint */}
          {requiresInitialSetup && (
            <div className="mt-6 pt-5 border-t border-[#35007f]/60">
              <div className="p-3.5 rounded-2xl bg-[#140039] border border-[#35007f] text-[11px] text-[#c4c9ac] leading-relaxed">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <div className="flex items-center gap-2 text-white font-semibold">
                    <Server className="w-3.5 h-3.5 text-[#00E5FF]" />
                    <span>Acceso Inicial de Super Administrador</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleFillInitialCredentials}
                    className="px-2.5 py-1 rounded-full bg-[#290065] hover:bg-[#35007f] text-[#c3f400] border border-[#c3f400]/40 text-[10px] font-bold transition-colors shrink-0"
                  >
                    Usar admin / admin
                  </button>
                </div>
                <p>
                  En el primer ingreso utiliza usuario <strong className="font-mono text-[#c3f400]">admin</strong> y contraseña{' '}
                  <strong className="font-mono text-[#c3f400]">admin</strong>, o inicia sesión con tu cuenta de Google autorizada.
                </p>
              </div>
            </div>
          )}
        </div>

        <p className="text-center text-[11px] text-[#c4c9ac]/70 mt-5">
          Arquitectura NestJS • PostgreSQL • Edge Connector LAN ZKTeco
        </p>
      </div>
    </div>
  );
};
