'use client';

import { useState, type FormEvent } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowUpRight,
  BadgeCheck,
  CalendarCheck2,
  Check,
  Clock3,
  CreditCard,
  Instagram,
  MapPin,
  MessageCircle,
  Phone,
  Quote,
  Send,
  ShieldCheck,
  Sparkles,
  Timer,
  Wallet,
} from 'lucide-react';
import { Reveal, Stagger, StaggerItem } from './Reveal';
import type { Settings } from '@/lib/types';
import { formatTime12, inr, timeRangeLabel } from '@/lib/utils';

// ------------------------------------------------------------------ about ---

export function About({ settings }: { settings: Settings }) {
  const points = [
    { icon: Timer, title: 'Precision 1-hour slots', text: 'Every booking is exactly 60 minutes with automated start and end times.' },
    { icon: ShieldCheck, title: 'No double bookings', text: 'Database-level slot locking means a slot you book stays yours.' },
    { icon: Sparkles, title: 'Premium artificial turf', text: 'Even, well-lit, well-maintained synthetic surface built for real cricket.' },
    { icon: BadgeCheck, title: 'Instant WhatsApp approval', text: 'The owner confirms on WhatsApp and your phone gets the confirmation.' },
  ];

  return (
    <section id="about" className="section">
      <div className="grid items-center gap-12 lg:grid-cols-2 lg:gap-16">
        <Reveal>
          <div className="relative">
            <div className="absolute -inset-4 rounded-[28px] bg-gradient-to-br from-turf-green/25 to-transparent blur-2xl" />
            <img
              src="/images/about-turf.jpg"
              alt="Gully Turf GKL ground entrance"
              className="relative w-full rounded-3xl border border-turf-line object-cover shadow-2xl"
            />
            <div className="glass absolute -bottom-6 -right-4 px-5 py-4 sm:-right-6">
              <p className="font-display text-2xl font-extrabold text-turf-bright">100%</p>
              <p className="text-xs text-white/60">floodlit playing surface</p>
            </div>
          </div>
        </Reveal>

        <div>
          <Reveal>
            <span className="eyebrow">About us</span>
            <h2 className="h-display mt-4 text-4xl sm:text-5xl">
              A turf built for <span className="text-gradient">cricket people</span>
            </h2>
            <p className="lead mt-5">
              Gully Turf GKL sits opposite G. H Function Hall on Hyderabad Road, Gurmitkal. We
              built a proper floodlit artificial cricket ground so late-night nets, friendly
              matches and weekend tournaments finally have a home that is reliable, clean and
              easy to book.
            </p>
          </Reveal>
          <Stagger className="mt-8 grid gap-4 sm:grid-cols-2">
            {points.map((point) => (
              <StaggerItem key={point.title} className="card card-hover">
                <point.icon className="h-5 w-5 text-turf-bright" />
                <h3 className="mt-3 font-display text-base font-bold text-white">{point.title}</h3>
                <p className="mt-1.5 text-sm text-white/55">{point.text}</p>
              </StaggerItem>
            ))}
          </Stagger>
        </div>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- gallery ---

const GALLERY = [
  { src: '/images/gallery-1.jpg', title: 'Floodlit main square', tag: 'Night session' },
  { src: '/images/gallery-2.jpg', title: 'Batting under lights', tag: 'Practice nets' },
  { src: '/images/gallery-3.jpg', title: 'The match pitch', tag: 'Turf strip' },
  { src: '/images/gallery-4.jpg', title: 'Game-day atmosphere', tag: 'Tournaments' },
  { src: '/images/gallery-5.webp', title: 'Stumps & bails', tag: 'On the pitch' },
  { src: '/images/ball-macro.jpg', title: 'Ready for play', tag: 'Turf details' },
];

export function Gallery({ settings }: { settings: Settings }) {
  return (
    <section id="gallery" className="section border-y border-turf-line/70 bg-turf-deep/60">
      <Reveal className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <span className="eyebrow">Turf gallery</span>
          <h2 className="h-display mt-4 text-4xl sm:text-5xl">
            See the <span className="text-gradient">ground</span>
          </h2>
        </div>
        <a
          href={settings.business.instagram_url}
          target="_blank"
          rel="noopener noreferrer"
          className="btn-ghost btn-sm"
        >
          <Instagram className="h-4 w-4" /> @gullyturf.gkl01
        </a>
      </Reveal>

      <Stagger className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {GALLERY.map((item) => (
          <StaggerItem key={item.src}>
            <motion.figure
              whileHover={{ scale: 1.02 }}
              className="group relative overflow-hidden rounded-2xl border border-turf-line"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={item.src}
                alt={item.title}
                loading="lazy"
                className="aspect-[4/3] w-full object-cover transition duration-700 group-hover:scale-110"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-turf-black via-turf-black/20 to-transparent opacity-80" />
              <figcaption className="absolute bottom-0 left-0 right-0 flex items-end justify-between p-5">
                <span>
                  <span className="block font-display text-lg font-bold text-white">{item.title}</span>
                  <span className="text-xs uppercase tracking-[0.18em] text-turf-neon/80">{item.tag}</span>
                </span>
                <span className="rounded-full border border-turf-green/40 bg-turf-black/60 p-2 text-turf-bright opacity-0 transition group-hover:opacity-100">
                  <ArrowUpRight className="h-4 w-4" />
                </span>
              </figcaption>
            </motion.figure>
          </StaggerItem>
        ))}
      </Stagger>
    </section>
  );
}

// ---------------------------------------------------------------- pricing ---

export function Pricing({ settings }: { settings: Settings }) {
  const t = settings.timing;
  const cards = [
    {
      name: 'Morning',
      price: settings.pricing.morning,
      window: timeRangeLabel(t.morning_start, t.morning_end),
      icon: Clock3,
      features: ['Natural daylight + floodlights', 'Cooler playing conditions', 'Same 1-hour slot guarantee', 'Online payment or pay at turf'],
      highlight: false,
    },
    {
      name: 'Night',
      price: settings.pricing.night,
      window: timeRangeLabel(t.night_start, t.night_end === '00:00' ? '12:00 AM' : t.night_end),
      icon: Sparkles,
      features: ['Full floodlight coverage', 'Peak evening slots', 'Same 1-hour slot guarantee', 'Online payment or pay at turf'],
      highlight: true,
    },
  ];

  return (
    <section id="pricing" className="section">
      <Reveal className="mx-auto max-w-2xl text-center">
        <span className="eyebrow">Pricing</span>
        <h2 className="h-display mt-4 text-4xl sm:text-5xl">
          Simple, honest <span className="text-gradient">per-hour pricing</span>
        </h2>
        <p className="lead mt-4">
          Every booking is exactly one hour. The amount is calculated automatically from your
          start time — no surprises at the ground.
        </p>
      </Reveal>

      <Stagger className="mx-auto mt-12 grid max-w-4xl gap-6 md:grid-cols-2">
        {cards.map((card) => (
          <StaggerItem key={card.name}>
            <div
              className={
                card.highlight
                  ? 'relative overflow-hidden rounded-3xl border border-turf-green/60 bg-gradient-to-b from-turf-green/15 to-turf-card p-8 shadow-glow'
                  : 'card card-hover relative p-8'
              }
            >
              {card.highlight && (
                <span className="absolute right-6 top-6 rounded-full bg-turf-green px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-black">
                  Popular
                </span>
              )}
              <card.icon className="h-6 w-6 text-turf-bright" />
              <h3 className="mt-4 font-display text-2xl font-extrabold text-white">{card.name}</h3>
              <p className="mt-1 text-sm text-white/50">{card.window}</p>
              <div className="mt-6 flex items-end gap-2">
                <span className="font-display text-5xl font-extrabold text-white">
                  ₹{card.price}
                </span>
                <span className="pb-2 text-sm text-white/50">/ hour</span>
              </div>
              <ul className="mt-6 space-y-3">
                {card.features.map((feature) => (
                  <li key={feature} className="flex items-start gap-2.5 text-sm text-white/70">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-turf-bright" />
                    {feature}
                  </li>
                ))}
              </ul>
              <a
                href="/booking"
                className={card.highlight ? 'btn-primary mt-8 w-full' : 'btn-ghost mt-8 w-full'}
              >
                <CalendarCheck2 className="h-4 w-4" /> Book {card.name}
              </a>
            </div>
          </StaggerItem>
        ))}
      </Stagger>

      <Reveal className="mt-8 text-center text-sm text-white/50">
        Duration is always exactly <span className="font-bold text-turf-bright">1 hour</span>.
        Example: 6:00 PM – 7:00 PM = ₹{settings.pricing.night}.
      </Reveal>
    </section>
  );
}

// ------------------------------------------------------------ how it works ---

const STEPS = [
  { icon: CalendarCheck2, title: 'Pick your date', text: 'Choose any open day up to 30 days ahead.' },
  { icon: Clock3, title: 'Choose a 1-hour slot', text: 'Live availability shows open, booked and blocked slots.' },
  { icon: Wallet, title: 'Pay online or at turf', text: 'UPI, cards and more — or simply pay when you arrive.' },
  { icon: MessageCircle, title: 'Get WhatsApp confirmation', text: 'The owner approves on WhatsApp and your confirmation lands instantly.' },
];

export function HowItWorks() {
  return (
    <section id="how-it-works" className="section border-y border-turf-line/70 bg-turf-deep/60">
      <Reveal className="mx-auto max-w-2xl text-center">
        <span className="eyebrow">How it works</span>
        <h2 className="h-display mt-4 text-4xl sm:text-5xl">
          From tap to turf in <span className="text-gradient">four steps</span>
        </h2>
      </Reveal>
      <Stagger className="mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {STEPS.map((step, index) => (
          <StaggerItem key={step.title}>
            <div className="card card-hover relative h-full overflow-hidden">
              <span className="pointer-events-none absolute -right-2 -top-6 font-display text-8xl font-extrabold text-turf-green/10">
                {String(index + 1).padStart(2, '0')}
              </span>
              <span className="relative inline-flex rounded-xl bg-turf-green/15 p-3 text-turf-bright">
                <step.icon className="h-6 w-6" />
              </span>
              <h3 className="relative mt-5 font-display text-xl font-bold text-white">{step.title}</h3>
              <p className="relative mt-2 text-sm leading-relaxed text-white/55">{step.text}</p>
            </div>
          </StaggerItem>
        ))}
      </Stagger>
    </section>
  );
}

