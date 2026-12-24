import { Navbar } from '@/components/site/Navbar';
import { Footer } from '@/components/site/Footer';
import { Hero } from '@/components/site/Hero';
import { WhatsAppFloat } from '@/components/site/WhatsAppFloat';
import { About, Contact, CtaBand, Gallery, HowItWorks, Location, Pricing, Reviews } from '@/components/site/HomeSections';
import { getSettings } from '@/lib/settings';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const settings = await getSettings(true);

  return (
    <main className="relative">
      <Navbar />
      <Hero morningPrice={settings.pricing.morning} nightPrice={settings.pricing.night} />
      <About settings={settings} />
      <Gallery settings={settings} />
      <Pricing settings={settings} />
      <HowItWorks />
      <Reviews />
      <Location settings={settings} />
      <Contact settings={settings} />
      <CtaBand />
      <Footer settings={settings} />
      <WhatsAppFloat
        phone={settings.business.phone_raw}
        message="Hi Gully Turf GKL! I want to book a cricket slot."
      />
    </main>
  );
}
