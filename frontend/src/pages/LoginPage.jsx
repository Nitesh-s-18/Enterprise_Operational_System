import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  Sparkles,
  ShoppingCart,
  Clock,
  Truck,
  Package,
  DollarSign,
  User as UserIcon,
  Check,
  X,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

const DEMO_ACCOUNTS = [
  { role: 'ADMIN', email: 'admin@agentops.io', label: 'Admin', desc: 'Full system, users & settings' },
  { role: 'MANAGER', email: 'manager@agentops.io', label: 'Manager', desc: 'Orders, inventory & ₹20k–₹60k approvals' },
  { role: 'DIRECTOR', email: 'director@agentops.io', label: 'Director', desc: '≥ ₹60k & flagged anomaly approvals' },
  { role: 'VIEWER', email: 'viewer@agentops.io', label: 'Viewer', desc: 'Read-only monitoring & reports' },
];

function AgentOpsLogo() {
  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <svg width="36" height="36" viewBox="0 0 40 40" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id="ag-grad-1" x1="4" y1="6" x2="36" y2="34" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#A855F7" />
            <stop offset="55%" stopColor="#6366F1" />
            <stop offset="100%" stopColor="#38BDF8" />
          </linearGradient>
          <linearGradient id="ag-grad-2" x1="20" y1="4" x2="34" y2="34" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#C084FC" />
            <stop offset="100%" stopColor="#4F46E5" />
          </linearGradient>
        </defs>
        <path
          d="M20 4L35 31.5C35.8 33 34.7 34.8 33 34.8H23.2L17.6 24.8L22.5 16L14.3 30.8L11.8 34.8H7C5.3 34.8 4.2 33 5 31.5L20 4Z"
          fill="url(#ag-grad-1)"
        />
        <path
          d="M20 12.5L28.5 28H21.2L17.2 20.8L20 12.5Z"
          fill="url(#ag-grad-2)"
          opacity="0.9"
        />
      </svg>
      <span className="text-[26px] font-bold tracking-tight leading-none">
        <span className="text-white">Agent</span>
        <span className="bg-gradient-to-r from-[#818cf8] to-[#6366f1] bg-clip-text text-transparent">Ops</span>
      </span>
    </div>
  );
}

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M12 5c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 1.09 14.97 0 12 0 7.31 0 3.26 2.69 1.27 6.61l3.68 2.85C5.83 6.89 8.67 5 12 5z"
      />
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.52-1.14 2.8-2.4 3.66l3.73 2.9c2.18-2.01 3.69-4.97 3.69-8.8z"
      />
      <path
        fill="#FBBC05"
        d="M4.95 14.54A7.19 7.19 0 0 1 4.58 12c0-.88.15-1.74.37-2.54L1.27 6.61A11.98 11.98 0 0 0 0 12c0 1.94.46 3.77 1.27 5.39l3.68-2.85z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.94-2.93l-3.73-2.9c-1.07.72-2.44 1.15-4.21 1.15-3.33 0-6.17-1.89-7.05-4.78L1.27 17.39C3.26 21.31 7.31 24 12 24z"
      />
    </svg>
  );
}

