'use client';

import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { Btn, Card, Empty, PageTitle, Spinner } from './ui';

type ActivityRow = Record<string, unknown>;

export function ActivityTab() {
  const [rows, setRows] = useState<ActivityRow[]>([]);
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    const res = await fetch('/api/admin/activity');
    const data = await res.json();
    if (data.ok) setRows(data.activity);
    setLoading(false);
  }

  useEffect(() => {
    void load();
  }, []);

  return (
    <div>
      <PageTitle
        title="Activity log"
        subtitle="Admin sign-ins, booking actions and setting changes"
        actions={
          <Btn variant="ghost" onClick={load}>
            <RefreshCw className="h-4 w-4" /> Refresh
          </Btn>
        }
      />
      <Card>
        {loading ? (
          <Spinner label="Loading activity…" />
        ) : rows.length === 0 ? (
          <Empty message="No activity recorded yet." />
        ) : (
          <ul className="divide-y divide-turf-line/70">
            {rows.map((row) => (
              <li key={String(row.id)} className="flex items-center justify-between gap-4 py-3 text-sm">
                <div>
                  <span className="font-semibold text-turf-bright">{String(row.action)}</span>
                  {row.details ? <span className="text-white/60"> · {String(row.details)}</span> : null}
                  {row.username ? <span className="text-white/35"> · {String(row.username)}</span> : null}
                </div>
                <span className="shrink-0 text-xs text-white/35">
                  {new Date(String(row.created_at)).toLocaleString('en-IN')}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
