import type { Metadata, Viewport } from 'next';
import '@fontsource-variable/outfit';
import '@fontsource-variable/space-grotesk';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_URL || 'http://localhost:3000'),
  title: {
    default: 'GULLY TURF GKL | Book Your Cricket Slot Today',
    template: '%s | GULLY TURF GKL',
  },
  description:
    'Gully Turf GKL - premium floodlit artificial cricket turf in Gurmitkal. Book 1-hour cricket slots online, pay online or at the turf, and get instant WhatsApp confirmation.',
  keywords: [
    'cricket turf',
    'gurmitkal',
    'turf booking',
    'gully turf gkl',
    'cricket ground booking',
    'floodlight turf',
  ],
  openGraph: {
    title: 'GULLY TURF GKL | Book Your Cricket Slot Today',
    description:
      'Play. Practice. Perform. Book premium 1-hour cricket slots at Gully Turf GKL, Gurmitkal.',
    type: 'website',
    locale: 'en_IN',
  },
};

export const viewport: Viewport = {
  themeColor: '#04070a',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-turf-black font-body text-white antialiased">
        {children}
      </body>
    </html>
  );
}
