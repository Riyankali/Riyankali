'use client';

import { Suspense, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { Eye, EyeOff, Loader2, LockKeyhole, ShieldCheck } from 'lucide-react';
import { LogoMark } from '@/components/site/Logo';

function LoginForm() {
  const router = useRouter();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier, password }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        router.push('/admin');
        router.refresh();
      } else {
        setError(data.error || 'Login failed.');
      }
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
      className="w-full max-w-md"
    >
      <div className="glass p-8">
        <div className="flex items-center gap-3">
          <span className="rounded-xl bg-turf-green/15 p-3">
            <LockKeyhole className="h-5 w-5 text-turf-bright" />
          </span>
          <div>
            <h1 className="font-display text-2xl font-extrabold text-white">Admin login</h1>
            <p className="text-xs text-white/50">Gully Turf GKL dashboard</p>
          </div>
        </div>

        <form onSubmit={submit} className="mt-7 space-y-4">
          <div>
            <label className="label">Email or username</label>
            <input
              className="input"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="admin"
              autoComplete="username"
              required
            />
          </div>
          <div>
            <label className="label">Password</label>
            <div className="relative">
              <input
                className="input pr-11"
                type={show ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                autoComplete="current-password"
                required
              />
              <button
                type="button"
                onClick={() => setShow((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-white/40 hover:text-white"
                aria-label="Toggle password visibility"
              >
                {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {error && (
            <p className="rounded-xl border border-rose-400/40 bg-rose-400/10 p-3 text-sm text-rose-300">
              {error}
            </p>
          )}

          <button type="submit" disabled={loading} className="btn-primary w-full">
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
            Sign in securely
          </button>
        </form>

        <div className="mt-5 text-center">
          <Link href="/admin/forgot" className="text-xs font-semibold text-turf-bright hover:underline">
            Forgot password?
          </Link>
        </div>
      </div>

      <p className="mt-5 text-center text-xs text-white/35">
        Protected by session authentication. Only authorised admins can access the dashboard.
      </p>
    </motion.div>
  );
}

export default function AdminLoginPage() {
  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden px-5 py-12">
      <div className="grid-overlay absolute inset-0 opacity-50" />
      <div className="floodlight left-[-10%] top-[-20%] bg-turf-green/20" />
      <div className="floodlight right-[-10%] bottom-[-20%] bg-turf-bright/15" />
      <div className="relative flex w-full flex-col items-center gap-8">
        <Link href="/" className="flex items-center gap-3">
          <LogoMark className="h-10 w-10" />
          <span className="font-display text-xl font-extrabold text-white">
            GULLY TURF <span className="text-turf-bright">GKL</span>
          </span>
        </Link>
        <Suspense fallback={<div className="glass p-8 text-sm text-white/50">Loading…</div>}>
          <LoginForm />
        </Suspense>
      </div>
    </main>
  );
}
