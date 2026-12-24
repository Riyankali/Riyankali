'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Activity,
  BarChart3,
  CalendarDays,
  Clock3,
  CreditCard,
  ExternalLink,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageCircle,
  Settings as SettingsIcon,
  Users,
  X,
} from 'lucide-react';
import { Logo } from '@/components/site/Logo';
import { cn } from '@/lib/utils';

const NAV = [
  { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="h-4 w-4" /> },
  { id: 'bookings', label: 'Bookings', icon: <CalendarDays className="h-4 w-4" /> },
  { id: 'slots', label: 'Slots', icon: <Clock3 className="h-4 w-4" /> },
  { id: 'whatsapp', label: 'WhatsApp', icon: <MessageCircle className="h-4 w-4" /> },
  { id: 'payments', label: 'Payments', icon: <CreditCard className="h-4 w-4" /> },
  { id: 'reports', label: 'Reports', icon: <BarChart3 className="h-4 w-4" /> },
  { id: 'customers', label: 'Customers', icon: <Users className="h-4 w-4" /> },
  { id: 'settings', label: 'Settings', icon: <SettingsIcon className="h-4 w-4" /> },
  { id: 'activity', label: 'Activity', icon: <Activity className="h-4 w-4" /> },
];

export function AdminShell({
  user,
  active,
  onNavigate,
  children,
}: {
  user: { username: string; name: string | null; role: string };
  active: string;
  onNavigate: (id: string) => void;
  children: ReactNode;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);

  async function logout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/admin/login');
    router.refresh();
  }

  const nav = (
    <nav className="flex flex-col gap-1">
      {NAV.map((item) => (
        <button
          key={item.id}
          onClick={() => {
            onNavigate(item.id);
            setOpen(false);
          }}
          className={cn(
            'flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold transition',
            active === item.id
              ? 'bg-turf-green text-black shadow-glow-sm'
              : 'text-white/60 hover:bg-turf-green/10 hover:text-white',
          )}
        >
          <span className="text-base">{item.icon}</span>
          {item.label}
        </button>
      ))}
    </nav>
  );

  return (
    <div className="flex min-h-screen bg-turf-black">
      {/* sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-turf-line bg-turf-deep/80 p-5 lg:flex">
        <Link href="/" className="px-1">
          <Logo />
        </Link>
        <div className="mt-8 flex-1">{nav}</div>
        <div className="mt-6 space-y-3 border-t border-turf-line pt-5">
          <Link
            href="/"
            target="_blank"
            className="flex items-center gap-2 text-xs font-semibold text-white/55 hover:text-turf-bright"
          >
            <ExternalLink className="h-3.5 w-3.5" /> View website
          </Link>
          <button
            onClick={logout}
            className="flex w-full items-center gap-2 rounded-xl border border-turf-line px-4 py-2.5 text-xs font-semibold text-white/70 hover:border-rose-400/50 hover:text-rose-300"
          >
            <LogOut className="h-3.5 w-3.5" /> Sign out
          </button>
        </div>
      </aside>

      {/* mobile top bar */}
      <div className="fixed inset-x-0 top-0 z-40 flex items-center justify-between border-b border-turf-line bg-turf-black/90 px-4 py-3 backdrop-blur lg:hidden">
        <Link href="/">
          <Logo compact />
        </Link>
        <div className="flex items-center gap-2">
          <button
            onClick={logout}
            className="rounded-full border border-turf-line p-2 text-white/70"
            aria-label="Sign out"
          >
            <LogOut className="h-4 w-4" />
          </button>
          <button
            onClick={() => setOpen((v) => !v)}
            className="rounded-full border border-turf-line p-2 text-white"
            aria-label="Menu"
          >
            {open ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {open && (
        <div className="fixed inset-0 z-30 bg-black/70 pt-16 backdrop-blur-sm lg:hidden" onClick={() => setOpen(false)}>
          <div className="h-full overflow-y-auto border-r border-turf-line bg-turf-deep p-5" onClick={(e) => e.stopPropagation()}>
            <div className="mb-5">
              <Logo />
            </div>
            {nav}
          </div>
        </div>
      )}

      {/* main */}
      <main className="min-h-screen flex-1 px-4 pb-16 pt-20 sm:px-6 lg:ml-64 lg:px-8 lg:pt-8">
        <div className="mx-auto max-w-6xl">
          <div className="mb-6 hidden items-center justify-between lg:flex">
            <div>
              <p className="text-xs uppercase tracking-[0.2em] text-white/35">Gully Turf GKL</p>
              <p className="mt-0.5 text-sm text-white/60">
                Signed in as <span className="font-semibold text-turf-bright">{user.name ?? user.username}</span>
              </p>
            </div>
            <span className="badge border border-turf-green/40 bg-turf-green/10 text-turf-bright">
              Admin
            </span>
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}
