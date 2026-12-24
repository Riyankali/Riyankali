import { Navbar } from '@/components/site/Navbar';
import { Footer } from '@/components/site/Footer';
import { WhatsAppFloat } from '@/components/site/WhatsAppFloat';
import { StatusLookup } from '@/components/booking/StatusLookup';
import { getSettings } from '@/lib/settings';

export const dynamic = 'force-dynamic';

export const metadata = { title: 'Track Your Booking' };

export default async function StatusPage() {
  const settings = await getSettings(true);
  return (
    <main className="relative min-h-screen">
      <Navbar />
      <div className="relative overflow-hidden border-b border-turf-line/70 px-5 pb-14 pt-32 sm:px-8">
        <div className="floodlight left-[-10%] top-[-30%] bg-turf-green/20" />
        <div className="relative mx-auto max-w-7xl">
          <span className="eyebrow">Booking status</span>
          <h1 className="h-display mt-4 text-4xl sm:text-6xl">
            Track your <span className="text-gradient">slot</span>
          </h1>
          <p className="lead mt-4 max-w-2xl">
            Enter your Booking ID and the mobile number you booked with to see live status,
            timings, amount and payment details.
          </p>
        </div>
      </div>

      <div className="mx-auto max-w-4xl px-5 py-14 sm:px-8">
        <StatusLookup />
      </div>

      <Footer settings={settings} />
      <WhatsAppFloat
        phone={settings.business.phone_raw}
        message="Hi Gully Turf GKL! I need help with my booking."
      />
    </main>
  );
}