// ---------------------------------------------------------------- reviews ---

const REVIEWS = [
  { name: 'Nikhil Rao', area: 'Gurmitkal', text: 'Booked the 7 PM slot on WhatsApp and got confirmed in two minutes. The turf is genuinely well lit and the surface is quick.' },
  { name: 'Faiz Mohammed', area: 'Hyderabad Road', text: 'Online payment worked flawlessly and the slot timing was exact. Best cricket facility around Gurmitkal.' },
  { name: 'Sandeep K.', area: 'Sedam Road', text: 'We play every weekend night here. Booking is easy, prices are fair and the owner is super responsive.' },
];

export function Reviews() {
  return (
    <section id="reviews" className="section">
      <Reveal className="mx-auto max-w-2xl text-center">
        <span className="eyebrow">Reviews</span>
        <h2 className="h-display mt-4 text-4xl sm:text-5xl">
          Loved by <span className="text-gradient">weekend warriors</span>
        </h2>
      </Reveal>
      <Stagger className="mt-12 grid gap-6 md:grid-cols-3">
        {REVIEWS.map((review) => (
          <StaggerItem key={review.name}>
            <figure className="card card-hover h-full">
              <Quote className="h-6 w-6 text-turf-green/60" />
              <blockquote className="mt-4 text-sm leading-relaxed text-white/70">
                {review.text}
              </blockquote>
              <figcaption className="mt-6 flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-turf-green/15 font-display text-sm font-bold text-turf-bright">
                  {review.name.charAt(0)}
                </span>
                <span>
                  <span className="block text-sm font-bold text-white">{review.name}</span>
                  <span className="block text-xs text-white/45">{review.area}</span>
                </span>
                <span className="ml-auto text-turf-bright">★★★★★</span>
              </figcaption>
            </figure>
          </StaggerItem>
        ))}
      </Stagger>
    </section>
  );
}

