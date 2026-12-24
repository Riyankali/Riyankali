'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ArrowLeft, Loader2, MailCheck } from 'lucide-react';
import { LogoMark } from '@/components/site/Logo';

export default function AdminForgotPage() {
  const [identifier, setIdentifier] = useState('');
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [devLink, setDevLink] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/forgot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier }),
      });
      const data = await res.json();
      if (res.ok) {
        setDone(true);
        setDevLink(data.devLink ?? null);
      } else {
        setError(data.error || 'Could not request a reset.');
      }
    } catch {
      setError('Network error.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden px-5 py-12">
      <div className="grid-overlay absolute inset-0 opacity-50" />
      <div className="floodlight right-[-10%] top-[-20%] bg-turf-green/20" />
      <div className="glass relative w-full max-w-md p-8">
        <Link href="/admin/login" className="flex items-center gap-2 text-xs text-white/50 hover:text-turf-bright">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to login
        </Link>
        <div className="mt-6 flex items-center gap-3">
          <span className="rounded-xl bg-turf-green/15 p-3">
            <LogoMark className="h-6 w-6" />
          </span>
          <h1 className="font-display text-2xl font-extrabold text-white">Reset password</h1>
        </div>

        {done ? (
          <div className="mt-6 rounded-xl border border-turf-green/40 bg-turf-green/10 p-4 text-sm text-turf-neon">
            <p className="flex items-center gap-2 font-semibold">
              <MailCheck className="h-4 w-4" /> Reset link generated
            </p>
            <p className="mt-2 text-white/65">
              If an admin account exists for that username, a reset link has been sent.
            </p>
            {devLink && (
              <div className="mt-4 rounded-lg border border-turf-line bg-black/50 p-3">
                <p className="text-[11px] uppercase tracking-widest text-white/40">
                  Local mode — no email provider configured
                </p>
                <a href={devLink} className="mt-1 block break-all text-xs font-semibold text-turf-bright hover:underline">
                  {devLink}
                </a>
              </div>
            )}
          </div>
        ) : (
          <form onSubmit={submit} className="mt-6 space-y-4">
            <div>
              <label className="label">Username or email</label>
              <input
                className="input"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="admin"
                required
              />
            </div>
            {error && (
              <p className="rounded-xl border border-rose-400/40 bg-rose-400/10 p-3 text-sm text-rose-300">
                {error}
              </p>
            )}
            <button type="submit" disabled={loading} className="btn-primary w-full">
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <MailCheck className="h-4 w-4" />}
              Send reset link
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
