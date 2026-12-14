import React, { useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  GraduationCap,
  KeyRound,
  Loader2,
  Mail,
  ShieldAlert,
  WifiOff,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

interface AuthViewProps {
  initialMode?: 'login' | 'signup';
  onBack: () => void;
  onEnterOfflineMode?: () => void;
}

export const AuthView: React.FC<AuthViewProps> = ({
  initialMode = 'login',
  onBack,
  onEnterOfflineMode,
}) => {
  const { signInWithGoogle, signInWithEmail, signUpWithEmail, sendPasswordReset } = useAuth();
  const [mode, setMode] = useState<'login' | 'signup' | 'reset'>(initialMode);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const handleGoogle = async () => {
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      if (mode === 'login') {
        await signInWithEmail(email.trim(), password);
      } else if (mode === 'signup') {
        if (!displayName.trim()) {
          throw new Error('Please enter your full name.');
        }
        if (password.length < 6) {
          throw new Error('Password must be at least 6 characters.');
        }
        await signUpWithEmail(email.trim(), password, displayName.trim());
        setInfo('Account created! Please check your inbox to verify your email address.');
      } else {
        await sendPasswordReset(email.trim());
        setInfo('Password reset link sent to your email address.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#090711] text-[#F5F3FF] flex flex-col justify-center px-6 py-12 relative overflow-hidden">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(139,92,246,0.16),transparent_55%)] pointer-events-none" />

      <div className="max-w-md w-full mx-auto relative z-10 space-y-6">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-xs font-medium text-[#A79BBF] hover:text-[#F5F3FF] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to overview
        </button>

        <div className="rounded-2xl border border-[#2A1F42] bg-[#151020] p-8 space-y-6 violet-glow">
          <div className="space-y-2">
            <div className="w-10 h-10 rounded-xl bg-[#1D1630] border border-[#8B5CF6]/40 flex items-center justify-center text-[#C4B5FD]">
              <GraduationCap className="w-5 h-5" />
            </div>
            <h1 className="font-display text-2xl font-bold text-[#F5F3FF] pt-1">
              {mode === 'login'
                ? 'Sign in to CBSE XII Prep'
                : mode === 'signup'
                ? 'Create your student account'
                : 'Reset your password'}
            </h1>
            <p className="text-sm text-[#A79BBF]">
              {mode === 'login'
                ? 'Resume your 2026–27 board preparation, saved quizzes, and analytics.'
                : mode === 'signup'
                ? 'Configure your Class XII subjects, study plan, and practice history.'
                : 'Enter your registered email to receive a password reset link.'}
            </p>
          </div>

          {error && (
            <div className="rounded-lg border border-[#FB7185]/40 bg-[#FB7185]/10 p-3.5 text-xs text-[#FDA4AF] flex items-start gap-2.5">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-[#FB7185]" />
              <span>{error}</span>
            </div>
          )}

          {info && (
            <div className="rounded-lg border border-[#34D399]/40 bg-[#34D399]/10 p-3.5 text-xs text-[#A7F3D0] flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#34D399]" />
              <span>{info}</span>
            </div>
          )}

          {mode !== 'reset' && (
            <>
              <button
                type="button"
                onClick={handleGoogle}
                disabled={loading}
                className="w-full btn-secondary rounded-xl py-3 px-4 text-sm font-semibold flex items-center justify-center gap-2.5"
              >
                {loading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#EA4335"
                      d="M12 10.2v3.9h5.5c-.2 1.2-1.4 3.6-5.5 3.6-3.3 0-6-2.7-6-6.1s2.7-6.1 6-6.1c1.9 0 3.1.8 3.9 1.5l2.7-2.6C16.9 2.7 14.7 1.8 12 1.8 6.4 1.8 1.8 6.3 1.8 12S6.4 22.2 12 22.2c6.9 0 9.6-4.8 9.6-7.3 0-.5-.1-.9-.1-1.3H12z"
                    />
                  </svg>
                )}
                Continue with Google
              </button>

              <div className="flex items-center gap-3 text-xs text-[#7C6E99]">
                <span className="h-px flex-1 bg-[#2A1F42]" />
                <span>or use email</span>
                <span className="h-px flex-1 bg-[#2A1F42]" />
              </div>
            </>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'signup' && (
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[#C4B5FD]">Full Name</label>
                <input
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="e.g. Aarav Subramanian"
                  className="w-full input-dark rounded-xl px-3.5 py-2.5 text-sm"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#C4B5FD]">Email Address</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#7C6E99] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="student@school.edu"
                  className="w-full input-dark rounded-xl pl-10 pr-3.5 py-2.5 text-sm"
                />
              </div>
            </div>

            {mode !== 'reset' && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-medium text-[#C4B5FD]">Password</label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={() => {
                        setError(null);
                        setInfo(null);
                        setMode('reset');
                      }}
                      className="text-xs text-[#A79BBF] hover:text-[#C4B5FD]"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-[#7C6E99] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="w-full input-dark rounded-xl pl-10 pr-3.5 py-2.5 text-sm"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full btn-primary rounded-xl py-3 text-sm font-semibold flex items-center justify-center gap-2"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              {mode === 'login'
                ? 'Sign In'
                : mode === 'signup'
                ? 'Create Account'
                : 'Send Reset Link'}
            </button>
          </form>

          {onEnterOfflineMode && (
            <div className="pt-1 space-y-2">
              <button
                type="button"
                onClick={onEnterOfflineMode}
                className="w-full rounded-xl py-2.5 px-4 text-xs font-semibold border border-[#8B5CF6]/45 bg-[#1D1630] text-[#E9D5FF] hover:border-[#8B5CF6] transition-colors flex items-center justify-center gap-2"
              >
                <WifiOff className="w-3.5 h-3.5 text-[#C4B5FD]" />
                Continue in Offline Mode (All 7,108 MCQs · No Cloud Needed)
              </button>
              <p className="text-[11px] text-[#7C6E99] text-center">
                Fail-safe local mode — every non-AI quiz &amp; study tool works immediately; reloading starts fresh.
              </p>
            </div>
          )}

          <div className="pt-2 border-t border-[#2A1F42]/80 text-center text-xs text-[#A79BBF]">
            {mode === 'login' ? (
              <>
                New to the platform?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setInfo(null);
                    setMode('signup');
                  }}
                  className="text-[#C4B5FD] font-semibold hover:text-[#F5F3FF]"
                >
                  Create an account
                </button>
              </>
            ) : (
              <>
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setInfo(null);
                    setMode('login');
                  }}
                  className="text-[#C4B5FD] font-semibold hover:text-[#F5F3FF]"
                >
                  Sign in instead
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
