'use client';

import { Suspense, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Loader2, KeyRound } from 'lucide-react';

function ResetForm() {
  const router = useRouter();
  const params = useSearchParams();
  const token = params.get('token') ?? '';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setDone(true);
        setTimeout(() => router.push('/admin/login'), 1200);
      } else {
        setError(data.error || 'Reset failed.');
      }
    } catch {
      setError('Network error.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="glass w-full max-w-md p-8">
      <div className="flex items-center gap-3">
        <span className="rounded-xl bg-turf-green/15 p-3">
          <KeyRound className="h-5 w-5 text-turf-bright" />
        </span>
        <h1 className="font-display text-2xl font-extrabold text-white">Set a new password</h1>
      </div>

      {done ? (
        <p className="mt-6 rounded-xl border border-turf-green/40 bg-turf-green/10 p-4 text-sm text-turf-neon">
          Password updated. Redirecting to login…
        </p>
      ) : (
        <form onSubmit={submit} className="mt-6 space-y-4">
          <div>
            <label className="label">New password</label>
            <input
              type="password"
              className="input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={8}
              required
            />
          </div>
          <div>
            <label className="label">Confirm password</label>
            <input
              type="password"
              className="input"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              minLength={8}
              required
            />
          </div>
          {!token && (
            <p className="text-xs text-amber-300">This page needs a reset token from the email link.</p>
          )}
          {error && (
            <p className="rounded-xl border border-rose-400/40 bg-rose-400/10 p-3 text-sm text-rose-300">{error}</p>
          )}
          <button type="submit" disabled={loading || !token} className="btn-primary w-full">
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
            Update password
          </button>
        </form>
      )}

      <Link href="/admin/login" className="mt-5 block text-center text-xs font-semibold text-turf-bright hover:underline">
        Back to login
      </Link>
    </div>
  );
}

export default function AdminResetPage() {
  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden px-5 py-12">
      <div className="grid-overlay absolute inset-0 opacity-50" />
      <div className="floodlight left-[-10%] bottom-[-20%] bg-turf-green/20" />
      <Suspense fallback={<div className="glass p-8 text-sm text-white/50">Loading…</div>}>
        <ResetForm />
      </Suspense>
    </main>
  );
}
