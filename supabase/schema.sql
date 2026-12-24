-- ============================================================================
-- GULLY TURF GKL - Production schema for Supabase PostgreSQL
-- Run this in the Supabase SQL editor (or via `supabase db push`).
-- The app applies the same schema automatically on first boot when
-- DATABASE_DRIVER=postgres and DATABASE_URL is set.
-- ============================================================================

create extension if not exists "uuid-ossp";

-- ------------------------------------------------------------- customers ---
create table if not exists public.customers (
  id          text primary key,
  name        text not null,
  mobile      text not null unique,
  email       text,
  created_at  text not null,
  updated_at  text not null
);

-- ------------------------------------------------------------ admin_users ---
create table if not exists public.admin_users (
  id            text primary key,
  username      text not null unique,
  email         text,
  password_hash text not null,
  name          text,
  role          text not null default 'admin',
  is_active     integer not null default 1,
  created_at    text not null,
  last_login_at text
);

-- --------------------------------------------------------------- bookings ---
create table if not exists public.bookings (
  id                 text primary key,
  customer_id        text references public.customers(id) on delete set null,
  customer_name      text not null,
  customer_mobile    text not null,
  customer_email     text,
  players            integer not null default 1,
  booking_date       text not null,
  start_time         text not null,
  end_time           text not null,
  duration_minutes   integer not null default 60,
  amount             integer not null,
  session            text not null default 'NIGHT',   -- MORNING | NIGHT
  confirmation_method text,                            -- WHATSAPP_DONE | ADMIN
  payment_method     text not null default 'turf',
  payment_status     text not null default 'PENDING',
  status             text not null default 'PENDING',
  confirmed_at text,
  decided_by         text,
  rejection_reason   text,
  expires_at         text,
  notes              text,
  created_at         text not null,
  updated_at         text not null
);

-- Database-level protection: no two active bookings can share one slot.
create unique index if not exists bookings_active_slot_uq
  on public.bookings (booking_date, start_time)
  where status in ('PENDING', 'CONFIRMED');

create index if not exists bookings_date_idx on public.bookings (booking_date);
create index if not exists bookings_status_idx on public.bookings (status);
create index if not exists bookings_mobile_idx on public.bookings (customer_mobile);
create index if not exists bookings_created_idx on public.bookings (created_at);

-- --------------------------------------------------------------- payments ---
create table if not exists public.payments (
  id          text primary key,
  booking_id  text not null references public.bookings(id) on delete cascade,
  provider    text not null default 'razorpay',
  order_id    text,
  payment_id  text,
  signature   text,
  amount      integer not null,
  currency    text not null default 'INR',
  method      text,
  status      text not null default 'PENDING',
  raw         jsonb,
  created_at  text not null,
  paid_at     text
);
create index if not exists payments_booking_idx on public.payments (booking_id);
create index if not exists payments_order_idx on public.payments (order_id);

-- -------------------------------------------------------- whatsapp_messages ---
create table if not exists public.whatsapp_messages (
  id                  text primary key,
  booking_id          text references public.bookings(id) on delete cascade,
  direction           text not null default 'outbound',
  recipient           text not null,
  message_type        text not null,
  body                text not null,
  status              text not null default 'pending',
  provider            text not null default 'local',
  provider_message_id text,
  error               text,
  created_at          text not null,
  sent_at             text
);
create index if not exists wa_booking_idx on public.whatsapp_messages (booking_id);
create index if not exists wa_status_idx on public.whatsapp_messages (status);

-- ----------------------------------------------------------- approval_logs ---
create table if not exists public.approval_logs (
  id           text primary key,
  booking_id   text not null,
  action       text not null,
  actor        text not null,
  actor_detail text,
  notes        text,
  created_at   text not null
);
create index if not exists approval_booking_idx on public.approval_logs (booking_id);
create index if not exists approval_created_idx on public.approval_logs (created_at);

-- ------------------------------------------------------------- time_slots ---
create table if not exists public.time_slots (
  id           text primary key,
  slot_date    text not null,
  start_time   text not null,
  end_time     text not null,
  is_blocked   integer not null default 0,
  block_reason text,
  source       text not null default 'auto',
  created_at   text not null,
  updated_at   text not null
);
create unique index if not exists time_slots_uq on public.time_slots (slot_date, start_time);
create index if not exists time_slots_date_idx on public.time_slots (slot_date);

-- ---------------------------------------------------------- turf_settings ---
create table if not exists public.turf_settings (
  key        text primary key,
  value      text,
  updated_at text not null,
  updated_by text
);

create table if not exists public.counters (
  key   text primary key,
  value integer not null
);

-- ------------------------------------------------- processed_webhook_events --
-- Idempotency: Meta retries webhook deliveries, so each message id is
-- recorded here and acted on exactly once.
create table if not exists public.processed_webhook_events (
  id         text primary key,
  channel    text not null default 'whatsapp',
  created_at text not null
);

