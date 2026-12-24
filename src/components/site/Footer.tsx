import Link from 'next/link';
import { Clock3, Instagram, MapPin, MessageCircle, Phone, ShieldCheck } from 'lucide-react';
import { Logo } from './Logo';
import type { Settings } from '@/lib/types';
import { formatTime12 } from '@/lib/utils';

export function Footer({ settings }: { settings: Settings }) {
  const b = settings.business;
  const t = settings.timing;
  return (
    <footer className="border-t border-turf-line bg-turf-deep/80">
      <div className="mx-auto grid w-full max-w-7xl gap-10 px-5 py-14 sm:px-8 lg:grid-cols-[1.4fr_1fr_1fr_1.2fr]">
        <div>
          <Logo />
          <p className="mt-5 max-w-xs text-sm leading-relaxed text-white/55">
            Premium floodlit artificial cricket turf in Gurmitkal. One-hour slots, instant
            WhatsApp confirmation, online payments.
          </p>
          <div className="mt-6 flex items-center gap-3">
            <a
              href={b.instagram_url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Instagram"
              className="rounded-full border border-turf-line p-2.5 text-white/70 transition hover:border-turf-green/60 hover:text-turf-bright"
            >
              <Instagram className="h-4 w-4" />
            </a>
            <a
              href={`https://wa.me/91${b.phone_raw}`}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="WhatsApp"
              className="rounded-full border border-turf-line p-2.5 text-white/70 transition hover:border-turf-green/60 hover:text-turf-bright"
            >
              <MessageCircle className="h-4 w-4" />
            </a>
            <a
              href={`tel:+91${b.phone_raw}`}
              aria-label="Call"
              className="rounded-full border border-turf-line p-2.5 text-white/70 transition hover:border-turf-green/60 hover:text-turf-bright"
            >
              <Phone className="h-4 w-4" />
            </a>
          </div>
        </div>

        <div>
          <h4 className="text-xs font-bold uppercase tracking-[0.2em] text-white/40">Explore</h4>
          <ul className="mt-4 space-y-2.5 text-sm">
            {[
              ['About us', '/#about'],
              ['Turf gallery', '/#gallery'],
              ['Pricing', '/#pricing'],
              ['How it works', '/#how-it-works'],
              ['Location', '/#location'],
              ['Contact', '/#contact'],
            ].map(([label, href]) => (
              <li key={label}>
                <Link href={href} className="text-white/60 transition hover:text-turf-bright">
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h4 className="text-xs font-bold uppercase tracking-[0.2em] text-white/40">Book</h4>
          <ul className="mt-4 space-y-2.5 text-sm">
            <li>
              <Link href="/booking" className="text-white/60 transition hover:text-turf-bright">
                Book a slot
              </Link>
            </li>
            <li>
              <Link href="/status" className="text-white/60 transition hover:text-turf-bright">
                Track booking
              </Link>
            </li>
            <li>
              <a
                href={`https://wa.me/91${b.phone_raw}?text=${encodeURIComponent('Hi Gully Turf! I want to book a slot.')}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-white/60 transition hover:text-turf-bright"
              >
                Book on WhatsApp
              </a>
            </li>
            <li>
              <Link href="/admin/login" className="text-white/40 transition hover:text-turf-bright">
                Admin login
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <h4 className="text-xs font-bold uppercase tracking-[0.2em] text-white/40">Ground hours</h4>
          <ul className="mt-4 space-y-3 text-sm text-white/60">
            <li className="flex items-start gap-2.5">
              <Clock3 className="mt-0.5 h-4 w-4 shrink-0 text-turf-bright" />
              <span>
                Morning {formatTime12(t.morning_start)} – {formatTime12(t.morning_end)}
                <br />
                Night {formatTime12(t.night_start)} –{' '}
                {t.night_end === '00:00' ? '12:00 AM' : formatTime12(t.night_end)}
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-turf-bright" />
              <span>
                {b.address_line1}, {b.address_line2} – {b.pincode}
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-turf-bright" />
              <span>Owner-verified bookings on WhatsApp</span>
            </li>
          </ul>
        </div>
      </div>
      <div className="border-t border-turf-line/70 py-5 text-center text-xs text-white/35">
        © {new Date().getFullYear()} {b.name}. All rights reserved.
      </div>
    </footer>
  );
}
