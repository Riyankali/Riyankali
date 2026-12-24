'use client';

import { useCallback, useEffect, useState } from 'react';
import { Lock, LockOpen, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { Btn, Card, Empty, Field, PageTitle, Spinner, inputCls } from './ui';
import { cn, formatTime12, timeRangeLabel, todayYmd } from '@/lib/utils';

type SlotRow = {
  id: string;
  slot_date: string;
  start_time: string;
  end_time: string;
  is_blocked: number;
  block_reason: string | null;
  source: string;
  reason: string;
  available: boolean;
  booking_id?: string | null;
  booking_status?: string | null;
};

export function SlotsTab() {
  const [date, setDate] = useState(todayYmd());
  const [slots, setSlots] = useState<SlotRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [settings, setSettings] = useState<Record<string, any> | null>(null);
  const [newSlot, setNewSlot] = useState({ start: '', end: '' });
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetch(`/api/admin/slots?date=${date}`);
    const data = await res.json();
    if (data.ok) setSlots(data.slots);
    setLoading(false);
  }, [date]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    fetch('/api/admin/settings')
      .then((r) => r.json())
      .then((d) => d.ok && setSettings(d.settings));
  }, []);

  async function post(body: Record<string, unknown>) {
    const res = await fetch('/api/admin/slots', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    setMessage(data.ok ? 'Done.' : data.error || 'Action failed.');
    await load();
  }

  const timing = settings?.timing;

  return (
    <div>
      <PageTitle
        title="Slot management"
        subtitle="Block, unblock, add or remove slots. Timing windows are configured in Settings."
        actions={
          <Btn variant="ghost" onClick={() => post({ action: 'regenerate', date })}>
            <RefreshCw className="h-4 w-4" /> Rebuild slots
          </Btn>
        }
      />

      {timing && (
        <Card className="mb-5 flex flex-wrap gap-3 text-sm">
          <span className="rounded-full border border-turf-line bg-black/40 px-4 py-2">
            Morning · {timeRangeLabel(timing.morning_start, timing.morning_end)}
          </span>
          <span className="rounded-full border border-turf-line bg-black/40 px-4 py-2">
            Night · {timeRangeLabel(timing.night_start, timing.night_end === '00:00' ? '12:00 AM' : timing.night_end)}
          </span>
          <span className="rounded-full border border-turf-green/40 bg-turf-green/10 px-4 py-2 text-turf-bright">
            Duration: exactly 1 hour
          </span>
        </Card>
      )}

      <Card className="mb-5">
        <div className="grid gap-3 sm:grid-cols-[180px_1fr_auto]">
          <Field label="Date">
            <input type="date" className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="New slot start">
              <input type="time" className={inputCls} value={newSlot.start} onChange={(e) => setNewSlot((s) => ({ ...s, start: e.target.value }))} />
            </Field>
            <Field label="New slot end">
              <input type="time" className={inputCls} value={newSlot.end} onChange={(e) => setNewSlot((s) => ({ ...s, end: e.target.value }))} />
            </Field>
          </div>
          <div className="flex items-end">
            <Btn onClick={() => post({ action: 'add', date, start: newSlot.start, end: newSlot.end })} disabled={!newSlot.start || !newSlot.end}>
              <Plus className="h-4 w-4" /> Add slot
            </Btn>
          </div>
        </div>
        {message && <p className="mt-3 text-xs text-white/50">{message}</p>}
      </Card>

      <Card>
        {loading ? (
          <Spinner label="Loading slots…" />
        ) : slots.length === 0 ? (
          <Empty message="No slots for this date." />
        ) : (
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {slots.map((slot) => (
              <div
                key={slot.id}
                className={cn(
                  'rounded-xl border p-4',
                  slot.available
                    ? 'border-turf-green/40 bg-turf-green/5'
                    : 'border-turf-line bg-black/40',
                )}
              >
                <div className="flex items-center justify-between">
                  <span className="font-display text-lg font-bold text-white">
                    {formatTime12(slot.start_time)}
                  </span>
                  <span
                    className={cn(
                      'badge',
                      slot.available
                        ? 'badge-confirmed'
                        : slot.reason === 'blocked'
                          ? 'badge-cancelled'
                          : 'badge-pending',
                    )}
                  >
                    {slot.available ? 'Open' : slot.reason}
                  </span>
                </div>
                <p className="mt-1 text-xs text-white/40">
                  {formatTime12(slot.start_time)} – {formatTime12(slot.end_time)} · {slot.source}
                </p>
                {slot.booking_id && (
                  <p className="mt-1 text-xs text-turf-bright">
                    {String(slot.booking_id)} · {String(slot.booking_status)}
                  </p>
                )}
                {slot.block_reason && <p className="mt-1 text-xs text-rose-300">{slot.block_reason}</p>}
                <div className="mt-3 flex gap-2">
                  {slot.available ? (
                    <Btn variant="ghost" size="sm" onClick={() => post({ action: 'block', id: slot.id, reason: 'Blocked by admin' })}>
                      <Lock className="h-3.5 w-3.5" /> Block
                    </Btn>
                  ) : slot.reason === 'blocked' ? (
                    <Btn variant="ghost" size="sm" onClick={() => post({ action: 'unblock', id: slot.id })}>
                      <LockOpen className="h-3.5 w-3.5" /> Unblock
                    </Btn>
                  ) : null}
                  {slot.source === 'manual' && (
                    <Btn variant="danger" size="sm" onClick={() => post({ action: 'delete', id: slot.id })}>
                      <Trash2 className="h-3.5 w-3.5" /> Delete
                    </Btn>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