function GlobeHeroBackdrop() {
  return (
    <div className="relative w-full max-w-[460px] h-[195px] mx-auto -mb-14 pointer-events-none select-none flex items-center justify-center">
      {/* Ambient purple glow */}
      <div
        className="absolute w-72 h-72 rounded-full blur-3xl opacity-55"
        style={{
          background:
            'radial-gradient(circle, rgba(139,92,246,0.55) 0%, rgba(79,70,229,0.28) 45%, rgba(11,10,26,0) 75%)',
        }}
      />

      {/* Enterprise skyline silhouettes */}
      <svg
        viewBox="0 0 460 190"
        className="absolute inset-0 w-full h-full opacity-55"
        fill="none"
        aria-hidden="true"
      >
        {/* Left & right dark city towers */}
        <g fill="#120f29" stroke="#31285c" strokeWidth="0.6">
          <rect x="12" y="96" width="22" height="94" rx="1" />
          <rect x="40" y="78" width="26" height="112" rx="1" />
          <rect x="72" y="108" width="20" height="82" rx="1" />
          <rect x="102" y="120" width="18" height="70" rx="1" />
          <rect x="340" y="118" width="18" height="72" rx="1" />
          <rect x="364" y="100" width="22" height="90" rx="1" />
          <rect x="394" y="64" width="28" height="126" rx="1" />
          <rect x="428" y="88" width="20" height="102" rx="1" />
        </g>

        {/* Constellation arcs connecting globe & module icons */}
        <path
          d="M52 72 Q135 28 230 94"
          stroke="url(#arc-line)"
          strokeWidth="1"
          strokeDasharray="3 3"
          opacity="0.7"
        />
        <path
          d="M118 28 Q180 42 230 94"
          stroke="url(#arc-line)"
          strokeWidth="1"
          strokeDasharray="3 3"
          opacity="0.7"
        />
        <path
          d="M366 42 Q300 48 230 94"
          stroke="url(#arc-line)"
          strokeWidth="1"
          strokeDasharray="3 3"
          opacity="0.7"
        />
        <path
          d="M412 108 Q325 78 230 94"
          stroke="url(#arc-line)"
          strokeWidth="1"
          strokeDasharray="3 3"
          opacity="0.7"
        />
        <defs>
          <linearGradient id="arc-line" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#818cf8" stopOpacity="0.2" />
            <stop offset="50%" stopColor="#c084fc" stopOpacity="0.9" />
            <stop offset="100%" stopColor="#818cf8" stopOpacity="0.2" />
          </linearGradient>
        </defs>
      </svg>

      {/* Glowing wireframe globe */}
      <svg
        viewBox="0 0 200 200"
        className="w-[178px] h-[178px] relative z-10 drop-shadow-[0_0_24px_rgba(139,92,246,0.6)]"
        fill="none"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id="globe-fill" cx="50%" cy="35%" r="60%">
            <stop offset="0%" stopColor="#a855f7" stopOpacity="0.42" />
            <stop offset="60%" stopColor="#4f46e5" stopOpacity="0.24" />
            <stop offset="100%" stopColor="#1e1b4b" stopOpacity="0.08" />
          </radialGradient>
        </defs>
        <circle cx="100" cy="100" r="76" fill="url(#globe-fill)" stroke="#8b5cf6" strokeOpacity="0.6" strokeWidth="1.2" />
        {/* Latitude & longitude ellipses */}
        <ellipse cx="100" cy="100" rx="76" ry="26" stroke="#a78bfa" strokeOpacity="0.32" strokeWidth="0.9" />
        <ellipse cx="100" cy="100" rx="76" ry="52" stroke="#a78bfa" strokeOpacity="0.24" strokeWidth="0.9" />
        <ellipse cx="100" cy="100" rx="46" ry="76" stroke="#a78bfa" strokeOpacity="0.3" strokeWidth="0.9" />
        <ellipse cx="100" cy="100" rx="22" ry="76" stroke="#a78bfa" strokeOpacity="0.25" strokeWidth="0.9" />
        <line x1="24" y1="100" x2="176" y2="100" stroke="#c4b5fd" strokeOpacity="0.3" strokeWidth="0.9" />
        <line x1="100" y1="24" x2="100" y2="176" stroke="#c4b5fd" strokeOpacity="0.3" strokeWidth="0.9" />
        {/* Glowing network nodes */}
        {[
          [68, 66],
          [116, 52],
          [140, 88],
          [92, 98],
          [60, 118],
          [124, 126],
          [100, 144],
        ].map(([cx, cy], idx) => (
          <circle key={idx} cx={cx} cy={cy} r="2.2" fill="#e9d5ff" opacity="0.85" />
        ))}
      </svg>

      {/* Floating glass enterprise module icon badges */}
      <div className="absolute left-4 sm:left-6 top-14 z-20 w-10 h-10 rounded-xl bg-[#1d1740]/85 border border-purple-400/30 backdrop-blur-md flex items-center justify-center shadow-[0_0_18px_rgba(139,92,246,0.35)]">
        <ShoppingCart className="w-4 h-4 text-purple-200" />
      </div>
      <div className="absolute left-20 sm:left-24 top-2 z-20 w-9 h-9 rounded-xl bg-[#1d1740]/85 border border-purple-400/30 backdrop-blur-md flex items-center justify-center shadow-[0_0_16px_rgba(139,92,246,0.3)]">
        <Clock className="w-4 h-4 text-indigo-200" />
      </div>
      <div className="absolute left-14 sm:left-16 bottom-6 z-20 w-9 h-9 rounded-xl bg-[#1d1740]/85 border border-purple-400/30 backdrop-blur-md flex items-center justify-center shadow-[0_0_16px_rgba(139,92,246,0.3)]">
        <Package className="w-4 h-4 text-purple-200" />
      </div>
      <div className="absolute right-16 sm:right-20 top-4 z-20 w-10 h-10 rounded-xl bg-[#1d1740]/85 border border-purple-400/30 backdrop-blur-md flex items-center justify-center shadow-[0_0_18px_rgba(139,92,246,0.35)]">
        <Truck className="w-4 h-4 text-indigo-200" />
      </div>
      <div className="absolute right-4 sm:right-6 bottom-8 z-20 w-10 h-10 rounded-xl bg-[#1d1740]/85 border border-purple-400/30 backdrop-blur-md flex items-center justify-center shadow-[0_0_18px_rgba(139,92,246,0.35)]">
        <DollarSign className="w-4 h-4 text-purple-200" />
      </div>
    </div>
  );
}