-- --------------------------------------------------------- admin_sessions ---
create table if not exists public.admin_sessions (
  token        text primary key,
  admin_user_id text not null references public.admin_users(id) on delete cascade,
  expires_at   text not null,
  created_at   text not null,
  ip           text,
  user_agent   text
);
create index if not exists sessions_user_idx on public.admin_sessions (admin_user_id);

-- -------------------------------------------------------- password_resets ---
create table if not exists public.password_resets (
  token         text primary key,
  admin_user_id text not null references public.admin_users(id) on delete cascade,
  expires_at    text not null,
  used_at       text,
  created_at    text not null
);

-- ---------------------------------------------------- admin_activity_logs ---
create table if not exists public.admin_activity_logs (
  id           text primary key,
  admin_user_id text,
  action       text not null,
  details      text,
  ip           text,
  created_at   text not null
);
create index if not exists activity_created_idx on public.admin_activity_logs (created_at);

-- ============================================================================
-- ROW LEVEL SECURITY
-- The application talks to Postgres with the service role key, which bypasses
-- RLS. These policies protect the data if the anon / authenticated keys are
-- ever used directly (e.g. from a future mobile app).
-- ============================================================================

alter table public.customers enable row level security;
alter table public.admin_users enable row level security;
alter table public.bookings enable row level security;
alter table public.payments enable row level security;
alter table public.whatsapp_messages enable row level security;
alter table public.approval_logs enable row level security;
alter table public.time_slots enable row level security;
alter table public.turf_settings enable row level security;
alter table public.admin_sessions enable row level security;
alter table public.password_resets enable row level security;
alter table public.admin_activity_logs enable row level security;

-- Helper: is the caller an admin (checked against the admin_users table)?
create or replace function public.is_admin() returns boolean
language sql security definer stable as $$
  select exists (
    select 1 from public.admin_users
    where email = (auth.jwt() ->> 'email') and is_active = 1
  );
$$;

-- Slots are safe to read publicly (the customer site needs availability).
drop policy if exists "slots_read" on public.time_slots;
create policy "slots_read" on public.time_slots
  for select to anon, authenticated using (true);

drop policy if exists "slots_admin_write" on public.time_slots;
create policy "slots_admin_write" on public.time_slots
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Settings: public read of business data, admin-only writes.
drop policy if exists "settings_read" on public.turf_settings;
create policy "settings_read" on public.turf_settings
  for select to anon, authenticated using (true);

drop policy if exists "settings_admin_write" on public.turf_settings;
create policy "settings_admin_write" on public.turf_settings
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Everything else: admin only.
do $$
declare t text;
begin
  foreach t in array array[
    'customers','admin_users','bookings','payments','whatsapp_messages',
    'approval_logs','admin_sessions','password_resets','admin_activity_logs',
    'processed_webhook_events'
  ]
  loop
    execute format('drop policy if exists %I on public.%I', t || '_admin_all', t);
    execute format(
      'create policy %I on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())',
      t || '_admin_all', t
    );
  end loop;
end $$;

-- ============================================================ seed content ==
insert into public.counters (key, value) values ('booking_id', 1000)
on conflict (key) do nothing;

insert into public.turf_settings (key, value, updated_at, updated_by) values
  ('pricing',  '{"morning":350,"night":550}', now(), 'system'),
  ('timing',   '{"morning_start":"09:00","morning_end":"12:00","night_start":"12:00","night_end":"23:00","slot_duration_minutes":60,"slot_interval_minutes":60}', now(), 'system'),
  ('booking',  '{"max_days_ahead":30,"pending_expiry_minutes":20,"min_players":1,"max_players":22,"require_players":true,"allow_past_day_booking":false}', now(), 'system'),
  -- Owner number exactly as configured via OWNER_WHATSAPP_NUMBER (digits only).
  ('owner',    '{"whatsapp_number":"9353397622"}', now(), 'system'),
  ('business', '{"name":"GULLY TURF GKL","tagline":"Play. Practice. Perform.","phone":"+91 93533 97622","phone_raw":"919353397622","instagram":"gullyturf.gkl01","instagram_url":"https://instagram.com/gullyturf.gkl01","address_line1":"Opposite G. H Function Hall","address_line2":"Hyderabad Road, Gurmitkal","address_line3":"Karnataka","city":"Gurmitkal","pincode":"585214","maps_query":"G. H Function Hall, Hyderabad Road, Gurmitkal, Karnataka 585214","maps_embed_url":"https://www.google.com/maps?q=G.%20H%20Function%20Hall%2C%20Hyderabad%20Road%2C%20Gurmitkal%2C%20Karnataka%20585214&output=embed","email":"bookings@gullyturf.in"}', now(), 'system'),
  ('payment',  '{"online_enabled":true,"pay_at_turf_enabled":true,"currency":"INR","test_mode":true}', now(), 'system'),
  ('notifications','{"customer_confirmation_enabled":true,"customer_rejection_enabled":true,"owner_notification_enabled":true,"expiry_notification_enabled":true,"expiry_minutes_before":15}', now(), 'system')
on conflict (key) do nothing;
