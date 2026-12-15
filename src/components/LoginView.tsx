import React, { useEffect, useState } from 'react';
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
import { fetchBootstrapStatus, loginWithCredentials } from '../lib/authService';
import gymflowIcon from '../assets/images/gymflow_app_icon_1788414825210.jpg';

interface LoginViewProps {
  onLoginSuccess: (user: SystemUser) => void;
}

export const LoginView: React.FC<LoginViewProps> = ({ onLoginSuccess }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUser = username.trim();
    if (!cleanUser || !password) {
      setErrorMessage('Ingresa tu usuario y contraseña para continuar.');
      return;
    }

    setErrorMessage(null);
    setIsLoading(true);
    try {
      const { user } = await loginWithCredentials(cleanUser, password);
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

  const handleFillInitialCredentials = () => {
    setUsername('admin');
    setPassword('admin');
    setErrorMessage(null);
  };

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
              disabled={isLoading}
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
                  <strong className="font-mono text-[#c3f400]">admin</strong>. Una vez dentro, podrás actualizar tus credenciales y crear perfiles adicionales.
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