export function LoginPage() {
  const [mode, setMode] = useState('login');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(() => Boolean(localStorage.getItem('agentops_remember_email')));
  const [error, setError] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [ssoModalOpen, setSsoModalOpen] = useState(false);
  const [forgotModalOpen, setForgotModalOpen] = useState(false);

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
    setInfoMsg('');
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
      navigate('/');
    } catch (err) {
      setError(err.response?.data?.error || 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  };

  const quickLoginDemo = async (email) => {
    setError('');
    setSsoModalOpen(false);
    setMode('login');
    setValue('email', email);
    setValue('password', 'Password123!');
    setSubmitting(true);
    try {
      await login(email, 'Password123!');
      navigate('/');
    } catch (err) {
      setError(err.response?.data?.error || 'Demo sign-in failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="min-h-screen w-full relative overflow-hidden flex flex-col items-center justify-center px-4 py-8 text-white"
      style={{
        background:
          'radial-gradient(ellipse 80% 55% at 50% 25%, #1c133b 0%, #0d0a1f 55%, #070612 100%)',
      }}
    >
      {/* Subtle top-left & bottom-right atmospheric glow */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-32 left-1/2 -translate-x-1/2 w-[640px] h-[340px] rounded-full bg-purple-700/15 blur-[110px]" />
        <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-[520px] h-[220px] rounded-full bg-indigo-700/10 blur-[100px]" />
      </div>

      <div className="relative z-10 w-full max-w-[440px] flex flex-col items-center">
        {/* Brand Header */}
        <div className="mb-4">
          <AgentOpsLogo />
        </div>

        {/* AI-Powered Enterprise Automation Badge */}
        <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#1a1438]/90 border border-purple-400/25 text-xs font-medium text-purple-200 mb-5 shadow-sm">
          <Sparkles className="w-3.5 h-3.5 text-purple-300" />
          <span>AI-Powered Enterprise Automation</span>
        </div>

        {/* Heading & Subtitle */}
        <h1 className="text-[32px] sm:text-[36px] font-bold tracking-tight text-white text-center leading-tight">
          {mode === 'login' ? 'Welcome Back' : 'Create Account'}
        </h1>
        <p className="text-[14px] text-slate-300/80 text-center mt-2 max-w-[330px] leading-relaxed">
          {mode === 'login'
            ? 'Sign in to your AgentOps workspace and manage your enterprise operations.'
            : 'Create your AgentOps workspace account to access enterprise telemetry.'}
        </p>

        {/* Globe & Network Hero Illustration */}
        <GlobeHeroBackdrop />

        {/* Glassmorphic Login Card */}
        <div className="relative z-20 w-full rounded-[24px] bg-[#141129]/80 backdrop-blur-xl border border-white/12 shadow-[0_24px_60px_rgba(0,0,0,0.65)] p-6 sm:p-7">
          {error && (
            <div className="mb-4 px-3.5 py-2.5 rounded-xl bg-rose-500/15 border border-rose-400/30 text-xs text-rose-200">
              {error}
            </div>
          )}
          {infoMsg && (
            <div className="mb-4 px-3.5 py-2.5 rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-xs text-emerald-200">
              {infoMsg}
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            {mode === 'register' && (
              <div>
                <label className="block text-xs font-medium text-slate-200 mb-1.5">Full Name</label>
                <div className="relative">
                  <UserIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    {...register('name', { required: mode === 'register' ? 'Full name is required' : false })}
                    placeholder="Alex Rivera"
                    className="w-full pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-slate-400/75 bg-[#1b1736]/90 border border-white/10 rounded-xl focus:outline-none focus:border-purple-400/60 focus:ring-2 focus:ring-purple-500/25 transition-all"
                  />
                </div>
                {errors.name && <p className="text-xs text-rose-300 mt-1">{errors.name.message}</p>}
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-200 mb-1.5">Email Address</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  placeholder="you@company.com"
                  {...register('email', { required: 'Email address is required' })}
                  className="w-full pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-slate-400/75 bg-[#1b1736]/90 border border-white/10 rounded-xl focus:outline-none focus:border-purple-400/60 focus:ring-2 focus:ring-purple-500/25 transition-all"
                />
              </div>
              {errors.email && <p className="text-xs text-rose-300 mt-1">{errors.email.message}</p>}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-200 mb-1.5">Password</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Enter your password"
                  {...register('password', {
                    required: 'Password is required',
                    minLength: { value: 6, message: 'Minimum 6 characters' },
                  })}
                  className="w-full pl-10 pr-10 py-2.5 text-sm text-white placeholder:text-slate-400/75 bg-[#1b1736]/90 border border-white/10 rounded-xl focus:outline-none focus:border-purple-400/60 focus:ring-2 focus:ring-purple-500/25 transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 transition-colors"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {errors.password && <p className="text-xs text-rose-300 mt-1">{errors.password.message}</p>}
            </div>

            {mode === 'login' && (
              <div className="flex items-center justify-between pt-0.5">
                <button
                  type="button"
                  onClick={() => setRememberMe((v) => !v)}
                  className="inline-flex items-center gap-2 text-xs text-slate-300 hover:text-white"
                >
                  <span
                    className={`w-4 h-4 rounded flex items-center justify-center border transition-colors ${
                      rememberMe
                        ? 'bg-indigo-500 border-indigo-400 text-white'
                        : 'bg-[#1b1736] border-white/20 text-transparent'
                    }`}
                  >
                    <Check className="w-3 h-3 stroke-[3]" />
                  </span>
                  <span>Remember me</span>
                </button>
                <button
                  type="button"
                  onClick={() => setForgotModalOpen(true)}
                  className="text-xs font-medium text-purple-300 hover:text-purple-200 transition-colors"
                >
                  Forgot password?
                </button>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-xl font-semibold text-sm text-white flex items-center justify-center gap-2 transition-all disabled:opacity-60 shadow-[0_6px_24px_rgba(124,58,237,0.45)] hover:shadow-[0_8px_28px_rgba(139,92,246,0.65)] active:scale-[0.99]"
              style={{
                background: 'linear-gradient(90deg, #4f46e5 0%, #7c3aed 55%, #a855f7 100%)',
              }}
            >
              <span>
                {submitting
                  ? 'Authenticating...'
                  : mode === 'login'
                    ? 'Sign In'
                    : 'Create Account'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          {/* Divider */}
          <div className="flex items-center gap-3 my-4">
            <div className="flex-1 h-px bg-white/10" />
            <span className="text-xs text-slate-400">or</span>
            <div className="flex-1 h-px bg-white/10" />
          </div>

          {/* Continue with Google / Workspace SSO */}
          <button
            type="button"
            onClick={() => setSsoModalOpen(true)}
            className="w-full py-2.5 px-4 rounded-xl bg-[#181430]/90 hover:bg-[#221d42] border border-white/12 text-sm font-medium text-white flex items-center justify-center gap-2.5 transition-colors"
          >
            <GoogleIcon />
            <span>Continue with Google</span>
          </button>
        </div>

        {/* Footer Toggle */}
        <p className="mt-6 text-xs text-slate-400 text-center">
          {mode === 'login' ? (
            <>
              Don&apos;t have an account?{' '}
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError('');
                  setInfoMsg('');
                }}
                className="font-medium text-purple-400 hover:text-purple-300 transition-colors"
              >
                Create account
              </button>
            </>
          ) : (
            <>
              Already have an account?{' '}
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError('');
                  setInfoMsg('');
                }}
                className="font-medium text-purple-400 hover:text-purple-300 transition-colors"
              >
                Sign in
              </button>
            </>
          )}
        </p>
      </div>

      {/* Workspace SSO / Demo Role Quick Sign-In Modal */}
      {ssoModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#16122e] border border-white/15 p-5 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <div className="flex items-center gap-2">
                <GoogleIcon />
                <h2 className="text-sm font-semibold text-white">Enterprise SSO &amp; Demo Workspaces</h2>
              </div>
              <button
                type="button"
                onClick={() => setSsoModalOpen(false)}
                className="p-1 text-slate-400 hover:text-white rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-300 mt-3 mb-3">
              Select a pre-provisioned AgentOps workspace role to sign in immediately, or use standard email/password credentials.
            </p>
            <div className="space-y-2">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.role}
                  type="button"
                  onClick={() => quickLoginDemo(acc.email)}
                  className="w-full flex items-center justify-between p-3 rounded-xl bg-[#1f1a40] hover:bg-[#2a2356] border border-white/10 text-left transition-colors"
                >
                  <div>
                    <div className="text-xs font-semibold text-purple-300">{acc.label} · {acc.email}</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">{acc.desc}</div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-purple-300 shrink-0" />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Forgot Password Modal */}
      {forgotModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl bg-[#16122e] border border-white/15 p-5 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-purple-300" />
                <h2 className="text-sm font-semibold text-white">Workspace Password Help</h2>
              </div>
              <button
                type="button"
                onClick={() => setForgotModalOpen(false)}
                className="p-1 text-slate-400 hover:text-white rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-300 mt-3 leading-relaxed">
              Contact your <span className="text-purple-300 font-medium">ADMIN</span> to reset a custom account password, or sign in using any seeded demo role with password{' '}
              <code className="px-1.5 py-0.5 rounded bg-white/10 text-purple-200 font-mono">Password123!</code>.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setValue('email', 'manager@agentops.io');
                  setValue('password', 'Password123!');
                  setForgotModalOpen(false);
                  setInfoMsg('Filled Manager demo credentials (manager@agentops.io).');
                }}
                className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white"
              >
                Fill Manager Credentials
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