// --------------------------------------------------------------- location ---

export function Location({ settings }: { settings: Settings }) {
  const b = settings.business;
  return (
    <section id="location" className="section border-y border-turf-line/70 bg-turf-deep/60">
      <div className="grid gap-10 lg:grid-cols-2 lg:gap-14">
        <Reveal>
          <span className="eyebrow">Location</span>
          <h2 className="h-display mt-4 text-4xl sm:text-5xl">
            Find us on <span className="text-gradient">Hyderabad Road</span>
          </h2>
          <p className="lead mt-5">
            {b.address_line1}, {b.address_line2} – {b.pincode}.
          </p>
          <div className="mt-8 space-y-4">
            <a href={`tel:+91${b.phone_raw}`} className="card card-hover flex items-center gap-4">
              <span className="rounded-xl bg-turf-green/15 p-3 text-turf-bright">
                <Phone className="h-5 w-5" />
              </span>
              <span>
                <span className="block text-xs uppercase tracking-widest text-white/45">Call the turf</span>
                <span className="block font-display text-lg font-bold text-white">{b.phone}</span>
              </span>
            </a>
            <a
              href={`https://wa.me/91${b.phone_raw}`}
              target="_blank"
              rel="noopener noreferrer"
              className="card card-hover flex items-center gap-4"
            >
              <span className="rounded-xl bg-turf-green/15 p-3 text-turf-bright">
                <MessageCircle className="h-5 w-5" />
              </span>
              <span>
                <span className="block text-xs uppercase tracking-widest text-white/45">WhatsApp</span>
                <span className="block font-display text-lg font-bold text-white">{b.phone}</span>
              </span>
            </a>
            <a
              href={b.instagram_url}
              target="_blank"
              rel="noopener noreferrer"
              className="card card-hover flex items-center gap-4"
            >
              <span className="rounded-xl bg-turf-green/15 p-3 text-turf-bright">
                <Instagram className="h-5 w-5" />
              </span>
              <span>
                <span className="block text-xs uppercase tracking-widest text-white/45">Instagram</span>
                <span className="block font-display text-lg font-bold text-white">@{b.instagram}</span>
              </span>
            </a>
          </div>
          <a
            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(b.maps_query)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-primary mt-8"
          >
            <MapPin className="h-4 w-4" /> Get directions
          </a>
        </Reveal>

        <Reveal delay={0.1} className="min-h-[380px]">
          <div className="relative h-full min-h-[380px] overflow-hidden rounded-3xl border border-turf-line">
            <iframe
              title="Gully Turf GKL on Google Maps"
              src={b.maps_embed_url}
              className="absolute inset-0 h-full w-full grayscale-[35%] contrast-[1.05]"
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              allowFullScreen
            />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-turf-black/80 to-transparent" />
          </div>
        </Reveal>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- contact ---

export function Contact({ settings }: { settings: Settings }) {
  const [state, setState] = useState({ name: '', mobile: '', message: '' });
  const [status, setStatus] = useState<{ type: 'idle' | 'loading' | 'ok' | 'err'; text?: string }>({
    type: 'idle',
  });

  async function submit(e: FormEvent) {
    e.preventDefault();
    setStatus({ type: 'loading' });
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(state),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setStatus({ type: 'ok', text: data.message });
        setState({ name: '', mobile: '', message: '' });
      } else {
        setStatus({ type: 'err', text: data.error || 'Could not send your message.' });
      }
    } catch {
      setStatus({ type: 'err', text: 'Network error. Please try again.' });
    }
  }

  return (
    <section id="contact" className="section">
      <div className="grid gap-12 lg:grid-cols-[1fr_1.1fr] lg:gap-16">
        <Reveal>
          <span className="eyebrow">Contact us</span>
          <h2 className="h-display mt-4 text-4xl sm:text-5xl">
            Questions? <span className="text-gradient">Talk to a human</span>
          </h2>
          <p className="lead mt-5">
            Call or WhatsApp the turf directly, send us a message, or drop by. We usually reply
            within a few minutes during playing hours.
          </p>
          <div className="mt-8 grid gap-4">
            {[
              { icon: Phone, label: 'Phone / WhatsApp', value: settings.business.phone, href: `https://wa.me/91${settings.business.phone_raw}` },
              { icon: MapPin, label: 'Address', value: `${settings.business.address_line1}, ${settings.business.address_line2} – ${settings.business.pincode}` },
              { icon: Instagram, label: 'Instagram', value: `@${settings.business.instagram}`, href: settings.business.instagram_url },
            ].map((item) => (
              <div key={item.label} className="flex items-start gap-4">
                <span className="rounded-xl bg-turf-green/15 p-3 text-turf-bright">
                  <item.icon className="h-5 w-5" />
                </span>
                <span>
                  <span className="block text-xs uppercase tracking-widest text-white/45">{item.label}</span>
                  {item.href ? (
                    <a href={item.href} target="_blank" rel="noopener noreferrer" className="text-sm font-semibold text-white hover:text-turf-bright">
                      {item.value}
                    </a>
                  ) : (
                    <span className="text-sm font-semibold text-white">{item.value}</span>
                  )}
                </span>
              </div>
            ))}
          </div>
        </Reveal>

        <Reveal delay={0.1}>
          <form onSubmit={submit} className="glass p-7 sm:p-8">
            <h3 className="font-display text-xl font-bold text-white">Send a message</h3>
            <div className="mt-6 grid gap-4">
              <div>
                <label className="label" htmlFor="contact-name">Full name</label>
                <input
                  id="contact-name"
                  className="input"
                  value={state.name}
                  onChange={(e) => setState((s) => ({ ...s, name: e.target.value }))}
                  placeholder="Your name"
                  required
                />
              </div>
              <div>
                <label className="label" htmlFor="contact-mobile">Mobile number</label>
                <input
                  id="contact-mobile"
                  className="input"
                  value={state.mobile}
                  onChange={(e) => setState((s) => ({ ...s, mobile: e.target.value }))}
                  placeholder="98765 43210"
                  inputMode="tel"
                  required
                />
              </div>
              <div>
                <label className="label" htmlFor="contact-message">Message</label>
                <textarea
                  id="contact-message"
                  className="input min-h-[120px] resize-y"
                  value={state.message}
                  onChange={(e) => setState((s) => ({ ...s, message: e.target.value }))}
                  placeholder="Which slot are you looking for?"
                  required
                />
              </div>
              <button type="submit" disabled={status.type === 'loading'} className="btn-primary">
                {status.type === 'loading' ? 'Sending…' : 'Send message'}
                <Send className="h-4 w-4" />
              </button>
              {status.type === 'ok' && (
                <p className="rounded-xl border border-turf-green/40 bg-turf-green/10 px-4 py-3 text-sm text-turf-neon">
                  {status.text}
                </p>
              )}
              {status.type === 'err' && (
                <p className="rounded-xl border border-rose-400/40 bg-rose-400/10 px-4 py-3 text-sm text-rose-300">
                  {status.text}
                </p>
              )}
            </div>
          </form>
        </Reveal>
      </div>
    </section>
  );
}

