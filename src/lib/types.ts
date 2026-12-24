// ============================================================================
// GULLY TURF GKL - Shared domain types
// ============================================================================

export type BookingStatus =
  | 'PENDING'
  | 'CONFIRMED'
  | 'REJECTED'
  | 'CANCELLED'
  | 'EXPIRED';

export type PaymentStatus = 'PENDING' | 'PAID' | 'FAILED' | 'REFUNDED';
export type PaymentMethod = 'online' | 'turf';
export type Session = 'MORNING' | 'NIGHT';
export type ConfirmationMethod = 'WHATSAPP_DONE' | 'ADMIN';
export type SlotSource = 'auto' | 'manual' | 'override';
export type MessageDirection = 'outbound' | 'inbound';
export type MessageStatus = 'pending' | 'sent' | 'delivered' | 'failed' | 'simulated';

export interface Booking {
  id: string;
  customer_id: string | null;
  customer_name: string;
  customer_mobile: string;
  customer_email: string | null;
  players: number;
  booking_date: string; // YYYY-MM-DD
  start_time: string; // HH:MM (24h)
  end_time: string; // HH:MM (24h)
  duration_minutes: number;
  amount: number; // INR
  session: Session;
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  status: BookingStatus;
  confirmed_at: string | null;
  decided_by: string | null;
  confirmation_method: ConfirmationMethod | null;
  rejection_reason: string | null;
  expires_at: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface Slot {
  id: string;
  slot_date: string;
  start_time: string;
  end_time: string;
  is_blocked: number;
  block_reason: string | null;
  source: SlotSource;
  created_at: string;
  updated_at: string;
}

export interface SlotAvailability extends Slot {
  available: boolean;
  reason: 'open' | 'blocked' | 'booked' | 'expired' | 'past';
  booking_id?: string | null;
  booking_status?: BookingStatus | null;
}

export interface Payment {
  id: string;
  booking_id: string;
  provider: string;
  order_id: string | null;
  payment_id: string | null;
  signature: string | null;
  amount: number;
  currency: string;
  method: string | null;
  status: string;
  raw: string | null;
  created_at: string;
  paid_at: string | null;
}

export interface WhatsAppMessage {
  id: string;
  booking_id: string | null;
  direction: MessageDirection;
  recipient: string;
  message_type: string;
  body: string;
  status: MessageStatus;
  provider: string;
  provider_message_id: string | null;
  error: string | null;
  created_at: string;
  sent_at: string | null;
}

export interface ApprovalLog {
  id: string;
  booking_id: string;
  action: string;
  actor: string;
  actor_detail: string | null;
  notes: string | null;
  created_at: string;
}

export interface AdminUser {
  id: string;
  username: string;
  email: string | null;
  password_hash: string;
  name: string | null;
  role: string;
  is_active: number;
  created_at: string;
  last_login_at: string | null;
}

export interface Customer {
  id: string;
  name: string;
  mobile: string;
  email: string | null;
  created_at: string;
  updated_at: string;
}

export interface BusinessInfo {
  name: string;
  tagline: string;
  phone: string;
  phone_raw: string;
  instagram: string;
  instagram_url: string;
  address_line1: string;
  address_line2: string;
  address_line3: string;
  city: string;
  pincode: string;
  maps_query: string;
  maps_embed_url: string;
  email: string;
}

export interface PricingSettings {
  morning: number;
  night: number;
}

export interface TimingSettings {
  morning_start: string;
  morning_end: string;
  night_start: string;
  night_end: string; // "00:00" means midnight (turf closes at 12 AM)
  slot_duration_minutes: number;
  slot_interval_minutes: number;
}

export interface BookingSettings {
  max_days_ahead: number;
  pending_expiry_minutes: number;
  min_players: number;
  max_players: number;
  require_players: boolean;
  allow_past_day_booking: boolean;
}

export interface PaymentSettings {
  online_enabled: boolean;
  pay_at_turf_enabled: boolean;
  currency: string;
  test_mode: boolean;
}

export interface NotificationSettings {
  customer_confirmation_enabled: boolean;
  customer_rejection_enabled: boolean;
  owner_notification_enabled: boolean;
  expiry_notification_enabled: boolean;
  expiry_minutes_before: number;
}

export interface Settings {
  pricing: PricingSettings;
  timing: TimingSettings;
  booking: BookingSettings;
  owner: { whatsapp_number: string };
  business: BusinessInfo;
  payment: PaymentSettings;
  notifications: NotificationSettings;
}

export interface AdminStats {
  total_bookings: number;
  todays_bookings: number;
  pending_bookings: number;
  confirmed_bookings: number;
  rejected_bookings: number;
  cancelled_bookings: number;
  expired_bookings: number;
  total_revenue: number;
  collected_revenue: number;
  pending_amount: number;
  player_count_today: number;
}

export interface DashboardData {
  stats: AdminStats;
  recent_bookings: Booking[];
  slots_today: SlotAvailability[];
  whatsapp_recent: WhatsAppMessage[];
  approval_recent: ApprovalLog[];
}
