import React, { useState } from 'react';
import { Eye, EyeOff, Lock, User, Mail, AlertCircle, RefreshCw, ArrowLeft, ShieldCheck, Building2, MapPin, Phone, Sprout } from 'lucide-react';
import { registerWithFirebase, loginWithGooglePopup } from '../../services/firebaseAuthService';
import { setAuthToken } from '../../services/authService';
import { FarmGenLogo } from '../common/FarmGenLogo';

interface RegisterPageProps {
  onRegisterSuccess: (role: 'FARMER' | 'ADMIN' | 'BUYER', profile?: any, isNewUser?: boolean) => void;
  onNavigateToLogin: () => void;
  initialRole?: 'FARMER' | 'BUYER';
}

export const RegisterPage: React.FC<RegisterPageProps> = ({
  onRegisterSuccess,
  onNavigateToLogin,
  initialRole = 'FARMER',
}) => {
  const [selectedRole, setSelectedRole] = useState<'FARMER' | 'BUYER'>(initialRole);
  const [name, setName] = useState<string>('');
  const [farmerId, setFarmerId] = useState<string>('');
  const [companyName, setCompanyName] = useState<string>('');
  const [phone, setPhone] = useState<string>('');
  const [district, setDistrict] = useState<string>('Karur');
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [confirmPassword, setConfirmPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!name.trim() || !email.trim() || !password.trim()) {
      setErrorMessage('Please fill in all required fields.');
      return;
    }

    if (password.length < 6) {
      setErrorMessage('Password must be at least 6 characters long.');
      return;
    }

    if (password !== confirmPassword) {
      setErrorMessage('Passwords do not match. Please verify.');
      return;
    }

    setIsSubmitting(true);

    try {
      // Direct call to Python backend /api/auth/register
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          role: selectedRole,
          name: name.trim(),
          email: email.trim().toLowerCase(),
          password,
          farmer_id: farmerId.trim() || undefined,
          company_name: selectedRole === 'BUYER' ? companyName.trim() : undefined,
          phone: phone.trim() || undefined,
          district: district.trim(),
          location: `${district.trim()}, Tamil Nadu`,
        }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        if (data.token) {
          setAuthToken(data.token);
        }
        setIsSubmitting(false);
        const payload = selectedRole === 'BUYER' ? data.buyer : data.farmer;
        onRegisterSuccess(selectedRole, { ...payload, isNewUser: true }, true);
        return;
      }

      // If backend responded with validation/forbidden error
      if (!res.ok) {
        setIsSubmitting(false);
        setErrorMessage(data.detail || data.error || 'Failed to register account.');
        return;
      }
    } catch {
      // Network fallback for farmer accounts via Firebase
      if (selectedRole === 'FARMER') {
        const assignedId = farmerId.trim() || `FMR${Math.floor(100 + Math.random() * 900)}`;
        const fbRes = await registerWithFirebase(email.trim(), password, name.trim(), assignedId);
        setIsSubmitting(false);
        if (fbRes.success && fbRes.profile) {
          onRegisterSuccess('FARMER', {
            farmer_id: fbRes.profile.farmerId,
            farmer_name: fbRes.profile.farmerName,
            language: fbRes.profile.language,
            unit_preference: fbRes.profile.unitPreference,
            isNewUser: true,
          }, true);
          return;
        }
        setErrorMessage(fbRes.error || 'Failed to register farmer account.');
        return;
      }
      setIsSubmitting(false);
      setErrorMessage('Network connection error. Please try again.');
    }
  };

  const handleGoogleSignup = async () => {
    setIsSubmitting(true);
    setErrorMessage(null);
    const res = await loginWithGooglePopup();
    setIsSubmitting(false);

    if (res.success && res.profile) {
      onRegisterSuccess('FARMER', {
        farmer_id: res.profile.farmerId,
        farmer_name: res.profile.farmerName,
        isNewUser: true,
      }, true);
    } else if (res.error) {
      setErrorMessage(res.error);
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
            Smart Farming &amp; Produce Marketplace
          </p>
        </div>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white py-8 px-6 sm:px-10 rounded-3xl border border-slate-200/90 shadow-xl">
          <div className="mb-6 border-b border-slate-100 pb-4">
            <h2 className="text-base font-semibold text-slate-900">
              Create FarmGen Account
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 font-normal">
              Choose whether you are a farmer or a buyer to get started
            </p>

            {/* Role Selector Tabs */}
            <div className="grid grid-cols-2 gap-1.5 mt-4 p-1 rounded-full bg-slate-100 border border-slate-200/80">
              <button
                type="button"
                onClick={() => setSelectedRole('FARMER')}
                className={`py-2 px-3 rounded-full text-xs font-semibold transition cursor-pointer flex items-center justify-center gap-1.5 ${
                  selectedRole === 'FARMER'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Sprout className="w-3.5 h-3.5 shrink-0 text-emerald-600" />
                <span>Farmer</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedRole('BUYER')}
                className={`py-2 px-3 rounded-full text-xs font-semibold transition cursor-pointer flex items-center justify-center gap-1.5 ${
                  selectedRole === 'BUYER'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Building2 className="w-3.5 h-3.5 shrink-0 text-indigo-600" />
                <span>Produce Buyer</span>
              </button>
            </div>
          </div>

          {errorMessage && (
            <div
              id="register-error-alert"
              className="mb-5 p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2.5 animate-in fade-in"
            >
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{errorMessage}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="register-name"
                className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5"
              >
                {selectedRole === 'BUYER' ? 'Contact Person / Trader Name' : 'Farmer Full Name'} <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <input
                  id="register-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={selectedRole === 'BUYER' ? 'e.g. Anand Kumar' : 'e.g. Murugan K'}
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm placeholder:text-slate-400 focus:outline-hidden focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 font-medium"
                />
                <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
              </div>
            </div>

            {selectedRole === 'BUYER' ? (
              <>
                <div>
                  <label
                    htmlFor="register-company"
                    className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5"
                  >
                    Company / Trading Firm Name
                  </label>
                  <div className="relative">
                    <input
                      id="register-company"
                      type="text"
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      placeholder="e.g. Kongu Agro Exports Ltd"
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm placeholder:text-slate-400 focus:outline-hidden focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 font-medium"
                    />
                    <Building2 className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="register-phone"
                      className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5"
                    >
                      Phone Number
                    </label>
                    <div className="relative">
                      <input
                        id="register-phone"
                        type="text"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+91 94431 23456"
                        className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-xs placeholder:text-slate-400 focus:outline-hidden focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 font-medium"
                      />
                      <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-3.5" />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="register-district"
                      className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5"
                    >
                      District / Hub
                    </label>
                    <div className="relative">
                      <input
                        id="register-district"
                        type="text"
                        value={district}
                        onChange={(e) => setDistrict(e.target.value)}
                        placeholder="Karur"
                        className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-xs placeholder:text-slate-400 focus:outline-hidden focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 font-medium"
                      />
                      <MapPin className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-3.5" />
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <div>
                <label
                  htmlFor="register-farmer-id"
                  className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5"
                >
                  Preferred Farmer ID (Optional)
                </label>
                <div className="relative">
                  <input
                    id="register-farmer-id"
                    type="text"
                    value={farmerId}
                    onChange={(e) => setFarmerId(e.target.value.toUpperCase())}
                    placeholder="e.g. FARM002"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm placeholder:text-slate-400 focus:outline-hidden focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 font-mono"
                  />
                  <ShieldCheck className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                </div>
              </div>
            )}

            <div>
              <label
                htmlFor="register-email"
                className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5"
              >
                Email Address <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <input
                  id="register-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="e.g. user@farmgen.in"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm placeholder:text-slate-400 focus:outline-hidden focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 font-medium"
                />
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
              </div>
            </div>

            <div>
              <label
                htmlFor="register-password"
                className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5"
              >
                Password <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <input
                  id="register-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm placeholder:text-slate-400 focus:outline-hidden focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 font-medium"
                />
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3.5 top-3 text-slate-400 hover:text-slate-600 focus:outline-hidden cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="register-confirm-password"
                className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5"
              >
                Confirm Password <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <input
                  id="register-confirm-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm placeholder:text-slate-400 focus:outline-hidden focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 font-medium"
                />
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full flex justify-center items-center py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm transition shadow-2xs disabled:opacity-50 cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                  Creating Account...
                </>
              ) : (
                `Register as ${selectedRole === 'BUYER' ? 'Commercial Buyer' : 'Farmer'}`
              )}
            </button>
          </form>

          {selectedRole === 'FARMER' && (
            <>
              <div className="mt-6 flex items-center justify-between">
                <span className="border-b border-slate-200 w-1/5 lg:w-1/4"></span>
                <span className="text-[11px] text-slate-400 uppercase tracking-wider font-semibold">
                  Or Sign Up With
                </span>
                <span className="border-b border-slate-200 w-1/5 lg:w-1/4"></span>
              </div>

              <div className="mt-4">
                <button
                  type="button"
                  onClick={handleGoogleSignup}
                  disabled={isSubmitting}
                  className="w-full flex items-center justify-center gap-2 py-2.5 px-4 border border-slate-200 rounded-xl bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium transition shadow-2xs cursor-pointer"
                >
                  <svg className="w-4 h-4" viewBox="0 0 24 24">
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
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                    />
                  </svg>
                  <span>Google Account</span>
                </button>
              </div>
            </>
          )}

          <div className="mt-6 pt-5 border-t border-slate-100 flex items-center justify-between text-xs">
            <span className="text-slate-500">Already have an account?</span>
            <button
              onClick={onNavigateToLogin}
              className="text-emerald-700 hover:text-emerald-800 hover:underline font-semibold transition flex items-center gap-1 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Login</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