// -------------------------------------------------------------------- cta ---

export function CtaBand() {
  return (
    <section className="relative overflow-hidden border-t border-turf-line/70 px-5 py-20 sm:px-8">
      <div className="floodlight left-1/2 top-0 h-[40vw] w-[40vw] -translate-x-1/2 bg-turf-green/25" />
      <Reveal className="relative mx-auto max-w-4xl text-center">
        <CreditCard className="mx-auto h-8 w-8 text-turf-bright" />
        <h2 className="h-display mt-5 text-4xl sm:text-6xl">
          Your slot is <span className="text-gradient">one tap away</span>
        </h2>
        <p className="lead mx-auto mt-5 max-w-xl">
          Pick a time, pay online or at the ground, and get the confirmation on WhatsApp before
          you reach the turf.
        </p>
        <div className="mt-9 flex flex-wrap items-center justify-center gap-4">
          <a href="/booking" className="btn-primary">
            <CalendarCheck2 className="h-5 w-5" /> Book your slot
          </a>
          <a href="/status" className="btn-ghost">
            Track a booking
          </a>
        </div>
        <p className="mt-6 text-xs uppercase tracking-[0.2em] text-white/35">
          {inr(350)} morning · {inr(550)} night · exactly 1 hour
        </p>
      </Reveal>
    </section>
  );
}
