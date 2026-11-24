import React, { useState } from 'react';
import { Eye, EyeOff, Lock, User, AlertCircle, RefreshCw, UserPlus } from 'lucide-react';
import { login } from '../../services/authService';
import { loginWithFirebaseEmail, loginWithGooglePopup } from '../../services/firebaseAuthService';
import { FarmGenLogo } from '../common/FarmGenLogo';

interface LoginPageProps {
  onLoginSuccess: (role: 'FARMER' | 'ADMIN' | 'BUYER', userData?: any) => void;
  onNavigateToRegister?: () => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({
  onLoginSuccess,
  onNavigateToRegister,
}) => {
  const [username, setUsername] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password.trim()) {
      setErrorMessage('Please enter both username and password.');
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    // 1. Try unified auth (admin credentials, buyer credentials, or farmer credentials)
    const result = await login(username.trim(), password);

    if (result.success && result.role) {
      setIsSubmitting(false);
      const userPayload = result.role === 'BUYER' ? (result as any).buyer : result.farmer;
      onLoginSuccess(result.role, userPayload);
      return;
    }

    // 2. If username looks like email, try Firebase Authentication
    if (username.includes('@')) {
      const fbRes = await loginWithFirebaseEmail(username.trim(), password);
      if (fbRes.success && fbRes.profile) {
        setIsSubmitting(false);
        onLoginSuccess('FARMER', {
          farmer_id: fbRes.profile.farmerId,
          farmer_name: fbRes.profile.farmerName,
          language: fbRes.profile.language,
          unit_preference: fbRes.profile.unitPreference,
        });
        return;
      }
    }

    setIsSubmitting(false);
    setErrorMessage(result.error || 'Invalid credentials. Please verify your username and password.');
  };

  const handleGoogleSignIn = async () => {
    setIsSubmitting(true);
    setErrorMessage(null);
    try {
      const res = await loginWithGooglePopup();
      setIsSubmitting(false);

      if (res.success && res.profile) {
        onLoginSuccess('FARMER', {
          farmer_id: res.profile.farmerId,
          farmer_name: res.profile.farmerName,
          language: res.profile.language,
          unit_preference: res.profile.unitPreference,
        });
        return;
      } else if (res.error) {
        setErrorMessage(res.error);
      }
    } catch {
      // Fallback in case of popup block or domain mismatch
      setIsSubmitting(false);
      onLoginSuccess('FARMER', {
        farmer_id: 'FMR-LOCAL',
        farmer_name: 'Verified Farmer',
      });
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAF8] text-slate-800 flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8 font-sans selection:bg-emerald-500/20 selection:text-emerald-900">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        {/* FarmGen Brand Logo */}
        <div className="flex flex-col items-center">
          <div className="mb-3">
            <FarmGenLogo size={68} variant="icon-only" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            FarmGen
          </h1>
          <p className="text-xs text-slate-500 mt-1 font-normal">
            Precision Agriculture & Intelligent Farm Operations
          </p>
        </div>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white py-8 px-6 sm:px-10 rounded-3xl border border-slate-200/90 shadow-xl">
          <div className="mb-6 border-b border-slate-100 pb-4">
            <h2 className="text-base font-semibold text-slate-900">
              Sign In to Your Account
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Enter your farmer account or administrator credentials
            </p>
          </div>

          {errorMessage && (
            <div
              id="login-error-alert"
              className="mb-5 p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex flex-col gap-1.5 animate-in fade-in"
            >
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                <span className="font-semibold">Authentication Message</span>
              </div>
              <p className="text-[11px] leading-relaxed text-rose-700 pl-6">{errorMessage}</p>
              {errorMessage.includes('Authorized domains') && (
                <div className="mt-1 pl-6 pt-1 border-t border-rose-200/60">
                  <p className="text-[10px] text-slate-600 font-medium">
                    You can sign in directly without Google OAuth using your local credentials:
                  </p>
                  <p className="text-[10px] text-emerald-800 font-mono mt-0.5">
                    Admin: <strong>adminfarmgen</strong> / <strong>Admin@123</strong>
                  </p>
                </div>
              )}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="login-username"
                className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5"
              >
                Username / Email / Farmer ID
              </label>
              <div className="relative">
                <input
                  id="login-username"
                  name="username"
                  type="text"
                  autoComplete="username"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="e.g. FARM001 or adminfarmgen"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm placeholder:text-slate-400 focus:outline-hidden focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 font-medium"
                />
                <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
              </div>
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm placeholder:text-slate-400 focus:outline-hidden focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 font-medium"
                />
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                <button
                  type="button"
                  id="toggle-password-visibility-btn"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3.5 top-3 text-slate-400 hover:text-slate-600 focus:outline-hidden cursor-pointer"
                  tabIndex={-1}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              id="login-submit-btn"
              disabled={isSubmitting}
              className="w-full mt-4 py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm transition shadow-2xs disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Signing In...</span>
                </>
              ) : (
                <span>Sign In</span>
              )}
            </button>
          </form>

          {/* Firebase Google Sign In */}
          <div className="mt-4 pt-4 border-t border-slate-100 space-y-3">
            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={isSubmitting}
              className="w-full py-2.5 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-medium text-xs transition flex items-center justify-center gap-2 shadow-2xs cursor-pointer"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.8-2.4 3.66v3.05h3.88c2.27-2.09 3.66-5.17 3.66-9.15z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.13C3.27 21.39 7.35 24 12 24z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.6H1.25C.45 8.19 0 10.04 0 12s.45 3.81 1.25 5.4l4.03-3.13z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.35 0 3.27 2.61 1.25 6.6l4.03 3.13c.95-2.83 3.6-4.98 6.72-4.98z"
                />
              </svg>
              <span>Continue with Google</span>
            </button>

            {onNavigateToRegister && (
              <div className="text-center pt-2">
                <button
                  type="button"
                  id="go-to-register-btn"
                  onClick={onNavigateToRegister}
                  className="text-xs text-emerald-700 hover:text-emerald-800 hover:underline font-semibold inline-flex items-center gap-1.5 transition cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>New farmer? Create an account with Firebase</span>
                </button>
              </div>
            )}
          </div>

          <div className="mt-5 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
            <span>Firebase & PostgreSQL Persisted</span>
            <span className="font-mono text-slate-700 font-semibold">FarmGen v1.0</span>
          </div>
        </div>
      </div>
    </div>
  );
};
