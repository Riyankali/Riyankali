'use client';

import Link from 'next/link';
import { motion } from 'framer-motion';
import { ArrowRight, CalendarCheck2, Clock3, Sparkles, Zap } from 'lucide-react';
import { LogoMark } from './Logo';

const MARQUEE = [
  'FLOODLIT ARTIFICIAL TURF',
  '1-HOUR SLOTS',
  'MORNING ₹350',
  'NIGHT ₹550',
  'INSTANT WHATSAPP CONFIRMATION',
  'ONLINE PAYMENTS',
  'GURMITKAL',
];

export function Hero({
  morningPrice,
  nightPrice,
  videoUrl,
}: {
  morningPrice: number;
  nightPrice: number;
  videoUrl?: string | null;
}) {
  return (
    <section id="home" className="relative flex min-h-[100svh] flex-col overflow-hidden">
      {/* backdrop */}
      <div className="absolute inset-0">
        {videoUrl ? (
          <video
            src={videoUrl}
            autoPlay
            muted
            loop
            playsInline
            poster="/images/hero-turf.jpg"
            aria-label="Floodlit artificial cricket turf at Gully Turf GKL"
            className="h-full w-full object-cover opacity-70"
          />
        ) : (
          <img
            src="/images/hero-turf.jpg"
            alt="Floodlit artificial cricket turf at Gully Turf GKL"
            className="h-full w-full object-cover opacity-70"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-b from-turf-black/70 via-turf-black/55 to-turf-black" />
        <div className="hero-vignette absolute inset-0" />
        <div className="grid-overlay absolute inset-0 opacity-60" />
      </div>

      {/* floodlights */}
      <div className="floodlight left-[-10%] top-[-10%] bg-turf-green/40" />
      <div className="floodlight right-[-12%] top-[-8%] bg-turf-bright/30" />
      <div className="spotlight-beam left-[18%] rotate-[16deg] animate-pulse" />
      <div className="spotlight-beam right-[22%] -rotate-[14deg] animate-pulse" />

      {/* floating ball */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 1.1, duration: 0.8 }}
        className="pointer-events-none absolute right-[8%] top-[22%] hidden lg:block"
      >
        <div className="animate-float">
          <svg viewBox="0 0 100 100" className="h-24 w-24 drop-shadow-[0_0_25px_rgba(34,197,94,0.6)]">
            <circle cx="50" cy="50" r="38" fill="#7f1d1d" />
            <path
              d="M32 22c10 12 26 12 36 0"
              fill="none"
              stroke="#fecaca"
              strokeWidth="3"
              strokeLinecap="round"
            />
            <path
              d="M32 78c10-12 26-12 36 0"
              fill="none"
              stroke="#fecaca"
              strokeWidth="3"
              strokeLinecap="round"
            />
          </svg>
        </div>
      </motion.div>

      {/* content */}
      <div className="relative z-10 mx-auto flex w-full max-w-7xl flex-1 flex-col justify-center px-5 pb-16 pt-32 sm:px-8 lg:px-12">
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7 }}
          className="mb-6 flex items-center gap-3"
        >
          <span className="eyebrow">
            <Sparkles className="h-3.5 w-3.5" />
            Gurmitkal&apos;s premium floodlit turf
          </span>
        </motion.div>

        <motion.h1
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.1 }}
          className="h-display max-w-5xl text-[13vw] sm:text-6xl lg:text-7xl xl:text-[86px]"
        >
          BOOK YOUR <span className="text-gradient">CRICKET SLOT</span> TODAY
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.22 }}
          className="lead mt-6 max-w-2xl"
        >
          Play. Practice. Perform. Premium artificial turf under floodlights in the heart of
          Gurmitkal — reserve your one-hour slot in under a minute and get instant WhatsApp
          confirmation.
        </motion.p>

        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.34 }}
          className="mt-9 flex flex-wrap items-center gap-4"
        >
          <Link href="/booking" className="btn-primary animate-pulse-ring">
            <CalendarCheck2 className="h-5 w-5" />
            Book Now
            <ArrowRight className="h-4 w-4" />
          </Link>
          <a href="#pricing" className="btn-ghost">
            View Pricing
          </a>
        </motion.div>

        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 1, delay: 0.5 }}
          className="mt-14 grid max-w-3xl grid-cols-1 gap-3 sm:grid-cols-3"
        >
          {[
            {
              icon: Clock3,
              title: 'Exactly 1 Hour',
              text: 'Fixed 60-minute slots, zero overlap',
            },
            {
              icon: Zap,
              title: `₹${morningPrice} / ₹${nightPrice}`,
              text: 'Morning and night pricing',
            },
            {
              icon: CalendarCheck2,
              title: 'Instant Approval',
              text: 'Owner confirms on WhatsApp',
            },
          ].map((item) => (
            <div key={item.title} className="glass flex items-start gap-3 px-4 py-3.5">
              <span className="mt-0.5 rounded-lg bg-turf-green/15 p-2 text-turf-bright">
                <item.icon className="h-4 w-4" />
              </span>
              <span>
                <span className="block font-display text-sm font-bold text-white">{item.title}</span>
                <span className="block text-xs text-white/55">{item.text}</span>
              </span>
            </div>
          ))}
        </motion.div>
      </div>

      {/* marquee */}
      <div className="relative z-10 border-t border-turf-line/70 bg-turf-black/70 py-3.5 backdrop-blur">
        <div className="flex overflow-hidden">
          <div className="flex min-w-full shrink-0 animate-marquee items-center gap-8 pr-8">
            {[...MARQUEE, ...MARQUEE].map((item, index) => (
              <span
                key={`${item}-${index}`}
                className="flex items-center gap-8 whitespace-nowrap text-xs font-bold uppercase tracking-[0.24em] text-turf-neon/70"
              >
                {item}
                <LogoMark className="h-4 w-4 opacity-60" />
              </span>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
