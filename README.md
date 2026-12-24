# GULLY TURF GKL — Cricket Turf Booking Platform

A production-ready booking platform for **GULLY TURF GKL** (Opposite G. H Function Hall,
Hyderabad Road, Gurmitkal – 585214). Customers book exact **1-hour** cricket slots online,
the owner approves them on **WhatsApp** with `DONE`/`REJECT`, and the customer receives an
automatic **WhatsApp confirmation** with the exact date, start time and end time.

---

## 1. Feature summary

**Customer site**
- Premium dark/green cricket design, mobile-first, animated (Framer Motion).
- Sections: Home, About, Turf Gallery, Pricing, Book Your Slot, How It Works, Location, Contact, Reviews.
- Live slot availability per date (morning ₹350/hr, night ₹550/hr — configurable).
- Multi-step booking wizard: date → slot → details → payment → summary → Booking ID.
- Payment options: **Pay Online (Razorpay)** or **Pay at Turf**.
- Booking tracking page (Booking ID + mobile) with status, history and printable receipt.
- Customer booking history lookup by mobile number.
- WhatsApp click-to-chat, Instagram, Google Maps embed, contact form.

**Booking engine**
- Slots are always exactly **1 hour**; end time is calculated automatically (start + 1 hour).
- Amount is calculated from the selected start time (morning/night rates).
- Pending requests expire automatically (default 20 minutes) and the slot is released.
- **Database-level protection** against double booking: a partial unique index on
  `(booking_date, start_time)` where status is `PENDING`/`CONFIRMED`, plus a transactional
  overlap check.
- Automatic Booking IDs (`GKL1001`, `GKL1002`, …).
- Owner-configurable morning/night windows, slot interval, prices, booking horizon.

**WhatsApp automation**
- Owner notification on every new request, with the exact message format from the brief.
- Owner approves/rejects by replying `DONE GKL1001` / `REJECT GKL1001` (also `APPROVE`,
  `CONFIRM`, `CANCEL`, `STATUS`, `HELP`).
- Webhook signature verification (`X-Hub-Signature-256`) and strict owner-number verification.
- Duplicate approvals are rejected; every decision is written to `approval_logs`.
- Automatic customer confirmation sent **once** after approval (admin can force-resend).
- Customer rejection and expiry notices.
- Admin WhatsApp console: message log, delivery status, resend failed messages, custom
  messages, owner-command simulator, owner-number change with verification code.

**Admin dashboard** (`/admin`)
- Secure login (bcrypt password hashes, HTTP-only sessions, rate-limited, CSRF/origin checks).
- Forgot-password flow (email via Resend when configured, local-mode link otherwise).
- Overview stats: total/today/pending/confirmed/rejected/cancelled, revenue, collections.
- Booking management: search (name/mobile/ID), filter by status/date, detail panel,
  approve/reject/cancel/edit, manual booking creation, resend messages, refund.
- Slot management: day view, block/unblock, add/delete slots, rebuild slots.
- Payments: orders, captures, failures, refunds, test/live modes.
- Reports: daily/monthly revenue, status & payment mix, CSV export.
- Customers database, activity log, database backup, settings (pricing, timings, notifications,
  business info, payment toggles, password change).

---

## 2. Tech stack

| Layer     | Choice |
|-----------|--------|
| Frontend  | Next.js 14 (App Router) + React 18 + Tailwind CSS + Framer Motion |
| Backend   | Next.js Route Handlers (Node.js) |
| Database  | SQLite (local, zero-config, `node:sqlite`) **or** Supabase/PostgreSQL |
| Auth      | Custom admin auth (bcrypt + DB sessions) — no credentials in the frontend |
| WhatsApp  | Meta WhatsApp Business Cloud API (with a local simulation mode) |
| Payments  | Razorpay (server-side signature verification + webhooks, test mode fallback) |

---

## 3. Quick start (local, no API keys required)

```bash
npm install
npm run dev          # http://localhost:3000
```

The app boots in **local mode**: SQLite database at `data/gullyturf.db`, WhatsApp messages
recorded in the database (visible in the admin WhatsApp tab), and Razorpay replaced by a
clearly-labelled **test mode** that still verifies every payment server-side.

**Default admin login**

```
username: admin
password: GullyTurf@2024
```

