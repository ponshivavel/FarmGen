import React, { useState } from 'react';
import {
  Eye,
  EyeOff,
  Lock,
  User,
  AlertCircle,
  RefreshCw,
  UserPlus,
  Sprout,
  Building2,
  ArrowRight,
  Zap,
} from 'lucide-react';
import { login } from '../../services/authService';
import { loginWithFirebaseEmail, loginWithGooglePopup } from '../../services/firebaseAuthService';
import { FarmGenLogo } from '../common/FarmGenLogo';

interface LoginPageProps {
  onLoginSuccess: (role: 'FARMER' | 'ADMIN' | 'BUYER', userData?: any, isNewUser?: boolean) => void;
  onNavigateToRegister?: (role?: 'FARMER' | 'BUYER') => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({
  onLoginSuccess,
  onNavigateToRegister,
}) => {
  // Role selection: 'FARMER' | 'BUYER' | null (null represents "both no" -> white background)
  const [selectedRole, setSelectedRole] = useState<'FARMER' | 'BUYER' | null>(null);
  const [username, setUsername] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Toggle or select role
  const handleToggleRole = (role: 'FARMER' | 'BUYER') => {
    setErrorMessage(null);
    if (selectedRole === role) {
      // Deselect -> "both no" -> background turns white
      setSelectedRole(null);
      setUsername('');
      setPassword('');
    } else {
      setSelectedRole(role);
      if (role === 'FARMER') {
        setUsername('FARM001');
        setPassword('farmer123');
      } else {
        setUsername('BYR001');
        setPassword('buyer123');
      }
    }
  };

  const handleQuickDemoLogin = async (role: 'FARMER' | 'BUYER') => {
    setSelectedRole(role);
    setIsSubmitting(true);
    setErrorMessage(null);

    const u = role === 'FARMER' ? 'FARM001' : 'BYR001';
    const p = role === 'FARMER' ? 'farmer123' : 'buyer123';
    setUsername(u);
    setPassword(p);

    try {
      const result = await login(u, p);
      if (result.success && result.role) {
        setIsSubmitting(false);
        const userPayload = result.role === 'BUYER' ? (result as any).buyer : result.farmer;
        onLoginSuccess(result.role, userPayload);
        return;
      }
      setIsSubmitting(false);
      setErrorMessage(result.error || 'Demo login failed. Please verify server connection.');
    } catch (err: any) {
      setIsSubmitting(false);
      setErrorMessage(err?.message || 'Error executing demo login');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password.trim()) {
      setErrorMessage('Please enter both username and password.');
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    // 1. Try unified auth (admin credentials, buyer credentials, or farmer credentials)
    // Note: Admin credentials (adminfarmgen / admin123 or email) are recognized seamlessly by backend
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
    const res = await loginWithGooglePopup();
    setIsSubmitting(false);

    if (res.success && res.profile) {
      onLoginSuccess('FARMER', {
        farmer_id: res.profile.farmerId,
        farmer_name: res.profile.farmerName,
      });
    } else if (res.error) {
      setErrorMessage(res.error);
    }
  };

  // Background styling rule:
  // If Farmer arrow appears -> Green background (bg-emerald-50)
  // If Marketer arrow appears -> Orange background (bg-orange-50)
  // Else (both no) -> White background (bg-white)
  const pageBgClass =
    selectedRole === 'FARMER'
      ? 'bg-emerald-50'
      : selectedRole === 'BUYER'
      ? 'bg-orange-50'
      : 'bg-white';

  return (
    <div
      className={`min-h-screen text-slate-800 flex flex-col justify-center py-10 px-4 sm:px-6 lg:px-8 font-sans transition-colors duration-300 ease-in-out ${pageBgClass}`}
    >
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        {/* Brand Logo */}
        <div className="flex flex-col items-center">
          <div className="mb-2.5">
            <FarmGenLogo size={60} variant="icon-only" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            FarmGen
          </h1>
          <p className="text-xs text-slate-500 mt-0.5 font-normal text-center">
            Smart Farming &amp; Produce Marketplace
          </p>
        </div>
      </div>

      <div className="mt-6 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white py-8 px-6 sm:px-8 rounded-3xl border border-slate-200/90 shadow-xl transition-all">
          {/* Role Selection: Farmer vs Marketer */}
          <div className="mb-6 border-b border-slate-100 pb-5">
            <h2 className="text-sm font-bold text-slate-900 mb-1">
              Select Account Type
            </h2>
            <p className="text-xs text-slate-500 mb-3">
              Choose who you are to sign in
            </p>

            {/* Clean Farmer & Marketer Buttons */}
            <div className="grid grid-cols-2 gap-3 mt-2">
              {/* Button 1: Farmer */}
              <button
                type="button"
                onClick={() => handleToggleRole('FARMER')}
                className={`py-3 px-4 rounded-2xl font-bold text-xs sm:text-sm transition-all flex items-center justify-between cursor-pointer border ${
                  selectedRole === 'FARMER'
                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm ring-2 ring-emerald-500/20'
                    : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                }`}
              >
                <div className="flex items-center gap-2">
                  <Sprout
                    className={`w-4 h-4 shrink-0 ${
                      selectedRole === 'FARMER' ? 'text-white' : 'text-emerald-600'
                    }`}
                  />
                  <span>Farmer</span>
                </div>
                {/* Arrow appears when Farmer is selected */}
                {selectedRole === 'FARMER' && (
                  <ArrowRight className="w-4 h-4 text-white animate-in slide-in-from-left-1 duration-150" />
                )}
              </button>

              {/* Button 2: Marketer */}
              <button
                type="button"
                onClick={() => handleToggleRole('BUYER')}
                className={`py-3 px-4 rounded-2xl font-bold text-xs sm:text-sm transition-all flex items-center justify-between cursor-pointer border ${
                  selectedRole === 'BUYER'
                    ? 'bg-orange-600 text-white border-orange-600 shadow-sm ring-2 ring-orange-500/20'
                    : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                }`}
              >
                <div className="flex items-center gap-2">
                  <Building2
                    className={`w-4 h-4 shrink-0 ${
                      selectedRole === 'BUYER' ? 'text-white' : 'text-orange-600'
                    }`}
                  />
                  <span>Marketer</span>
                </div>
                {/* Arrow appears when Marketer is selected */}
                {selectedRole === 'BUYER' && (
                  <ArrowRight className="w-4 h-4 text-white animate-in slide-in-from-left-1 duration-150" />
                )}
              </button>
            </div>
          </div>

          {/* Quick Demo Access Bar */}
          <div className="mb-5 p-2.5 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs text-slate-600 font-medium">
              <Zap className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              <span>Demo Login:</span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleQuickDemoLogin('FARMER')}
                disabled={isSubmitting}
                className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 hover:bg-emerald-100 border border-emerald-200 text-[11px] font-semibold transition cursor-pointer disabled:opacity-50"
              >
                Demo Farmer
              </button>
              <button
                type="button"
                onClick={() => handleQuickDemoLogin('BUYER')}
                disabled={isSubmitting}
                className="px-2.5 py-1 rounded-lg bg-orange-50 text-orange-800 hover:bg-orange-100 border border-orange-200 text-[11px] font-semibold transition cursor-pointer disabled:opacity-50"
              >
                Demo Marketer
              </button>
            </div>
          </div>

          {errorMessage && (
            <div
              id="login-error-alert"
              className="mb-5 p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2 animate-in fade-in"
            >
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Sign In Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="login-username"
                className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5"
              >
                {selectedRole === 'FARMER'
                  ? 'Farmer ID or Email'
                  : selectedRole === 'BUYER'
                  ? 'Marketer ID or Email'
                  : 'Username or Email'}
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
                  placeholder={
                    selectedRole === 'FARMER'
                      ? 'e.g. FARM001 or farmer@farmgen.com'
                      : selectedRole === 'BUYER'
                      ? 'e.g. BYR001 or buyer@farmgen.com'
                      : 'Enter ID or Email'
                  }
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
              className={`w-full mt-4 py-3 px-4 rounded-xl text-white font-semibold text-sm transition shadow-2xs disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer ${
                selectedRole === 'BUYER'
                  ? 'bg-orange-600 hover:bg-orange-700'
                  : 'bg-emerald-600 hover:bg-emerald-700'
              }`}
            >
              {isSubmitting ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Signing In...</span>
                </>
              ) : (
                <span>
                  {selectedRole === 'FARMER'
                    ? 'Sign In as Farmer'
                    : selectedRole === 'BUYER'
                    ? 'Sign In as Marketer'
                    : 'Sign In'}
                </span>
              )}
            </button>
          </form>

          {/* Google Sign In option */}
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
                  onClick={() => onNavigateToRegister(selectedRole || 'FARMER')}
                  className={`text-xs hover:underline font-semibold inline-flex items-center gap-1.5 transition cursor-pointer ${
                    selectedRole === 'BUYER'
                      ? 'text-orange-700 hover:text-orange-800'
                      : 'text-emerald-700 hover:text-emerald-800'
                  }`}
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>
                    {selectedRole === 'BUYER'
                      ? 'New marketer? Register your business'
                      : 'New farmer? Create an account'}
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
