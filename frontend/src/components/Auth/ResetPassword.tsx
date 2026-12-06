/**
 * Set a new password from the link in the reset email (/reset-password?token=...).
 */
import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Eye, EyeOff, Loader2, Lock } from 'lucide-react';
import { clearStoredSession, resetPassword, verifyResetToken } from '../../services/api';
import AuthLayout, { authButtonClass, authInputClass } from './AuthLayout';

type Stage = 'checking' | 'invalid' | 'form' | 'done';

/** 0-4: rough guide only; the server just requires 6+ characters */
function passwordStrength(password: string): number {
  if (!password) return 0;
  let score = password.length >= 6 ? 1 : 0;
  if (password.length >= 10) score++;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score++;
  if (/\d/.test(password) && /[^A-Za-z0-9]/.test(password)) score++;
  return score;
}

const STRENGTH = [
  { label: 'Too short', color: 'bg-red-500' },
  { label: 'Weak', color: 'bg-orange-500' },
  { label: 'Fair', color: 'bg-amber-500' },
  { label: 'Good', color: 'bg-emerald-500' },
  { label: 'Strong', color: 'bg-emerald-700' },
];

const ResetPassword: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  // Read the token once, then take it out of the address bar and browser history
  const [token] = useState(() => searchParams.get('token') || '');
  const [stage, setStage] = useState<Stage>('checking');
  const [maskedEmail, setMaskedEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    window.history.replaceState(null, '', '/reset-password');
    if (!token) {
      setStage('invalid');
      return;
    }
    let cancelled = false;
    verifyResetToken(token)
      .then((res) => {
        if (cancelled) return;
        if (res.valid) {
          setMaskedEmail(res.email || '');
          setStage('form');
        } else {
          setStage('invalid');
        }
      })
      .catch(() => !cancelled && setStage('invalid'));
    return () => {
      cancelled = true;
    };
  }, [token]);

  const strength = passwordStrength(password);
  const mismatch = confirm.length > 0 && confirm !== password;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 6) {
      setError('Password must be at least 6 characters long');
      return;
    }
    if (password !== confirm) {
      setError('The two passwords do not match');
      return;
    }
    setError('');
    setLoading(true);
    try {
      await resetPassword(token, password);
      // Old sessions were signed out by the reset
      clearStoredSession();
      setStage('done');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not reset the password. Please try again.';
      setError(message);
      if (/expired|invalid/i.test(message)) setStage('invalid');
    } finally {
      setLoading(false);
    }
  };

  const goToForgot = () => navigate('/login', { state: { mode: 'forgot' } });

  if (stage === 'checking') {
    return (
      <AuthLayout>
        <div className="flex items-center gap-3 text-stone-600" role="status">
          <Loader2 className="w-5 h-5 animate-spin" /> Checking your reset link…
        </div>
      </AuthLayout>
    );
  }

  if (stage === 'invalid') {
    return (
      <AuthLayout>
        <div className="text-center animate-fadeIn">
          <div className="mx-auto mb-5 w-16 h-16 rounded-full bg-amber-100 flex items-center justify-center">
            <AlertTriangle className="w-8 h-8 text-amber-600" />
          </div>
          <h1 className="font-serif text-4xl leading-tight text-emerald-950 mb-2">This link has expired</h1>
          <p className="text-stone-600">
            Reset links work once and only for 30 minutes. Please ask for a new one.
          </p>
          <p className="text-sm text-emerald-700 mt-2">यह लिंक अब मान्य नहीं है। कृपया नया लिंक मँगाएँ।</p>
          <button onClick={goToForgot} className={`${authButtonClass} mt-6`}>
            Send a new link
          </button>
          <button onClick={() => navigate('/login')} className="mt-4 text-emerald-700 hover:text-emerald-800 font-semibold">
            Back to sign in
          </button>
        </div>
      </AuthLayout>
    );
  }

  if (stage === 'done') {
    return (
      <AuthLayout>
        <div className="text-center animate-fadeIn">
          <div className="mx-auto mb-5 w-16 h-16 rounded-full bg-emerald-100 flex items-center justify-center">
            <CheckCircle2 className="w-8 h-8 text-emerald-700" />
          </div>
          <h1 className="font-serif text-4xl leading-tight text-emerald-950 mb-2">Password changed</h1>
          <p className="text-stone-600">
            Your password has been updated and you've been signed out on other devices. Sign in with your new password.
          </p>
          <p className="text-sm text-emerald-700 mt-2">पासवर्ड बदल गया है। नए पासवर्ड से साइन इन करें।</p>
          <button onClick={() => navigate('/login', { replace: true })} className={`${authButtonClass} mt-6`}>
            Sign in
          </button>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout>
      <div className="mb-6">
        <h1 className="font-serif text-4xl leading-tight text-emerald-950 mb-1">Set a new password</h1>
        <p className="text-stone-600">
          {maskedEmail ? (
            <>For <span className="font-semibold text-stone-800">{maskedEmail}</span></>
          ) : (
            'Choose a password you have not used here before.'
          )}
        </p>
        <p className="text-sm text-emerald-700 mt-1">नया पासवर्ड बनाएं</p>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl mb-4 animate-fadeIn" role="alert">
          <p className="text-sm font-medium">{error}</p>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Hidden username field helps password managers save the new password for the right account */}
        <input type="text" name="username" autoComplete="username" value={maskedEmail} readOnly hidden />

        <div>
          <label htmlFor="new-password" className="block text-sm font-semibold text-stone-700 mb-1.5">New password</label>
          <div className="relative">
            <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-stone-400" />
            <input
              id="new-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              autoFocus
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={`${authInputClass} pr-12`}
              placeholder="At least 6 characters"
              required
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-4 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
            </button>
          </div>
          {password && (
            <div className="mt-2" aria-live="polite">
              <div className="flex gap-1">
                {[1, 2, 3, 4].map((i) => (
                  <span
                    key={i}
                    className={`h-1.5 flex-1 rounded-full ${i <= strength ? STRENGTH[strength].color : 'bg-stone-200'}`}
                  />
                ))}
              </div>
              <p className="text-xs text-stone-500 mt-1">
                {STRENGTH[strength].label}
                {strength < 3 && ' — longer, with upper and lower case, a number and a symbol, is stronger'}
              </p>
            </div>
          )}
        </div>

        <div>
          <label htmlFor="confirm-password" className="block text-sm font-semibold text-stone-700 mb-1.5">Confirm new password</label>
          <div className="relative">
            <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-stone-400" />
            <input
              id="confirm-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              className={`${authInputClass} ${mismatch ? 'border-red-400 focus:ring-red-400 focus:border-red-400' : ''}`}
              placeholder="Type it again"
              required
              aria-invalid={mismatch}
            />
          </div>
          {mismatch && <p className="text-xs text-red-600 mt-1">The passwords do not match</p>}
        </div>

        <button type="submit" disabled={loading} className={authButtonClass}>
          {loading && <Loader2 className="w-5 h-5 animate-spin" />}
          {loading ? 'Saving…' : 'Save new password'}
        </button>
      </form>
    </AuthLayout>
  );
};

export default ResetPassword;
