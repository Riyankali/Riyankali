'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  MessageCircle,
  Phone,
  RefreshCw,
  Save,
  Send,
  ShieldCheck,
  TerminalSquare,
  Timer,
} from 'lucide-react';
import { Badge, Btn, Card, Empty, Field, PageTitle, Spinner, inputCls } from './ui';
import { cn, formatPhoneDisplay } from '@/lib/utils';

type MessageRow = Record<string, unknown>;

export function WhatsAppTab() {
  const [mode, setMode] = useState<'meta' | 'local'>('local');
  const [ownerNumber, setOwnerNumber] = useState('');
  const [pending, setPending] = useState<Record<string, unknown> | null>(null);
  const [messages, setMessages] = useState<MessageRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const [simFrom, setSimFrom] = useState('');
  const [simText, setSimText] = useState('');
  const [simResult, setSimResult] = useState<Record<string, unknown> | null>(null);

  const [customTo, setCustomTo] = useState('');
  const [customBody, setCustomBody] = useState('');
  const [newNumber, setNewNumber] = useState('');
  const [code, setCode] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [conn, setConn] = useState<Record<string, unknown> | null>(null);
  const [token, setToken] = useState('');
  const [phoneId, setPhoneId] = useState('');
  const [appSecret, setAppSecret] = useState('');
  const [provider, setProvider] = useState('auto');
  const [connMsg, setConnMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetch('/api/admin/messages?limit=100');
    const data = await res.json();
    if (data.ok) {
      setMessages(data.messages);
      setMode(data.mode);
      setPending(data.owner_change_pending);
    }
    const settings = await fetch('/api/admin/settings').then((r) => r.json());
    if (settings.ok) {
      setOwnerNumber(settings.settings.owner.whatsapp_number);
      setSimFrom(settings.settings.owner.whatsapp_number);
    }
    const wa = await fetch('/api/admin/whatsapp').then((r) => r.json());
    if (wa.ok) {
      setConn(wa);
      setProvider(String(wa.provider || 'auto'));
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function post(body: Record<string, unknown>) {
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch('/api/admin/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice(data.error || 'Action failed.');
      }
      return data;
    } finally {
      setBusy(false);
    }
  }

  async function simulate() {
    const data = await post({ action: 'simulate', from: simFrom, text: simText });
    if (data?.handled !== undefined) setSimResult(data);
    setSimText('');
    await load();
  }

  async function requestOwnerChange() {
    const data = await post({ action: 'owner_number_request', number: newNumber });
    if (data?.ok) {
      setNotice(`Code sent to ${formatPhoneDisplay(newNumber)}.${data.devCode ? ` (local mode code: ${data.devCode})` : ''}`);
      setPending({ number: newNumber });
    }
  }

  async function verifyOwnerChange() {
    const data = await post({ action: 'owner_number_verify', code });
    if (data?.ok) {
      setOwnerNumber(data.owner_number);
      setPending(null);
      setCode('');
      setNotice('Owner number updated.');
    }
  }

  async function postConnection(body: Record<string, unknown>) {
    setBusy(true);
    setConnMsg(null);
    try {
      const res = await fetch('/api/admin/whatsapp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      setConnMsg({
        kind: res.ok && data.ok ? 'ok' : 'err',
        text: res.ok && data.ok
          ? String(data.message || 'Done.')
          : String(data.error || 'Action failed.'),
      });
      if (data?.mode) setConn((c) => ({ ...(c ?? {}), ...data }));
      return data;
    } finally {
      setBusy(false);
    }
  }

  const filtered = messages.filter((m) => {
    if (statusFilter !== 'ALL' && m.status !== statusFilter) return false;
    if (search) {
      const hay = `${m.body} ${m.recipient} ${m.booking_id}`.toLowerCase();
      if (!hay.includes(search.toLowerCase())) return false;
    }
    return true;
  });

  return (
    <div>
      <PageTitle
        title="WhatsApp automation"
        subtitle="Owner notifications, DONE / REJECT commands and customer confirmations"
        actions={
          <>
            <Btn variant="ghost" onClick={() => post({ action: 'sweep' }).then(load)}>
              <Timer className="h-4 w-4" /> Expire stale requests
            </Btn>
            <Btn variant="ghost" onClick={load}>
              <RefreshCw className="h-4 w-4" /> Refresh
            </Btn>
          </>
        }
      />

      <Card className="mb-5 border-amber-400/40 bg-amber-400/5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 font-display text-lg font-bold text-white">
              <ShieldCheck className="h-4 w-4 text-turf-bright" /> WhatsApp connection
            </h3>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-white/60">
              {conn && conn.configured
                ? 'Connected — booking notifications, owner approvals and customer confirmations are sent as real WhatsApp messages through the Meta Cloud API.'
                : 'Not connected. Add your Meta WhatsApp Business Cloud API credentials below to send real messages to the owner number. Without them the app runs in local simulation mode and messages are only recorded in the log.'}
            </p>
          </div>
          <Badge status={conn?.configured ? 'CONFIRMED' : 'PENDING'} />
        </div>

        <div className="mt-4 grid gap-3 lg:grid-cols-2">
          <Field label="Provider">
            <select className={inputCls} value={provider} onChange={(e) => setProvider(e.target.value)}>
              <option value="auto" className="bg-black">auto — use credentials when available</option>
              <option value="meta" className="bg-black">meta — always real WhatsApp</option>
              <option value="local" className="bg-black">local — simulation only</option>
            </select>
          </Field>
          <Field label="Access token">
            <input
              className={inputCls}
              type="password"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder={
                conn?.hasAccessToken
                  ? 'saved — type to replace'
                  : 'EAAx... (System User access token)'
              }
            />
          </Field>
          <Field label="Phone number ID">
            <input
              className={inputCls}
              value={phoneId}
              onChange={(e) => setPhoneId(e.target.value)}
              placeholder={conn?.hasPhoneNumberId ? 'saved — type to replace' : '104912345678901'}
            />
          </Field>
          <Field label="App secret (used to verify webhook signatures)">
            <input
              className={inputCls}
              type="password"
              value={appSecret}
              onChange={(e) => setAppSecret(e.target.value)}
              placeholder={conn?.hasAppSecret ? 'saved — type to replace' : 'Optional in local mode'}
            />
          </Field>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <Btn onClick={() => void postConnection({ action: 'save', accessToken: token, phoneNumberId: phoneId, appSecret, provider })} disabled={busy}>
            <Save className="h-4 w-4" /> Save credentials
          </Btn>
          <Btn variant="subtle" onClick={() => void postConnection({ action: 'verify' })} disabled={busy}>
            <RefreshCw className="h-4 w-4" /> Verify connection
          </Btn>
          <Btn variant="ghost" onClick={() => void postConnection({ action: 'test' })} disabled={busy}>
            <Send className="h-4 w-4" /> Send test to owner
          </Btn>
        </div>

        {connMsg && (
          <p className={cn('mt-3 text-xs', connMsg.kind === 'ok' ? 'text-turf-neon' : 'text-rose-300')}>
            {connMsg.text}
          </p>
        )}
      </Card>

      <div className="mb-5 grid gap-4 lg:grid-cols-3">
        <Card className={cn(mode === 'meta' ? 'border-turf-green/50' : 'border-amber-400/40')}>
          <div className="flex items-center gap-2">
            <MessageCircle className="h-4 w-4 text-turf-bright" />
            <h3 className="font-display text-base font-bold text-white">Provider</h3>
          </div>
          <p className="mt-2 text-sm text-white/70">
            {mode === 'meta'
              ? 'Meta WhatsApp Business Cloud API — live messages.'
              : 'Local simulation — messages are recorded in the database and shown below. No real WhatsApp is sent. Fill in the connection details above to go live.'}
          </p>
          <p className="mt-2 text-xs text-white/40">
            Webhook: <code className="text-turf-bright">/api/whatsapp/webhook</code>
          </p>
        </Card>

        <Card>
          <div className="flex items-center gap-2">
            <Phone className="h-4 w-4 text-turf-bright" />
            <h3 className="font-display text-base font-bold text-white">Owner number</h3>
          </div>
          <p className="mt-2 font-display text-2xl font-extrabold text-white">
            {formatPhoneDisplay(ownerNumber)}
          </p>
          <p className="mt-1 text-xs text-white/40">Only this number can approve or reject.</p>
        </Card>

        <Card>
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-turf-bright" />
            <h3 className="font-display text-base font-bold text-white">Commands</h3>
          </div>
          <p className="mt-2 text-sm text-white/70">
            <code className="text-turf-bright">DONE GKL1001</code> approves
          </p>
          <p className="text-sm text-white/70">
            <code className="text-rose-300">REJECT GKL1001</code> rejects
          </p>
          <p className="mt-1 text-xs text-white/40">Signature verified + sender verified.</p>
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <h3 className="flex items-center gap-2 font-display text-lg font-bold text-white">
            <TerminalSquare className="h-4 w-4 text-turf-bright" /> Owner command simulator
          </h3>
          <p className="mt-1 text-xs text-white/45">
            Test the exact workflow the owner uses on WhatsApp. The sender must be the authorised
            owner number.
          </p>
          <div className="mt-4 grid gap-3">
            <Field label="From (WhatsApp number)">
              <input className={inputCls} value={simFrom} onChange={(e) => setSimFrom(e.target.value)} placeholder="9353397662" />
            </Field>
            <Field label="Message">
              <input
                className={inputCls}
                value={simText}
                onChange={(e) => setSimText(e.target.value)}
                placeholder="DONE GKL1001"
                onKeyDown={(e) => e.key === 'Enter' && void simulate()}
              />
            </Field>
            <Btn onClick={simulate} disabled={busy || !simText}>
              <Send className="h-4 w-4" /> Run command
            </Btn>
            {simResult && (
              <div className="rounded-xl border border-turf-line bg-black/40 p-4 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-xs uppercase tracking-widest text-white/40">Reply</span>
                  <Badge status={simResult.unauthorized ? 'REJECTED' : 'CONFIRMED'} />
                </div>
                <pre className="mt-2 whitespace-pre-wrap font-body text-xs text-white/70">
                  {String(simResult.reply ?? '')}
                </pre>
              </div>
            )}
          </div>
        </Card>

        <Card>
          <h3 className="flex items-center gap-2 font-display text-lg font-bold text-white">
            <Phone className="h-4 w-4 text-turf-bright" /> Change owner number
          </h3>
          <p className="mt-1 text-xs text-white/45">
            A verification code is sent to the new number before the change is applied.
          </p>
          <div className="mt-4 grid gap-3">
            <Field label="New WhatsApp number">
              <input className={inputCls} value={newNumber} onChange={(e) => setNewNumber(e.target.value)} placeholder="919876543210" />
            </Field>
            <Btn variant="subtle" onClick={requestOwnerChange} disabled={busy || newNumber.replace(/\D/g, '').length < 10}>
              Send verification code
            </Btn>
            <Field label="Verification code">
              <input className={inputCls} value={code} onChange={(e) => setCode(e.target.value)} placeholder="6-digit code" />
            </Field>
            <Btn onClick={verifyOwnerChange} disabled={busy || code.length < 4}>
              Verify & update
            </Btn>
            {pending && <p className="text-xs text-amber-300">Verification pending for +{String(pending.number)}</p>}
            {notice && <p className="text-xs text-turf-neon">{notice}</p>}
          </div>

          <h3 className="mt-7 flex items-center gap-2 font-display text-lg font-bold text-white">
            <Send className="h-4 w-4 text-turf-bright" /> Send a custom message
          </h3>
          <div className="mt-3 grid gap-3">
            <Field label="To (WhatsApp number)">
              <input className={inputCls} value={customTo} onChange={(e) => setCustomTo(e.target.value)} />
            </Field>
            <Field label="Message">
              <textarea className={cn(inputCls, 'min-h-[90px]')} value={customBody} onChange={(e) => setCustomBody(e.target.value)} />
            </Field>
            <Btn
              variant="subtle"
              onClick={async () => {
                await post({ action: 'send', to: customTo, body: customBody });
                setCustomBody('');
                await load();
              }}
              disabled={busy || !customTo || !customBody}
            >
              Send message
            </Btn>
          </div>
        </Card>
      </div>

      <Card className="mt-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-display text-lg font-bold text-white">Message log</h3>
          <div className="flex flex-wrap gap-2">
            <input
              className={cn(inputCls, 'w-56')}
              placeholder="Search messages…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <select className={cn(inputCls, 'w-36')} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              {['ALL', 'sent', 'delivered', 'simulated', 'failed', 'pending'].map((s) => (
                <option key={s} value={s} className="bg-black">
                  {s}
                </option>
              ))}
            </select>
          </div>
        </div>

        {loading ? (
          <Spinner label="Loading messages…" />
        ) : filtered.length === 0 ? (
          <Empty message="No messages found." />
        ) : (
          <div className="space-y-3">
            {filtered.map((m) => (
              <div key={String(m.id)} className="rounded-xl border border-turf-line bg-black/30 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-semibold text-white/70">{String(m.direction)}</span>
                    <span className="text-white/30">→</span>
                    <span className="text-turf-bright">+{String(m.recipient)}</span>
                    <span className="rounded-full border border-turf-line px-2 py-0.5 text-[10px] uppercase tracking-wider text-white/45">
                      {String(m.message_type)}
                    </span>
                    {m.booking_id ? (
                      <span className="text-xs text-white/40">{String(m.booking_id)}</span>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge status={String(m.status)} />
                    <Btn
                      variant="ghost"
                      size="sm"
                      onClick={async () => {
                        await post({ action: 'resend', messageId: String(m.id) });
                        await load();
                      }}
                    >
                      <RefreshCw className="h-3.5 w-3.5" /> Resend
                    </Btn>
                  </div>
                </div>
                <p className="mt-2 line-clamp-5 whitespace-pre-wrap text-xs leading-relaxed text-white/55">
                  {String(m.body)}
                </p>
                {m.error ? <p className="mt-1 text-xs text-rose-300">{String(m.error)}</p> : null}
                <p className="mt-2 text-[10px] text-white/30">
                  {new Date(String(m.created_at)).toLocaleString('en-IN')}
                </p>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
