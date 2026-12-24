import { findBookingForCustomer } from '@/lib/bookings';
import { formatDateLong, formatTime12, inr } from '@/lib/utils';
import { LogoMark } from '@/components/site/Logo';
import Link from 'next/link';
import { PrintButton } from '@/components/site/PrintButton';

export const dynamic = 'force-dynamic';

export const metadata = { title: 'Booking Receipt' };

export default async function ReceiptPage({
  params,
  searchParams,
}: {
  params: { id: string };
  searchParams: { mobile?: string };
}) {
  const booking = searchParams.mobile
    ? await findBookingForCustomer(params.id, searchParams.mobile)
    : null;

  if (!booking) {
    return (
      <main className="flex min-h-screen items-center justify-center px-5 py-16">
        <div className="glass w-full max-w-md p-8 text-center">
          <h1 className="font-display text-2xl font-extrabold text-white">Receipt unavailable</h1>
          <p className="mt-3 text-sm text-white/60">
            Open the receipt from the booking status page, or check the booking using your
            Booking ID and mobile number.
          </p>
          <Link href="/status" className="btn-primary mt-6">
            Track booking
          </Link>
        </div>
      </main>
    );
  }

  const rows: Array<[string, string]> = [
    ['Booking ID', booking.id],
    ['Status', booking.status],
    ['Customer', booking.customer_name],
    ['Mobile', `+91 ${booking.customer_mobile}`],
    ['Players', String(booking.players)],
    ['Date', formatDateLong(booking.booking_date)],
    ['Starting time', formatTime12(booking.start_time)],
    ['Ending time', formatTime12(booking.end_time)],
    ['Duration', `${booking.duration_minutes} minutes`],
    ['Amount', inr(booking.amount)],
    ['Payment method', booking.payment_method === 'online' ? 'Pay Online' : 'Pay at Turf'],
    ['Payment status', booking.payment_status],
  ];

  return (
    <main className="min-h-screen px-5 py-10 sm:px-8">
      <div className="mx-auto max-w-2xl">
        <div className="mb-6 flex items-center justify-between no-print">
          <Link href="/" className="flex items-center gap-2 text-sm text-white/60 hover:text-turf-bright">
            <LogoMark className="h-6 w-6" /> Gully Turf GKL
          </Link>
          <PrintButton />
        </div>

        <div className="print-area rounded-2xl border border-turf-line bg-turf-card/80 p-7">
          <div className="flex items-start justify-between border-b border-dashed border-turf-line pb-6">
            <div>
              <p className="font-display text-2xl font-extrabold text-white">
                GULLY TURF <span className="text-turf-bright">GKL</span>
              </p>
              <p className="mt-1 text-xs text-white/55">
                Opposite G. H Function Hall, Hyderabad Road, Gurmitkal – 585214
              </p>
            </div>
            <LogoMark className="h-12 w-12" />
          </div>

          <h1 className="mt-6 font-display text-xl font-bold text-white">Booking receipt</h1>
          <dl className="mt-5 grid gap-x-6 gap-y-3 sm:grid-cols-2">
            {rows.map(([label, value]) => (
              <div key={label} className="flex items-baseline justify-between gap-4 border-b border-turf-line/60 pb-2">
                <dt className="text-xs uppercase tracking-widest text-white/40">{label}</dt>
                <dd className="text-sm font-semibold text-white">{value}</dd>
              </div>
            ))}
          </dl>

          <p className="mt-6 rounded-xl border border-turf-green/30 bg-turf-green/5 p-4 text-xs leading-relaxed text-white/65">
            Please arrive 5–10 minutes before your start time. This receipt is not a payment
            proof — your WhatsApp confirmation and payment status above are authoritative.
          </p>

          <p className="mt-6 text-center text-xs text-white/35">
            Thank you for playing at Gully Turf GKL.
          </p>
        </div>
      </div>
    </main>
  );
}
