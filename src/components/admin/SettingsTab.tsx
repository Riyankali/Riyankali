'use client';

import { useEffect, useState } from 'react';
import { Check, Loader2, Save, Settings2, ShieldCheck } from 'lucide-react';
import { Btn, Card, Field, PageTitle, Spinner, inputCls } from './ui';
import { cn, formatTime12, timeRangeLabel } from '@/lib/utils';

type SettingsShape = {
  pricing: { morning: number; night: number };
  timing: {
    morning_start: string;
    morning_end: string;
    night_start: string;
    night_end: string;
    slot_duration_minutes: number;
    slot_interval_minutes: number;
  };
  booking: {
    max_days_ahead: number;
    pending_expiry_minutes: number;
    min_players: number;
    max_players: number;
    require_players: boolean;
  };
  notifications: {
    customer_confirmation_enabled: boolean;
    customer_rejection_enabled: boolean;
    owner_notification_enabled: boolean;
    expiry_notification_enabled: boolean;
  };
  payment: { online_enabled: boolean; pay_at_turf_enabled: boolean; currency: string; test_mode: boolean };
  business: {
    name: string;
    phone: string;
    phone_raw: string;
    instagram: string;
    address_line1: string;
    address_line2: string;
    pincode: string;
    maps_query: string;
    email: string;
  };
  integrations: Record<string, unknown>;
  env: Record<string, string>;
};

