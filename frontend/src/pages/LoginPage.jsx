import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { Mail, Lock, Eye, EyeOff, User as UserIcon, Shield, ArrowRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { resolveApiBaseUrl } from '../components/api.js';

const DEMO_ACCOUNTS = [
  { role: 'ADMIN', email: 'admin@agentops.io', label: 'Admin' },
  { role: 'MANAGER', email: 'manager@agentops.io', label: 'Manager' },
  { role: 'DIRECTOR', email: 'director@agentops.io', label: 'Director' },
  { role: 'VIEWER', email: 'viewer@agentops.io', label: 'Viewer' },
];

export function LoginPage() {
  const [mode, setMode] = useState('login');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(() => Boolean(localStorage.getItem('agentops_remember_email')));
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const { login, register: registerUser } = useAuth();
  const navigate = useNavigate();

  const savedEmail = localStorage.getItem('agentops_remember_email') || '';

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm({
    defaultValues: {
      email: savedEmail,
      password: '',
      name: '',
    },
  });

  useEffect(() => {
    if (!rememberMe) {
      localStorage.removeItem('agentops_remember_email');
    }
  }, [rememberMe]);

  const onSubmit = async (values) => {
    setError('');
    setSubmitting(true);
    try {
      if (rememberMe && values.email) {
        localStorage.setItem('agentops_remember_email', values.email);
      } else {
        localStorage.removeItem('agentops_remember_email');
      }

      if (mode === 'login') {
        await login(values.email, values.password);
      } else {
        await registerUser({ name: values.name, email: values.email, password: values.password });
      }
      navigate('/dashboard');
    } catch (err) {
      if (!err.response) {
        const target = resolveApiBaseUrl();
        const isHosted = typeof window !== 'undefined' && !/localhost|127\.0\.0\.1|^(10\.|192\.168\.|172\.)/.test(window.location.hostname);
        setError(
          isHosted && /localhost|127\.0\.0\.1/.test(target)
            ? `This Vercel site does not have VITE_API_URL set yet (it is trying to reach ${target}). Deploy your backend and set VITE_API_URL in Vercel.`
            : `Cannot reach AgentOps backend at ${target}. Ensure the backend is running on port 5050.`
        );
      } else {
        setError(
          err.response?.data?.details?.[0]?.message ||
            err.response?.data?.error ||
            `Authentication failed (HTTP ${err.response.status})`
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  const quickFill = (email) => {
    setMode('login');
    setError('');
    setValue('email', email);
    setValue('password', 'Password123!');
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-[#eaecf0] flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-md bg-white rounded-3xl border border-slate-200/80 shadow-[0_10px_35px_rgba(15,23,42,0.06)] p-6 sm:p-8">
        <div className="text-center mb-6">
          <div className="text-2xl font-extrabold tracking-tight text-slate-900">
            Agent<span className="text-[#1d75b8]">Ops</span>
          </div>
          <h1 className="text-xl font-bold text-slate-900 mt-3">
            {mode === 'login' ? 'Sign in to your account' : 'Create a new account'}
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            {mode === 'login'
              ? 'Access your role-based enterprise automation workspace'
              : 'Register a Viewer account to monitor AgentOps operations'}
          </p>
        </div>

        {/* Sign In / Register Switch */}
        <div className="flex rounded-lg bg-slate-100 p-1 mb-5">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError('');
            }}
            className={`flex-1 py-1.5 text-sm font-medium rounded-md transition-colors ${
              mode === 'login' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError('');
            }}
            className={`flex-1 py-1.5 text-sm font-medium rounded-md transition-colors ${
              mode === 'register' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Register
          </button>
        </div>

        {error && (
          <div className="mb-4 px-3 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          {mode === 'register' && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
              <div className="relative">
                <UserIcon className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  {...register('name', { required: mode === 'register' ? 'Full name is required' : false })}
                  placeholder="Alex Rivera"
                  className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1d75b8]/30 focus:border-[#1d75b8]"
                />
              </div>
              {errors.name && <p className="text-xs text-rose-600 mt-1">{errors.name.message}</p>}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Email Address</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="email"
                placeholder="you@company.com"
                {...register('email', { required: 'Email address is required' })}
                className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1d75b8]/30 focus:border-[#1d75b8]"
              />
            </div>
            {errors.email && <p className="text-xs text-rose-600 mt-1">{errors.email.message}</p>}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Password</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type={showPassword ? 'text' : 'password'}
                placeholder="Enter your password"
                {...register('password', {
                  required: 'Password is required',
                  minLength: { value: 6, message: 'Minimum 6 characters' },
                })}
                className="w-full pl-9 pr-10 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1d75b8]/30 focus:border-[#1d75b8]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {errors.password && <p className="text-xs text-rose-600 mt-1">{errors.password.message}</p>}
          </div>

          {mode === 'login' && (
            <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="rounded border-slate-300 text-[#1d75b8]"
              />
              <span>Remember me</span>
            </label>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 rounded-lg bg-[#1d75b8] hover:bg-[#165e96] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
          >
            <span>{submitting ? 'Authenticating...' : mode === 'login' ? 'Sign In' : 'Create Account'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        {/* Quick-Fill Demo Roles */}
        <div className="mt-6 pt-5 border-t border-slate-200">
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 mb-2.5">
            <Shield className="w-3.5 h-3.5" />
            <span>Demo Role Accounts (Password: Password123!)</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {DEMO_ACCOUNTS.map((acc) => (
              <button
                key={acc.role}
                type="button"
                onClick={() => quickFill(acc.email)}
                className="px-3 py-2 text-xs bg-slate-50 hover:bg-sky-50 border border-slate-200 hover:border-[#1d75b8]/40 rounded-lg text-left transition-colors"
              >
                <div className="font-semibold text-[#1d75b8]">{acc.label}</div>
                <div className="text-[11px] text-slate-500 truncate">{acc.email}</div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