Change this immediately from **Settings → Change password**.

Login works on any host the app is opened from (`localhost`, `127.0.0.1`, a LAN address or a
preview URL) — the session cookie is only marked `Secure` when the page itself was served over
HTTPS. Requests from a *different* origin are rejected with `Invalid request origin.`, so make
sure the browser address bar matches the origin the API is called from.

**Test the full workflow without credentials**

1. Book a slot on `/booking` (choose *Pay at Turf* for the simplest path).
2. Sign in at `/admin` → **WhatsApp** tab → *Owner command simulator*.
3. Send `DONE GKL1001` from `9353397662`. The booking becomes **CONFIRMED**, the customer
   confirmation appears in the message log, and the status page shows the confirmed slot.
4. Try `REJECT GKL1002`, `STATUS GKL1001`, an unknown ID, a command without an ID, and a
   command from a different number — each is handled safely.

---

## 4. Configuration

Copy `.env.example` to `.env.local` and fill in only what you need. Everything is optional:
the app runs fully without keys.

| Variable | Purpose |
|---|---|
| `APP_URL` | Public URL, used for links and origin checks |
| `SESSION_SECRET` | Signs/identifies admin sessions — **set a long random value in production** |
| `DATABASE_DRIVER` | `sqlite` (default) or `postgres` |
| `DATABASE_PATH` | SQLite file location |
| `DATABASE_URL` | PostgreSQL/Supabase connection string |
| `WHATSAPP_PROVIDER` | `auto` (default), `meta`, or `local` |
| `WHATSAPP_ACCESS_TOKEN` | Meta Cloud API token |
| `WHATSAPP_PHONE_NUMBER_ID` | Meta phone number ID |
| `WHATSAPP_APP_SECRET` | Used to verify `X-Hub-Signature-256` |
| `WHATSAPP_VERIFY_TOKEN` | Webhook `hub.verify_token` |
| `OWNER_WHATSAPP_NUMBER` | Authorised owner number (digits only, default `9353397662`). 10-digit Indian numbers are converted to `+91…` automatically for sending and matching. |
| `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` | Razorpay keys |
| `RAZORPAY_WEBHOOK_SECRET` | Verifies incoming Razorpay webhooks |
| `RESEND_API_KEY` | Optional transactional email (password resets) |
| `ADMIN_BOOTSTRAP_USERNAME` / `ADMIN_BOOTSTRAP_PASSWORD` | First-run admin seed |

### WhatsApp Business Cloud API setup
1. Create a Meta Business app, add the **WhatsApp** product, and use the phone number.
2. Copy the **access token** and **phone number ID** into `.env.local`.
3. In the Meta app → WhatsApp → Configuration, set the callback URL to
   `https://your-domain/api/whatsapp/webhook` and the verify token to `WHATSAPP_VERIFY_TOKEN`.
4. Subscribe to the `messages` webhook field.
5. Set `WHATSAPP_PROVIDER=meta`.
6. The owner replies `DONE GKL1001` / `REJECT GKL1001` to the business number; the webhook
   verifies the signature and the sender number before changing anything.

**You do not need to edit `.env.local` for WhatsApp.** Sign in at `/admin`, open the
**WhatsApp** tab and use the **WhatsApp connection** panel: paste the access token, phone
number ID and app secret, then **Save credentials** → **Verify connection** → **Send test to
owner**. The values are stored in the database and override the environment variables. Until
the credentials are saved the app runs in local simulation mode, which records every message
in the **Message log** so the full workflow can be rehearsed without sending anything.

> Real WhatsApp delivery requires a Meta Business app with a verified phone number. The
> sandbox used for development cannot reach `graph.facebook.com`, so **Verify connection**
> reports a network error there; on a normal host it returns the live number and quality
> rating.

### Razorpay setup
1. Create a Razorpay account → Settings → API keys → copy key ID/secret.
2. Set `RAZORPAY_WEBHOOK_SECRET` and point the webhook at
   `https://your-domain/api/payments/webhook` (events: `payment.captured`, `payment.failed`,
   `refund.processed`).
3. Payments are only marked **PAID** after server-side signature verification or a signed
   webhook — never from the frontend response alone.

