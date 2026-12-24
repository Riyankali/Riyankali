import { requireAdmin, error } from '@/lib/api';
import { getRevenueReport } from '@/lib/bookings';
import { getDb } from '@/lib/db';
import { addDaysYmd, formatDateLabel, formatTime12, inr, parseCsvCell, todayYmd } from '@/lib/utils';
import type { Booking } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const auth = await requireAdmin();
  if ('response' in auth) return auth.response;
  const url = new URL(req.url);
  const to = url.searchParams.get('to') || todayYmd();
  const from = url.searchParams.get('from') || addDaysYmd(to, -29);
  const format = url.searchParams.get('format') ?? 'json';

  const report = await getRevenueReport(from, to);

  if (format === 'csv') {
    const db = await getDb();
    const rows = await db.all<Booking>(
      `SELECT * FROM bookings WHERE booking_date >= ? AND booking_date <= ? ORDER BY booking_date, start_time`,
      [from, to],
    );
    const header = [
      'Booking ID',
      'Date',
      'Start',
      'End',
      'Customer',
      'Mobile',
      'Players',
      'Amount (INR)',
      'Payment Method',
      'Payment Status',
      'Booking Status',
      'Created At',
    ];
    const lines = rows.map((b) =>
      [
        b.id,
        b.booking_date,
        formatTime12(b.start_time),
        formatTime12(b.end_time),
        b.customer_name,
        b.customer_mobile,
        String(b.players),
        String(b.amount),
        b.payment_method === 'online' ? 'Pay Online' : 'Pay at Turf',
        b.payment_status,
        b.status,
        b.created_at,
      ]
        .map(parseCsvCell)
        .join(','),
    );
    const csv = [header.join(','), ...lines].join('\n');
    return new Response(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="gully-turf-report-${from}-to-${to}.csv"`,
      },
    });
  }

  return Response.json({
    ok: true,
    report: {
      ...report,
      total_label: inr(report.total),
      paid_label: inr(report.paid),
      byDay: report.byDay.map((d) => ({ ...d, label: formatDateLabel(d.date) })),
    },
  });
}
