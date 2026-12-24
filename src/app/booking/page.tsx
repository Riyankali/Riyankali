import { Navbar } from '@/components/site/Navbar';
import { Footer } from '@/components/site/Footer';
import { WhatsAppFloat } from '@/components/site/WhatsAppFloat';
import { BookingWizard } from '@/components/booking/BookingWizard';
import { getSettings } from '@/lib/settings';
import { formatTime12, timeRangeLabel, todayYmd } from '@/lib/utils';

export const dynamic = 'force-dynamic';

export const metadata = { title: 'Book Your Slot' };

export default async function BookingPage() {
  const settings = await getSettings(true);
  const t = settings.timing;

  return (
    <main className="relative min-h-screen">
      <Navbar />
      <div className="relative overflow-hidden border-b border-turf-line/70 px-5 pb-14 pt-32 sm:px-8">
        <div className="floodlight right-[-10%] top-[-30%] bg-turf-green/20" />
        <div className="relative mx-auto max-w-7xl">
          <span className="eyebrow">Book your slot</span>
          <h1 className="h-display mt-4 text-4xl sm:text-6xl">
            Reserve your <span className="text-gradient">one hour</span> on the turf
          </h1>
          <p className="lead mt-4 max-w-2xl">
            Pick a date, choose an open slot, and get instant WhatsApp approval from the owner.
            Every booking is exactly one hour.
          </p>
          <div className="mt-7 flex flex-wrap gap-3 text-xs text-white/55">
            <span className="rounded-full border border-turf-line bg-turf-panel/70 px-4 py-2">
              Morning {timeRangeLabel(t.morning_start, t.morning_end)} · ₹{settings.pricing.morning}
            </span>
            <span className="rounded-full border border-turf-line bg-turf-panel/70 px-4 py-2">
              Night {timeRangeLabel(t.night_start, t.night_end === '00:00' ? '12:00 AM' : t.night_end)} · ₹
              {settings.pricing.night}
            </span>
            <span className="rounded-full border border-turf-line bg-turf-panel/70 px-4 py-2">
              Duration: exactly 1 hour
            </span>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-5 py-14 sm:px-8">
        <BookingWizard settings={settings} today={todayYmd()} />
      </div>

      <Footer settings={settings} />
      <WhatsAppFloat
        phone={settings.business.phone_raw}
        message="Hi Gully Turf GKL! I need help with a booking."
      />
    </main>
  );
}