### Supabase PostgreSQL setup
1. Create a Supabase project and run `supabase/schema.sql` in the SQL editor.
2. Set `DATABASE_DRIVER=postgres` and `DATABASE_URL=postgresql://…`.
3. The app applies the schema automatically on first boot if it is missing.
4. Row Level Security is enabled; the app uses the service role key, and the included
   policies restrict direct anon/authenticated access to admins only.

---

## 5. Deployment

- **Vercel**: import the repo, set the environment variables, deploy. No extra config needed.
- **Docker/Node host**: `npm run build && npm run start` (Node 22+ required).
- **Hero video**: drop a compressed `turf.mp4` into `public/videos/` and the home hero
  automatically loops it; without the file the hero uses the floodlit turf photo.
- **Ground hours**: the turf closes at **12:00 AM (midnight)** — the last night slot starts at
  11:00 PM and ends at 12:00 AM. Change `night_end` in **Settings → Operating hours** if you
  want a different closing time. Slot duration is fixed at exactly 1 hour.
- **Backups**: SQLite deployments can trigger a backup from the admin API
  (`POST /api/admin/backup`, admin session required) — files land in `data/backups/`.
  PostgreSQL deployments should schedule `pg_dump "$DATABASE_URL" > backup.sql`.
- **Backups/scheduling note**: pending-request expiry runs lazily whenever slots are fetched
  and from the admin dashboard. For a dedicated cron, call `POST /api/admin/messages`
  with `{ "action": "sweep" }` once a minute using an admin session.

---

## 6. Security checklist implemented

- Admin credentials are never shipped to the browser; passwords are bcrypt-hashed.
- HTTP-only, same-site session cookies; sessions stored server-side and revocable.
- Origin/CSRF checks on state-changing endpoints; per-IP rate limiting.
- Zod input validation on all public endpoints.
- WhatsApp webhook HMAC signature verification + owner-number allow-list.
- Booking ID matched against the database; commands without an ID list pending bookings and
  require a specific ID.
- Idempotent approval (duplicate `DONE` is ignored) and full approval history.
- Payment verification server-side only; test mode still uses a server-signed token.
- Partial unique index prevents double booking at the database level.
- Customer data (mobile/email) only visible to authenticated admins; status lookup requires
  both Booking ID and registered mobile.

---

## 7. Verification checklist (acceptance test)

```
1. Customer books a slot                → booking row PENDING, Booking ID GKL####
2. Owner number receives notification   → whatsapp_messages row owner_notification
3. Owner replies DONE GKL####            → status CONFIRMED, slot reserved, approval log
4. Customer receives confirmation       → date, start, end (+1 hour), amount, location
5. Owner replies REJECT GKL####          → status REJECTED, slot released, customer notified
6. Duplicate booking of same slot       → rejected (409) by the unique index
7. Pending request left unapproved      → EXPIRED after the window, slot released
8. Online payment                       → PAID only after server-side verification
9. Wrong sender / bad command           → ignored or instructed, nothing changes
10. Page opened before a restart/DB reset → the same slot id still resolves
```

### Slot identity (important)

Slot ids are **deterministic**: `slot_YYYYMMDD_HHMM` (e.g. `slot_20261225_0700`).
They do not change across restarts, deploys or database resets, so a customer
who loaded the slot list a minute ago can always complete the booking. Existing
databases created with older random ids are migrated automatically on startup,
and `createBooking` also falls back to matching on `(booking_date, start_time)`
if an id is ever unknown.

---

## 8. Project structure

```
src/
  app/
    page.tsx                 # customer home
    booking/                 # booking wizard
    status/                  # booking tracking + history
    receipt/[id]/            # printable receipt
    admin/                   # login, forgot, reset, dashboard
    api/                     # bookings, slots, payments, whatsapp webhook, auth, admin
  components/
    site/                    # navbar, hero, sections, footer
    booking/                 # wizard, payment modal, status lookup
    admin/                   # dashboard tabs and shell
  lib/
    db/                      # dual-dialect (SQLite/Postgres) layer + schema
    bookings.ts              # booking domain logic
    slots.ts                 # slot generation + availability
    whatsapp.ts              # Meta Cloud API + message templates + owner commands
    payments.ts              # Razorpay integration
    auth.ts                  # sessions, password reset, activity log
    workflow.ts              # booking → notifications orchestration
supabase/schema.sql          # production DDL + RLS policies
```
