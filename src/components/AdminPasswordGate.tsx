import React, { useState } from 'react';
import { Eye, EyeOff, KeyRound, Loader2, Lock, ShieldAlert, ShieldCheck } from 'lucide-react';
import { apiRequest } from '../lib/apiClient';

interface AdminPasswordGateProps {
  adminEmail: string;
  onUnlocked: (sessionToken: string, expiresAtMs: number) => void;
  onBackDashboard: () => void;
}

export const AdminPasswordGate: React.FC<AdminPasswordGateProps> = ({
  adminEmail,
  onUnlocked,
  onBackDashboard,
}) => {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password.trim()) return;
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<{
        unlocked: boolean;
        adminSessionToken: string;
        expiresAtMs: number;
      }>('/api/admin/unlock', {
        method: 'POST',
        body: { password },
      });
      setPassword('');
      onUnlocked(res.adminSessionToken, res.expiresAtMs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to unlock Admin Console.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-md mx-auto py-12">
      <div className="rounded-2xl border border-[#2A1F42] bg-[#151020] p-8 space-y-6 violet-glow">
        <div className="space-y-2.5 text-center">
          <div className="w-12 h-12 rounded-2xl bg-[#1D1630] border border-[#8B5CF6]/45 flex items-center justify-center text-[#C4B5FD] mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <div className="text-[11px] uppercase tracking-widest text-[#C4B5FD] font-semibold">
            Two-Layer Administrator Protection
          </div>
          <h1 className="font-display text-2xl font-bold text-[#F5F3FF]">
            Unlock Admin Console
          </h1>
          <p className="text-xs text-[#A79BBF] leading-relaxed">
            Signed in as <span className="text-[#F5F3FF] font-medium">{adminEmail}</span>. Enter
            the Admin Panel password to open curriculum management, question banks, and user role
            controls.
          </p>
        </div>

        {error && (
          <div className="rounded-xl border border-[#FB7185]/40 bg-[#FB7185]/10 p-3.5 text-xs text-[#FDA4AF] flex items-start gap-2.5">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-[#FB7185]" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleUnlock} className="space-y-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#C4B5FD]">
              Admin Panel Password
            </label>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-[#7C6E99] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                autoFocus
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter admin panel password"
                className="w-full input-dark rounded-xl pl-10 pr-10 py-2.5 text-sm"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#7C6E99] hover:text-[#C4B5FD]"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || !password.trim()}
            className="w-full btn-primary rounded-xl py-2.5 text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {submitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <ShieldCheck className="w-4 h-4" />
            )}
            {submitting ? 'Verifying...' : 'Unlock Admin Panel'}
          </button>
        </form>

        <div className="pt-2 border-t border-[#2A1F42]/80 flex items-center justify-between text-[11px] text-[#7C6E99]">
          <span>Server-verified salted hash · 30-min session</span>
          <button
            type="button"
            onClick={onBackDashboard}
            className="text-[#C4B5FD] hover:text-[#F5F3FF] font-medium"
          >
            Back to Dashboard
          </button>
        </div>
      </div>
    </div>
  );
};
