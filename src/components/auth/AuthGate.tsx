import React, { useRef, useState } from 'react';
import { ArrowLeft, Eye, EyeOff, Lock, ShieldCheck, UserPlus, LogIn } from 'lucide-react';
import { MitraMascot } from '../mascot/MitraMascot';
import { DarpanLogo } from '../layout/DarpanLogo';
import { loginApi, registerApi, type AuthUser } from '../../lib/api';

interface AuthGateProps {
  initialMode?: 'login' | 'register';
  onAuthenticated: (user: AuthUser) => void;
  onBack?: () => void;
}

type AuthMode = 'login' | 'register';

export const AuthGate: React.FC<AuthGateProps> = ({
  initialMode = 'login',
  onAuthenticated,
  onBack,
}) => {
  const [authMode, setAuthMode] = useState<AuthMode>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [mitraHidden, setMitraHidden] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(false);
  const inFlightRef = useRef(false);

  const isRegister = authMode === 'register';

  const switchMode = (next: AuthMode) => {
    setAuthMode(next);
    setError(null);
    setStatusMessage(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (inFlightRef.current) return;

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }
    if (isRegister && password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }

    inFlightRef.current = true;
    setSubmitting(true);
    setError(null);
    setStatusMessage(isRegister ? 'Creating your private workspace…' : 'Signing you in…');

    try {
      const user = isRegister
        ? await registerApi({
            email: trimmedEmail,
            password,
            name: name.trim() || undefined,
          })
        : await loginApi({ email: trimmedEmail, password });
      onAuthenticated(user);
    } catch (err) {
      setStatusMessage(null);
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to authenticate right now. Please try again.'
      );
    } finally {
      inFlightRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4 py-10">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:rounded-xl focus:bg-emerald-400 focus:text-[#0B0D12] focus:text-xs focus:font-semibold focus:shadow-lg"
      >
        Skip to main content
      </a>
      <div className="w-full max-w-md space-y-5">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-400 hover:text-emerald-300 px-2 py-1 -ml-2 rounded-lg transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            Back to Home
          </button>
        )}

        {/* Brand Header */}
        <header className="text-center space-y-2">
          <div className="inline-flex items-center gap-2.5 justify-center">
            <DarpanLogo className="w-11 h-11" />
            <div className="text-left leading-tight">
              <div className="text-xl font-bold tracking-tight text-gray-100">
                Darpan <span className="text-emerald-400">AI</span>
              </div>
              <div className="text-[11px] text-gray-400 tracking-wide">
                Your year. Your evidence.
              </div>
            </div>
          </div>
        </header>

        {/* Mitra Companion */}
        <MitraMascot
          mood="curious"
          callout={
            isRegister
              ? 'Create your account — records stay isolated in your own private browser workspace.'
              : 'Sign in with your Darpan account to access evidence-grounded Gemini insights.'
          }
          hidden={mitraHidden}
          reduceMotion={reduceMotion}
          onToggleHidden={() => setMitraHidden((v) => !v)}
          onToggleReduceMotion={() => setReduceMotion((v) => !v)}
          compact
          interactive
        />

        {/* Frosted Dark Auth Card */}
        <main id="main-content" tabIndex={-1} className="darpan-card rounded-2xl p-6 space-y-5 border border-white/[0.09] focus:outline-none">
          <div
            role="tablist"
            aria-label="Authentication mode"
            className="grid grid-cols-2 p-1 rounded-xl bg-[#0B0D12] border border-white/10 gap-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={!isRegister}
              onClick={() => switchMode('login')}
              className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                !isRegister
                  ? 'bg-emerald-400/20 text-emerald-200 border border-emerald-400/35'
                  : 'text-gray-400 hover:text-gray-200 border border-transparent'
              }`}
            >
              <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
              Sign In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={isRegister}
              onClick={() => switchMode('register')}
              className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                isRegister
                  ? 'bg-emerald-400/20 text-emerald-200 border border-emerald-400/35'
                  : 'text-gray-400 hover:text-gray-200 border border-transparent'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
              Create Account
            </button>
          </div>

          <h1 className="text-lg font-bold tracking-tight text-gray-100">
            {isRegister ? 'Create your Darpan workspace' : 'Sign in to Darpan AI'}
          </h1>

          <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-4">
            {isRegister && (
              <div className="space-y-1.5">
                <label htmlFor="auth-name" className="block text-xs font-medium text-gray-300">
                  Name (optional)
                </label>
                <input
                  id="auth-name"
                  type="text"
                  autoComplete="name"
                  maxLength={80}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your display name"
                  className="w-full rounded-xl bg-[#0B0D12] border border-white/12 px-3.5 py-2.5 text-sm text-gray-100 placeholder:text-gray-500 focus:outline-none focus:ring-2 focus:ring-emerald-400"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="auth-email" className="block text-xs font-medium text-gray-300">
                Email address
              </label>
              <input
                id="auth-email"
                type="email"
                required
                autoComplete="email"
                maxLength={254}
                value={email}
                aria-invalid={Boolean(error)}
                aria-describedby={error ? 'auth-error-msg' : undefined}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl bg-[#0B0D12] border border-white/12 px-3.5 py-2.5 text-sm text-gray-100 placeholder:text-gray-500 focus:outline-none focus:ring-2 focus:ring-emerald-400"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="auth-password" className="block text-xs font-medium text-gray-300">
                Password
              </label>
              <div className="relative">
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete={isRegister ? 'new-password' : 'current-password'}
                  minLength={isRegister ? 8 : 1}
                  maxLength={128}
                  value={password}
                  aria-invalid={Boolean(error)}
                  aria-describedby={
                    error
                      ? 'auth-error-msg'
                      : isRegister
                        ? 'auth-password-hint'
                        : undefined
                  }
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={isRegister ? 'At least 8 characters' : 'Enter your password'}
                  className="w-full rounded-xl bg-[#0B0D12] border border-white/12 pl-3.5 pr-11 py-2.5 text-sm text-gray-100 placeholder:text-gray-500 focus:outline-none focus:ring-2 focus:ring-emerald-400"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  className="absolute inset-y-0 right-0 px-3 flex items-center text-gray-400 hover:text-gray-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 rounded-r-xl"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Eye className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              </div>
              {isRegister && (
                <p id="auth-password-hint" className="text-[11px] text-gray-400">
                  Minimum 8 characters. Hashed server-side with scrypt + unique random salt.
                </p>
              )}
            </div>

            <div aria-live="polite" className="min-h-[20px]">
              {error && (
                <p
                  id="auth-error-msg"
                  role="alert"
                  className="rounded-xl px-3 py-2 bg-rose-500/10 border border-rose-400/35 text-xs text-rose-200"
                >
                  {error}
                </p>
              )}
              {!error && statusMessage && (
                <p className="text-xs text-sky-300">{statusMessage}</p>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-sm font-semibold bg-emerald-400 text-[#0B0D12] hover:bg-emerald-300 disabled:opacity-50 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 focus-visible:ring-offset-2 focus-visible:ring-offset-[#12161F]"
            >
              <Lock className="w-4 h-4" aria-hidden="true" />
              {submitting
                ? isRegister
                  ? 'Creating Account…'
                  : 'Signing In…'
                : isRegister
                  ? 'Create Account'
                  : 'Sign In'}
            </button>
          </form>

          <div className="pt-3 border-t border-white/[0.08] flex items-start gap-2 text-[11px] text-gray-400 leading-relaxed">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              Protected by HttpOnly signed session cookies, per-user local IndexedDB isolation, and server-side Gemini API calls. Only non-private records are ever sent to Gemini.
            </span>
          </div>
        </main>
      </div>
    </div>
  );
};
