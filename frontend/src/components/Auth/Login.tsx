import React, { useEffect, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { ArrowLeft, Mail, Lock, User, Eye, EyeOff, Loader2, CheckCircle, MailCheck } from 'lucide-react';
import { signup, login, requestPasswordReset } from '../../services/api';
import AuthLayout, { authButtonClass, authInputClass } from './AuthLayout';

type Mode = 'login' | 'signup' | 'forgot';

const RESEND_SECONDS = 60;

const HEADINGS: Record<Mode, { title: string; subtitle: string; hindi: string }> = {
  login: {
    title: 'Welcome back',
    subtitle: 'Continue your Uttarakhand journey',
    hindi: 'स्वागत है · अपनी यात्रा जारी रखें',
  },
  signup: {
    title: 'Create your account',
    subtitle: 'Start exploring the Land of Gods',
    hindi: 'खाता बनाएं · देवभूमि की खोज शुरू करें',
  },
  forgot: {
    title: 'Forgot your password?',
    subtitle: "Enter your account's email and we'll send you a link to set a new one.",
    hindi: 'पासवर्ड भूल गए? अपना ईमेल डालें, हम नया पासवर्ड बनाने का लिंक भेजेंगे।',
  },
};

const Login: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [mode, setMode] = useState<Mode>(() => {
    const requested = (location.state as { mode?: Mode } | null)?.mode;
    return requested === 'forgot' || requested === 'signup' ? requested : 'login';
  });
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [formData, setFormData] = useState({ email: '', password: '', name: '' });
  const [resetSentTo, setResetSentTo] = useState('');
  const [resendIn, setResendIn] = useState(0);

  // Get the page user was trying to access
  const from = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname || '/';
  const heading = HEADINGS[mode];

  useEffect(() => {
    if (resendIn <= 0) return;
    const id = window.setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => window.clearTimeout(id);
  }, [resendIn]);

  const switchMode = (next: Mode) => {
    setMode(next);
    setError('');
    setSuccessMessage('');
    setResetSentTo('');
  };

  const sendResetLink = async () => {
    setError('');
    setLoading(true);
    try {
      await requestPasswordReset(formData.email.trim());
      setResetSentTo(formData.email.trim());
      setResendIn(RESEND_SECONDS);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'forgot') {
      await sendResetLink();
      return;
    }
    setError('');
    setSuccessMessage('');
    setLoading(true);

    try {
      const response =
        mode === 'login'
          ? await login({ email: formData.email, password: formData.password })
          : await signup({ email: formData.email, password: formData.password, name: formData.name, language: 'english' });

      if (response.success && response.data) {
        localStorage.setItem('user', JSON.stringify(response.data.user));
        localStorage.setItem('authToken', response.data.token);
        localStorage.setItem('tokenTimestamp', Date.now().toString());
        setSuccessMessage(response.message || (mode === 'login' ? 'Login successful!' : 'Account created successfully!'));
        // Navigate after a short delay so the welcome message is seen
        setTimeout(() => navigate(from, { replace: true }), 1200);
      } else {
        setError(response.error || (mode === 'login' ? 'Login failed' : 'Signup failed'));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  // ---------------------------------------------------------------- "check your email"
  if (mode === 'forgot' && resetSentTo) {
    return (
      <AuthLayout>
        <div className="text-center animate-fadeIn">
          <div className="mx-auto mb-5 w-16 h-16 rounded-full bg-emerald-100 flex items-center justify-center">
            <MailCheck className="w-8 h-8 text-emerald-700" />
          </div>
          <h1 className="font-serif text-4xl leading-tight text-emerald-950 mb-2">Check your email</h1>
          <p className="text-stone-600">
            If an account exists for <span className="font-semibold text-stone-800">{resetSentTo}</span>, we've sent a
            link to reset the password. The link works for 30 minutes.
          </p>
          <p className="text-sm text-emerald-700 mt-2">
            ईमेल देखें — पासवर्ड बदलने का लिंक भेजा गया है। स्पैम फ़ोल्डर भी जाँच लें।
          </p>
          <p className="text-sm text-stone-500 mt-4">Can't find it? Look in your spam or promotions folder.</p>

          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl mt-4 text-sm" role="alert">
              {error}
            </div>
          )}

          <button
            onClick={sendResetLink}
            disabled={loading || resendIn > 0}
            className="mt-6 w-full py-3 rounded-xl border border-stone-300 bg-white text-stone-700 font-semibold hover:bg-stone-100 disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            {resendIn > 0 ? `Resend link in ${resendIn}s` : 'Resend link'}
          </button>
          <button
            onClick={() => switchMode('login')}
            className="mt-4 inline-flex items-center gap-2 text-emerald-700 hover:text-emerald-800 font-semibold"
          >
            <ArrowLeft className="w-4 h-4" /> Back to sign in
          </button>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout>
      {/* Sign in / Sign up switch */}
      {mode !== 'forgot' && (
        <div className="grid grid-cols-2 p-1 bg-stone-200/70 rounded-xl mb-6" role="tablist">
          {(['login', 'signup'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={mode === tab}
              onClick={() => switchMode(tab)}
              className={`py-2.5 rounded-lg text-sm font-semibold transition-all ${
                mode === tab ? 'bg-white text-emerald-800 shadow' : 'text-stone-600 hover:text-stone-800'
              }`}
            >
              {tab === 'login' ? 'Sign In' : 'Sign Up'}
            </button>
          ))}
        </div>
      )}

      <div className="mb-6">
        <h1 className="font-serif text-4xl leading-tight text-emerald-950 mb-1">{heading.title}</h1>
        <p className="text-stone-600">{heading.subtitle}</p>
        <p className="text-sm text-emerald-700 mt-1">{heading.hindi}</p>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl mb-4 animate-fadeIn" role="alert">
          <p className="text-sm font-medium">{error}</p>
        </div>
      )}
      {successMessage && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-700 px-4 py-3 rounded-xl mb-4 animate-fadeIn flex items-center gap-2" role="status">
          <CheckCircle className="w-5 h-5" />
          <p className="text-sm font-medium">{successMessage}</p>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        {mode === 'signup' && (
          <div className="animate-fadeIn">
            <label htmlFor="name" className="block text-sm font-semibold text-stone-700 mb-1.5">Full name</label>
            <div className="relative">
              <User className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-stone-400" />
              <input
                id="name"
                type="text"
                autoComplete="name"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className={authInputClass}
                placeholder="Your full name"
                required
              />
            </div>
          </div>
        )}

        <div>
          <label htmlFor="email" className="block text-sm font-semibold text-stone-700 mb-1.5">Email address</label>
          <div className="relative">
            <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-stone-400" />
            <input
              id="email"
              type="email"
              autoComplete="email"
              autoFocus={mode === 'forgot'}
              value={formData.email}
              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              className={authInputClass}
              placeholder="you@example.com"
              required
            />
          </div>
        </div>

        {mode !== 'forgot' && (
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="password" className="block text-sm font-semibold text-stone-700">Password</label>
              {mode === 'login' && (
                <button
                  type="button"
                  onClick={() => switchMode('forgot')}
                  className="text-sm font-medium text-emerald-700 hover:text-emerald-800 hover:underline"
                >
                  Forgot password?
                </button>
              )}
            </div>
            <div className="relative">
              <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-stone-400" />
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                minLength={mode === 'signup' ? 6 : undefined}
                value={formData.password}
                onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                className={`${authInputClass} pr-12`}
                placeholder={mode === 'login' ? 'Your password' : 'At least 6 characters'}
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-4 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600 transition-colors"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
              </button>
            </div>
          </div>
        )}

        <button type="submit" disabled={loading || !!successMessage} className={authButtonClass}>
          {loading && <Loader2 className="w-5 h-5 animate-spin" />}
          {loading
            ? 'Please wait…'
            : mode === 'login'
              ? 'Sign In'
              : mode === 'signup'
                ? 'Create Account'
                : 'Send reset link'}
        </button>
      </form>

      {mode === 'forgot' ? (
        <p className="mt-6 text-center">
          <button
            onClick={() => switchMode('login')}
            className="inline-flex items-center gap-2 text-emerald-700 hover:text-emerald-800 font-semibold"
          >
            <ArrowLeft className="w-4 h-4" /> Back to sign in
          </button>
        </p>
      ) : (
        <p className="mt-6 text-center text-stone-600">
          {mode === 'login' ? "Don't have an account? " : 'Already have an account? '}
          <button
            onClick={() => switchMode(mode === 'login' ? 'signup' : 'login')}
            className="text-emerald-700 hover:text-emerald-800 font-semibold hover:underline"
          >
            {mode === 'login' ? 'Sign up' : 'Sign in'}
          </button>
        </p>
      )}
    </AuthLayout>
  );
};

export default Login;