export function SettingsTab() {
  const [settings, setSettings] = useState<SettingsShape | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [password, setPassword] = useState({ currentPassword: '', newPassword: '' });

  async function load() {
    const res = await fetch('/api/admin/settings');
    const data = await res.json();
    if (data.ok) {
      setSettings({
        ...data.settings,
        integrations: data.integrations,
        env: data.env,
      } as SettingsShape);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function save(key: string, value: unknown) {
    setBusy(key);
    setNotice(null);
    const res = await fetch('/api/admin/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key, value }),
    });
    const data = await res.json();
    setBusy(null);
    if (data.ok) {
      setNotice(`${key} saved.`);
      await load();
    } else {
      setNotice(data.error || 'Save failed.');
    }
  }

  async function savePassword() {
    setBusy('password');
    setNotice(null);
    const res = await fetch('/api/admin/password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(password),
    });
    const data = await res.json();
    setBusy(null);
    setNotice(data.ok ? data.message : data.error || 'Password change failed.');
    if (data.ok) setPassword({ currentPassword: '', newPassword: '' });
  }

  if (!settings) return <Spinner label="Loading settings…" />;

  const s = settings;

  return (
    <div>
      <PageTitle title="Settings" subtitle="Pricing, timings, notifications and integrations" />
      {notice && (
        <p className="mb-5 rounded-xl border border-turf-green/40 bg-turf-green/10 p-3 text-sm text-turf-neon">
          {notice}
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <h3 className="mb-4 flex items-center gap-2 font-display text-lg font-bold text-white">
            <Settings2 className="h-4 w-4 text-turf-bright" /> Pricing
          </h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Morning price (₹ / hour)">
              <input type="number" className={inputCls} value={s.pricing.morning} onChange={(e) => setSettings({ ...s, pricing: { ...s.pricing, morning: Number(e.target.value) } })} />
            </Field>
            <Field label="Night price (₹ / hour)">
              <input type="number" className={inputCls} value={s.pricing.night} onChange={(e) => setSettings({ ...s, pricing: { ...s.pricing, night: Number(e.target.value) } })} />
            </Field>
          </div>
          <Btn className="mt-5" onClick={() => save('pricing', s.pricing)} disabled={busy === 'pricing'}>
            {busy === 'pricing' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save pricing
          </Btn>
        </Card>

        <Card>
          <h3 className="mb-4 font-display text-lg font-bold text-white">Operating hours</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Morning start">
              <input type="time" className={inputCls} value={s.timing.morning_start} onChange={(e) => setSettings({ ...s, timing: { ...s.timing, morning_start: e.target.value } })} />
            </Field>
            <Field label="Morning end">
              <input type="time" className={inputCls} value={s.timing.morning_end} onChange={(e) => setSettings({ ...s, timing: { ...s.timing, morning_end: e.target.value } })} />
            </Field>
            <Field label="Night start">
              <input type="time" className={inputCls} value={s.timing.night_start} onChange={(e) => setSettings({ ...s, timing: { ...s.timing, night_start: e.target.value } })} />
            </Field>
            <Field label="Night end (00:00 = midnight)">
              <input type="time" className={inputCls} value={s.timing.night_end === '00:00' ? '00:00' : s.timing.night_end} onChange={(e) => setSettings({ ...s, timing: { ...s.timing, night_end: e.target.value } })} />
            </Field>
          </div>
          <p className="mt-3 text-xs text-white/45">
            Current: morning {timeRangeLabel(s.timing.morning_start, s.timing.morning_end)} · night{' '}
            {timeRangeLabel(s.timing.night_start, s.timing.night_end === '00:00' ? '12:00 AM' : s.timing.night_end)}.
            Slot duration is fixed at exactly 1 hour.
          </p>
          <Btn className="mt-5" onClick={() => save('timing', { ...s.timing, slot_duration_minutes: 60 })} disabled={busy === 'timing'}>
            {busy === 'timing' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save hours
          </Btn>
        </Card>

        <Card>
          <h3 className="mb-4 font-display text-lg font-bold text-white">Booking rules</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Days open for booking">
              <input type="number" min={1} max={90} className={inputCls} value={s.booking.max_days_ahead} onChange={(e) => setSettings({ ...s, booking: { ...s.booking, max_days_ahead: Number(e.target.value) } })} />
            </Field>
            <Field label="Pending expiry (minutes)">
              <input type="number" min={5} max={240} className={inputCls} value={s.booking.pending_expiry_minutes} onChange={(e) => setSettings({ ...s, booking: { ...s.booking, pending_expiry_minutes: Number(e.target.value) } })} />
            </Field>
            <Field label="Min players">
              <input type="number" min={1} className={inputCls} value={s.booking.min_players} onChange={(e) => setSettings({ ...s, booking: { ...s.booking, min_players: Number(e.target.value) } })} />
            </Field>
            <Field label="Max players">
              <input type="number" max={40} className={inputCls} value={s.booking.max_players} onChange={(e) => setSettings({ ...s, booking: { ...s.booking, max_players: Number(e.target.value) } })} />
            </Field>
          </div>
          <Btn className="mt-5" onClick={() => save('booking', s.booking)} disabled={busy === 'booking'}>
            {busy === 'booking' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save rules
          </Btn>
        </Card>

        <Card>
          <h3 className="mb-4 font-display text-lg font-bold text-white">Notifications</h3>
          <div className="space-y-3">
            {(
              [
                ['customer_confirmation_enabled', 'Customer WhatsApp confirmation'],
                ['customer_rejection_enabled', 'Customer rejection notice'],
                ['owner_notification_enabled', 'Owner booking request notification'],
                ['expiry_notification_enabled', 'Customer expiry notice'],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="flex cursor-pointer items-center justify-between rounded-xl border border-turf-line bg-black/30 px-4 py-3">
                <span className="text-sm text-white/75">{label}</span>
                <input
                  type="checkbox"
                  className="h-5 w-5 accent-turf-green"
                  checked={Boolean(s.notifications[key])}
                  onChange={(e) =>
                    setSettings({ ...s, notifications: { ...s.notifications, [key]: e.target.checked } })
                  }
                />
              </label>
            ))}
          </div>
          <Btn className="mt-5" onClick={() => save('notifications', s.notifications)} disabled={busy === 'notifications'}>
            {busy === 'notifications' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save notifications
          </Btn>
        </Card>

        <Card>
          <h3 className="mb-4 font-display text-lg font-bold text-white">Business information</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Business name">
              <input className={inputCls} value={s.business.name} onChange={(e) => setSettings({ ...s, business: { ...s.business, name: e.target.value } })} />
            </Field>
            <Field label="Phone (display)">
              <input className={inputCls} value={s.business.phone} onChange={(e) => setSettings({ ...s, business: { ...s.business, phone: e.target.value } })} />
            </Field>
            <Field label="Phone (digits, country code)">
              <input className={inputCls} value={s.business.phone_raw} onChange={(e) => setSettings({ ...s, business: { ...s.business, phone_raw: e.target.value.replace(/\D/g, '') } })} />
            </Field>
            <Field label="Instagram handle">
              <input className={inputCls} value={s.business.instagram} onChange={(e) => setSettings({ ...s, business: { ...s.business, instagram: e.target.value } })} />
            </Field>
            <Field label="Address line 1">
              <input className={inputCls} value={s.business.address_line1} onChange={(e) => setSettings({ ...s, business: { ...s.business, address_line1: e.target.value } })} />
            </Field>
            <Field label="Address line 2">
              <input className={inputCls} value={s.business.address_line2} onChange={(e) => setSettings({ ...s, business: { ...s.business, address_line2: e.target.value } })} />
            </Field>
            <Field label="Pincode">
              <input className={inputCls} value={s.business.pincode} onChange={(e) => setSettings({ ...s, business: { ...s.business, pincode: e.target.value } })} />
            </Field>
            <Field label="Email">
              <input className={inputCls} value={s.business.email} onChange={(e) => setSettings({ ...s, business: { ...s.business, email: e.target.value } })} />
            </Field>
          </div>
          <Btn className="mt-5" onClick={() => save('business', s.business)} disabled={busy === 'business'}>
            {busy === 'business' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save business info
          </Btn>
        </Card>

        <Card>
          <h3 className="mb-4 font-display text-lg font-bold text-white">Payment options</h3>
          <div className="space-y-3">
            <label className="flex cursor-pointer items-center justify-between rounded-xl border border-turf-line bg-black/30 px-4 py-3">
              <span className="text-sm text-white/75">Online payment (Razorpay)</span>
              <input type="checkbox" className="h-5 w-5 accent-turf-green" checked={s.payment.online_enabled} onChange={(e) => setSettings({ ...s, payment: { ...s.payment, online_enabled: e.target.checked } })} />
            </label>
            <label className="flex cursor-pointer items-center justify-between rounded-xl border border-turf-line bg-black/30 px-4 py-3">
              <span className="text-sm text-white/75">Pay at turf</span>
              <input type="checkbox" className="h-5 w-5 accent-turf-green" checked={s.payment.pay_at_turf_enabled} onChange={(e) => setSettings({ ...s, payment: { ...s.payment, pay_at_turf_enabled: e.target.checked } })} />
            </label>
          </div>
          <p className="mt-3 text-xs text-white/45">
            {s.integrations.razorpay_configured ? 'Razorpay live keys are configured.' : 'Razorpay is in test mode — no keys configured.'}
          </p>
          <Btn className="mt-5" onClick={() => save('payment', s.payment)} disabled={busy === 'payment'}>
            {busy === 'payment' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save payment options
          </Btn>
        </Card>

        <Card>
          <h3 className="mb-4 flex items-center gap-2 font-display text-lg font-bold text-white">
            <ShieldCheck className="h-4 w-4 text-turf-bright" /> Change password
          </h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Current password">
              <input type="password" className={inputCls} value={password.currentPassword} onChange={(e) => setPassword((p) => ({ ...p, currentPassword: e.target.value }))} />
            </Field>
            <Field label="New password (min 8 chars)">
              <input type="password" className={inputCls} value={password.newPassword} onChange={(e) => setPassword((p) => ({ ...p, newPassword: e.target.value }))} />
            </Field>
          </div>
          <Btn className="mt-5" onClick={savePassword} disabled={busy === 'password' || password.newPassword.length < 8}>
            {busy === 'password' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Update password
          </Btn>
        </Card>

        <Card className="lg:col-span-2">
          <h3 className="mb-4 font-display text-lg font-bold text-white">Integration status & setup</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            {[
              ['WhatsApp provider', String(s.integrations.whatsapp_mode)],
              ['WhatsApp configured', String(s.integrations.whatsapp_configured)],
              ['Razorpay configured', String(s.integrations.razorpay_configured)],
              ['Email configured', String(s.integrations.email_configured)],
              ['Database', String(s.integrations.database)],
              ['Verify token', String(s.env.WHATSAPP_VERIFY_TOKEN ?? '')],
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl border border-turf-line bg-black/30 px-4 py-3">
                <p className="text-[11px] uppercase tracking-widest text-white/40">{label}</p>
                <p className={cn('mt-1 text-sm font-semibold', value === 'true' || value === 'meta' ? 'text-turf-bright' : 'text-amber-300')}>
                  {value}
                </p>
              </div>
            ))}
          </div>
          <div className="mt-5 rounded-xl border border-turf-line bg-black/40 p-4 text-xs leading-relaxed text-white/55">
            <p className="font-semibold text-white">Environment variables (.env.local)</p>
            <pre className="mt-2 overflow-x-auto whitespace-pre-wrap">
{`WHATSAPP_PROVIDER=meta
WHATSAPP_ACCESS_TOKEN=...
WHATSAPP_PHONE_NUMBER_ID=...
WHATSAPP_APP_SECRET=...
WHATSAPP_VERIFY_TOKEN=${s.env.WHATSAPP_VERIFY_TOKEN ?? 'gully-turf-verify-token'}
OWNER_WHATSAPP_NUMBER=919353397662
RAZORPAY_KEY_ID=...
RAZORPAY_KEY_SECRET=...
RAZORPAY_WEBHOOK_SECRET=...
DATABASE_DRIVER=postgres
DATABASE_URL=postgresql://...`}
            </pre>
            <p className="mt-3">
              WhatsApp webhook URL: <code className="text-turf-bright">{`{APP_URL}/api/whatsapp/webhook`}</code>{' '}
              with verification token above. Razorpay webhook:{' '}
              <code className="text-turf-bright">{`{APP_URL}/api/payments/webhook`}</code>.
            </p>
          </div>
        </Card>
      </div>
    </div>
  );
}
