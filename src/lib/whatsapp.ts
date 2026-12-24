// ============================================================================
// GULLY TURF GKL - WhatsApp Business Cloud API integration
// Provider abstraction:
//   meta  -> real Meta Cloud API calls (graph.facebook.com)
//   local -> records every message in whatsapp_messages with status "simulated"
//            and exposes them in the admin WhatsApp console so the complete
//            workflow can be tested without credentials.
// ============================================================================
import { getDb } from './db';
import { config } from './config';
import { getSettings, getWhatsappRuntime } from './settings';
import { E } from './emoji';
import type { Booking, WhatsAppMessage } from './types';
import {
  formatDateLabel,
  formatTime12,
  nowIso,
  normalizeWhatsappNumber,
  uid,
} from './utils';

export const WA_STATUS = {
  owner_notification: 'owner_notification',
  customer_confirmation: 'customer_confirmation',
  customer_rejection: 'customer_rejection',
  customer_expiry: 'customer_expiry',
  owner_ack: 'owner_ack',
  custom: 'custom',
  command_reply: 'command_reply',
} as const;

// ------------------------------------------------------------ message text ---

export function buildOwnerNotification(b: Booking): string {
  const lines = [
    `${E.cricket} NEW GULLY TURF BOOKING REQUEST`,
    '',
    `Booking ID: ${b.id}`,
    `Customer Name: ${b.customer_name}`,
    `Mobile Number: +91 ${b.customer_mobile}`,
    `Date: ${formatDateLabel(b.booking_date)}`,
    `Starting Time: ${formatTime12(b.start_time)}`,
    `Ending Time: ${formatTime12(b.end_time)}`,
    'Duration: 1 Hour',
    `Session: ${b.session === 'MORNING' ? 'Morning' : 'Night'}`,
    `Amount: ₹${b.amount}`,
    `Payment Method: ${b.payment_method === 'online' ? 'Pay Online' : 'Pay at Turf'}`,
    'Status: PENDING APPROVAL.',
    '',
    'Please confirm or reject this booking.',
    '',
    `Reply DONE ${b.id} to approve.`,
    `Reply REJECT ${b.id} to reject.`,
  ];
  return lines.join('\n');
}

export function buildCustomerConfirmation(b: Booking): string {
  const lines = [
    `${E.party} GULLY TURF GKL – BOOKING CONFIRMED!`,
    '',
    `Hello ${b.customer_name}! ${E.wave}`,
    '',
    'Great news! Your cricket turf booking has been successfully confirmed. ' + E.cricket,
    '',
    `${E.clipboard} YOUR BOOKING DETAILS`,
    '',
    `Booking ID: ${b.id}`,
    `Customer Name: ${b.customer_name}`,
    '',
    `${E.calendar} Booking Date: ${formatDateLabel(b.booking_date)}`,
    `${E.alarm} Starting Time: ${formatTime12(b.start_time)}`,
    `${E.alarm} Ending Time: ${formatTime12(b.end_time)}`,
    `${E.hourglass} Duration: 1 Hour`,
    `${E.sun} Session: ${b.session === 'MORNING' ? 'Morning' : 'Night'}`,
    `${E.money} Total Amount: ₹${b.amount}`,
    `${E.card} Payment Status: ${
      b.payment_status === 'PAID'
        ? 'Paid online'
        : b.payment_status === 'REFUNDED'
          ? 'Refunded'
          : b.payment_method === 'online'
            ? 'Online payment pending'
            : 'Pay at Turf'
    }`,
    '',
    `${E.pin} Location:`,
    '',
    'Gully Turf GKL',
    'Opposite G. H Function Hall,',
    'Hyderabad Road,',
    'Gurmitkal – 585214.',
    '',
    `${E.check} YOUR TURF SLOT IS OFFICIALLY CONFIRMED!`,
    '',
    'Please arrive 5–10 minutes before your booking time.',
    '',
    `Thank you for choosing Gully Turf GKL! ${E.cricket}`,
    '',
    'See you on the ground!',
  ];
  return lines.join('\n');
}

export function buildCustomerRejection(b: Booking, reason: string | null): string {
  const lines = [
    `${E.cross} GULLY TURF GKL – BOOKING UPDATE`,
    '',
    `Hello ${b.customer_name},`,
    '',
    `We are sorry, your booking request ${b.id} for ${formatDateLabel(b.booking_date)}, ${formatTime12(b.start_time)} – ${formatTime12(b.end_time)} could not be confirmed.`,
    reason ? `\nReason: ${reason}` : '',
    '',
    'The slot has been released. You are welcome to book another slot.',
    '',
    'Questions? Call / WhatsApp us on +91 93533 97622.',
    '',
    '– Gully Turf GKL',
  ];
  return lines.filter(Boolean).join('\n');
}

export function buildExpiryNotice(b: Booking): string {
  const lines = [
    `${E.hourglass} GULLY TURF GKL – BOOKING REQUEST EXPIRED`,
    '',
    `Hello ${b.customer_name},`,
    '',
    `Your booking request ${b.id} (${formatDateLabel(b.booking_date)}, ${formatTime12(b.start_time)}) expired because it was not confirmed within the approval window. The slot has been released.`,
    '',
    'Please book again to secure your slot.',
    '',
    '– Gully Turf GKL',
  ];
  return lines.join('\n');
}

export function buildOwnerAck(b: Booking, action: 'APPROVED' | 'REJECTED'): string {
  return action === 'APPROVED'
    ? `${E.check} Booking ${b.id} CONFIRMED. Slot ${formatTime12(b.start_time)} – ${formatTime12(b.end_time)} on ${formatDateLabel(b.booking_date)} is reserved. Customer has been notified on WhatsApp.`
    : `${E.prohibited} Booking ${b.id} REJECTED. The slot has been released. Customer has been notified.`;
}

export function buildHelpMessage(): string {
  const lines = [
    `${E.cricket} GULLY TURF GKL – OWNER COMMANDS`,
    '',
    'DONE <BOOKING_ID>     Approve a booking',
    'REJECT <BOOKING_ID>   Reject a booking',
    'STATUS <BOOKING_ID>   Check booking status',
    'HELP                  Show this menu',
    '',
    'Example: DONE GKL1001',
    '',
    'Only commands from the registered owner number are accepted.',
  ];
  return lines.join('\n');
}

export function buildInvalidCommandMessage(): string {
  const lines = [
    `${E.warning} INVALID COMMAND`,
    '',
    'Please reply in this format:',
    '',
    'DONE GKL1001      → approve the booking',
    'REJECT GKL1001    → reject the booking',
    'STATUS GKL1001    → check status',
    '',
    'A booking ID is always required.',
  ];
  return lines.join('\n');
}

export function buildPendingListMessage(bookings: Booking[]): string {
  const lines = [
    `${E.clipboard} PENDING BOOKING REQUESTS`,
    '',
    ...bookings.map(
      (b) =>
        `${b.id} • ${b.customer_name} • ${formatDateLabel(b.booking_date)} • ${formatTime12(b.start_time)} • ₹${b.amount}`,
    ),
    '',
    'Reply with a specific Booking ID, e.g. DONE GKL1001',
  ];
  return lines.join('\n');
}

// ------------------------------------------------------------- persistence ---

export interface SendInput {
  bookingId?: string | null;
  to: string;
  type: string;
  body: string;
  direction?: 'outbound' | 'inbound';
}

export async function recordMessage(input: SendInput): Promise<WhatsAppMessage> {
  const db = await getDb();
  const id = uid('wa_');
  const now = nowIso();
  await db.run(
    `INSERT INTO whatsapp_messages
       (id, booking_id, direction, recipient, message_type, body, status, provider, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?)`,
    [
      id,
      input.bookingId ?? null,
      input.direction ?? 'outbound',
      input.to,
      input.type,
      input.body,
      (await getWhatsappRuntime()).mode,
      now,
    ],
  );
  const row = await db.get<WhatsAppMessage>('SELECT * FROM whatsapp_messages WHERE id = ?', [id]);
  return row!;
}

export async function deliverMessage(message: WhatsAppMessage): Promise<WhatsAppMessage> {
  const db = await getDb();
  const wa = await getWhatsappRuntime();
  if (wa.mode === 'local') {
    await db.run(
      `UPDATE whatsapp_messages SET status = 'simulated', sent_at = ? WHERE id = ?`,
      [nowIso(), message.id],
    );
    const row = await db.get<WhatsAppMessage>('SELECT * FROM whatsapp_messages WHERE id = ?', [
      message.id,
    ]);
    return row!;
  }

  try {
    const url = `https://graph.facebook.com/${wa.apiVersion}/${wa.phoneNumberId}/messages`;
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${wa.accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: message.recipient,
        type: 'text',
        text: { preview_url: false, body: message.body },
      }),
      signal: AbortSignal.timeout(15_000),
    });
    const data = (await res.json().catch(() => ({}))) as {
      error?: { message?: string };
      messages?: Array<{ id?: string }>;
    };
    if (!res.ok) {
      throw new Error(data.error?.message || `Meta API error ${res.status}`);
    }
    await db.run(
      `UPDATE whatsapp_messages
          SET status = 'sent', sent_at = ?, provider_message_id = ?, provider = 'meta'
        WHERE id = ?`,
      [nowIso(), data.messages?.[0]?.id ?? null, message.id],
    );
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    await db.run(
      `UPDATE whatsapp_messages SET status = 'failed', error = ?, provider = 'meta' WHERE id = ?`,
      [reason === 'fetch failed' ? 'Could not reach the Meta API (network error).' : reason, message.id],
    );
  }
  const row = await db.get<WhatsAppMessage>('SELECT * FROM whatsapp_messages WHERE id = ?', [
    message.id,
  ]);
  return row!;
}

export async function sendMessage(input: SendInput): Promise<WhatsAppMessage> {
  const message = await recordMessage(input);
  return deliverMessage(message);
}

export async function resendMessage(id: string): Promise<WhatsAppMessage | null> {
  const db = await getDb();
  const original = await db.get<WhatsAppMessage>('SELECT * FROM whatsapp_messages WHERE id = ?', [id]);
  if (!original) return null;
  return sendMessage({
    bookingId: original.booking_id,
    to: original.recipient,
    type: original.message_type,
    body: original.body,
    direction: original.direction,
  });
}

export async function sendOwnerNotification(b: Booking): Promise<WhatsAppMessage | null> {
  const settings = await getSettings();
  if (!settings.notifications.owner_notification_enabled) return null;
  const owner = normalizeWhatsappNumber(settings.owner.whatsapp_number);
  if (!owner) return null;
  return sendMessage({
    bookingId: b.id,
    to: owner,
    type: WA_STATUS.owner_notification,
    body: buildOwnerNotification(b),
  });
}

export async function hasCustomerConfirmation(b: Booking): Promise<boolean> {
  const db = await getDb();
  const row = await db.get<{ id: string }>(
    `SELECT id FROM whatsapp_messages
      WHERE booking_id = ? AND message_type = ? AND status IN ('sent','delivered','simulated')`,
    [b.id, WA_STATUS.customer_confirmation],
  );
  return Boolean(row);
}

export async function sendCustomerConfirmation(
  b: Booking,
  options: { force?: boolean } = {},
): Promise<WhatsAppMessage | null> {
  const settings = await getSettings();
  if (!settings.notifications.customer_confirmation_enabled) return null;
  if (!options.force && (await hasCustomerConfirmation(b))) return null;
  return sendMessage({
    bookingId: b.id,
    to: normalizeWhatsappNumber(b.customer_mobile),
    type: WA_STATUS.customer_confirmation,
    body: buildCustomerConfirmation(b),
  });
}

export async function sendCustomerRejection(
  b: Booking,
  reason: string | null,
): Promise<WhatsAppMessage | null> {
  const settings = await getSettings();
  if (!settings.notifications.customer_rejection_enabled) return null;
  return sendMessage({
    bookingId: b.id,
    to: normalizeWhatsappNumber(b.customer_mobile),
    type: WA_STATUS.customer_rejection,
    body: buildCustomerRejection(b, reason),
  });
}

export async function sendExpiryNotice(b: Booking): Promise<WhatsAppMessage | null> {
  const settings = await getSettings();
  if (!settings.notifications.expiry_notification_enabled) return null;
  return sendMessage({
    bookingId: b.id,
    to: normalizeWhatsappNumber(b.customer_mobile),
    type: WA_STATUS.customer_expiry,
    body: buildExpiryNotice(b),
  });
}

export async function sendOwnerAck(
  b: Booking,
  action: 'APPROVED' | 'REJECTED',
): Promise<WhatsAppMessage | null> {
  const settings = await getSettings();
  const owner = normalizeWhatsappNumber(settings.owner.whatsapp_number);
  if (!owner) return null;
  return sendMessage({
    bookingId: b.id,
    to: owner,
    type: WA_STATUS.owner_ack,
    body: buildOwnerAck(b, action),
  });
}

// ------------------------------------------------------- owner commands ------

export interface OwnerCommandResult {
  handled: boolean;
  reply: string;
  bookingId?: string;
  action?: 'APPROVED' | 'REJECTED' | 'STATUS' | 'HELP';
  duplicate?: boolean;
  unauthorized?: boolean;
}

function parseCommand(raw: string): { command: string; arg: string | null; reason: string | null } {
  const text = raw.trim().replace(/\s+/g, ' ');
  const upper = text.toUpperCase();
  const idMatch = upper.match(/GKL\s?(\d{3,6})/) || upper.match(/\b(GKL\w+)\b/);
  const bookingId = idMatch ? 'GKL' + (idMatch[1] || '').replace(/^GKL/i, '') : null;

  const parts = upper.split(' ');
  const command = parts[0]?.replace(/[^A-Z]/g, '') ?? '';
  const rest = text.slice(parts[0]?.length ?? 0).trim();
  const reason =
    command === 'REJECT' || command === 'CANCEL'
      ? rest.replace(/^GKL\s?\d+\s*/i, '')
      : null;
  return { command, arg: bookingId, reason: reason || null };
}

async function getBookingById(id: string): Promise<Booking | null> {
  const db = await getDb();
  const row = await db.get<Booking>('SELECT * FROM bookings WHERE id = ?', [id.toUpperCase()]);
  return row ?? null;
}

export async function handleOwnerMessage(
  fromRaw: string,
  rawText: string,
): Promise<OwnerCommandResult> {
  const db = await getDb();
  const settings = await getSettings();
  const from = normalizeWhatsappNumber(fromRaw);
  const owner = normalizeWhatsappNumber(settings.owner.whatsapp_number);
  const text = (rawText || '').trim();

  await db.run(
    `INSERT INTO whatsapp_messages
       (id, booking_id, direction, recipient, message_type, body, status, provider, created_at)
     VALUES (?, NULL, 'inbound', ?, 'owner_command', ?, 'simulated', ?, ?)`,
    [uid('wa_'), from, text, (await getWhatsappRuntime()).mode, nowIso()],
  );

  if (!from || from !== owner) {
    await db.run(
      `UPDATE whatsapp_messages SET error = 'Unauthorized sender' WHERE id = (SELECT MAX(id) FROM whatsapp_messages)`,
    );
    return {
      handled: false,
      unauthorized: true,
      reply: `${E.noEntry} This number is not authorised to manage Gully Turf bookings.`,
    };
  }

  if (!text) {
    return { handled: true, action: 'HELP', reply: buildHelpMessage() };
  }

  const { command, arg, reason } = parseCommand(text);

  if (command === 'HELP' || command === 'START' || command === 'COMMANDS' || command === 'MENU') {
    return { handled: true, action: 'HELP', reply: buildHelpMessage() };
  }

  if (!arg) {
    const pending = await db.all<Booking>(
      `SELECT * FROM bookings WHERE status = 'PENDING' ORDER BY created_at ASC LIMIT 20`,
    );
    const isApproveCmd =
      command === 'DONE' || command === 'APPROVE' || command === 'CONFIRM' || command === 'YES';
    // Spec: a bare DONE confirms the booking when exactly one request is
    // pending; with multiple requests the owner must disambiguate.
    if (isApproveCmd && pending.length === 1) {
      const { approveBooking } = await import('./bookings');
      const only = pending[0];
      const result = await approveBooking(only.id, 'owner_whatsapp', from);
      if (result.reason === 'already_confirmed') {
        return {
          handled: true,
          action: 'STATUS',
          bookingId: only.id,
          duplicate: true,
          reply: `${E.info} Booking ${only.id} is already CONFIRMED. No changes made.`,
        };
      }
      if (!result.ok) {
        const message =
          result.reason === 'slot_taken'
            ? `${E.warning} Booking ${only.id} could not be confirmed because the slot is now taken by another booking.`
            : `${E.warning} Booking ${only.id} is ${only.status} and cannot be approved.`;
        return { handled: true, action: 'STATUS', bookingId: only.id, reply: message };
      }
      const fresh = result.booking!;
      await sendCustomerConfirmation(fresh);
      await sendOwnerAck(fresh, 'APPROVED');
      return {
        handled: true,
        action: 'APPROVED',
        bookingId: fresh.id,
        reply: buildOwnerAck(fresh, 'APPROVED'),
      };
    }
    return {
      handled: true,
      action: 'HELP',
      reply: pending.length
        ? buildPendingListMessage(pending)
        : 'No pending bookings right now.\n\n' + buildInvalidCommandMessage(),
    };
  }

  const booking = await getBookingById(arg);
  if (!booking) {
    return {
      handled: true,
      action: 'HELP',
      bookingId: arg,
      reply: `${E.warning} Booking ${arg} was not found. Check the ID and try again.\n\n${buildHelpMessage()}`,
    };
  }

  if (command === 'DONE' || command === 'APPROVE' || command === 'CONFIRM' || command === 'YES') {
    const { approveBooking } = await import('./bookings');
    const result = await approveBooking(booking.id, 'owner_whatsapp', from);
    if (result.reason === 'already_confirmed') {
      return {
        handled: true,
        action: 'STATUS',
        bookingId: booking.id,
        duplicate: true,
        reply: `${E.info} Booking ${booking.id} is already CONFIRMED. No changes made.`,
      };
    }
    if (!result.ok) {
      const message =
        result.reason === 'slot_taken'
          ? `${E.warning} Booking ${booking.id} could not be confirmed because the slot is now taken by another booking.`
          : `${E.warning} Booking ${booking.id} is ${booking.status} and cannot be approved.`;
      return { handled: true, action: 'STATUS', bookingId: booking.id, reply: message };
    }
    const fresh = result.booking!;
    await sendCustomerConfirmation(fresh);
    await sendOwnerAck(fresh, 'APPROVED');
    return {
      handled: true,
      action: 'APPROVED',
      bookingId: booking.id,
      reply: buildOwnerAck(fresh, 'APPROVED'),
    };
  }

  if (command === 'REJECT' || command === 'CANCEL' || command === 'NO') {
    const { rejectBooking } = await import('./bookings');
    const result = await rejectBooking(booking.id, 'owner_whatsapp', from, reason);
    if (result.reason === 'already_rejected') {
      return {
        handled: true,
        action: 'STATUS',
        bookingId: booking.id,
        duplicate: true,
        reply: `${E.info} Booking ${booking.id} is already REJECTED. No changes made.`,
      };
    }
    if (!result.ok) {
      return {
        handled: true,
        action: 'STATUS',
        bookingId: booking.id,
        reply: `${E.warning} Booking ${booking.id} is ${booking.status} and cannot be rejected.`,
      };
    }
    const fresh = result.booking!;
    await sendCustomerRejection(fresh, reason);
    await sendOwnerAck(fresh, 'REJECTED');
    return {
      handled: true,
      action: 'REJECTED',
      bookingId: booking.id,
      reply: buildOwnerAck(fresh, 'REJECTED'),
    };
  }

  if (command === 'STATUS' || command === 'INFO') {
    return {
      handled: true,
      action: 'STATUS',
      bookingId: booking.id,
      reply: [
        `${E.clipboard} BOOKING ${booking.id}`,
        '',
        `Customer: ${booking.customer_name}`,
        `Mobile: +91 ${booking.customer_mobile}`,
        `Date: ${formatDateLabel(booking.booking_date)}`,
        `Time: ${formatTime12(booking.start_time)} – ${formatTime12(booking.end_time)}`,
        `Amount: ₹${booking.amount}`,
        `Payment: ${booking.payment_method === 'online' ? 'Pay Online' : 'Pay at Turf'} (${booking.payment_status})`,
        `Status: ${booking.status}`,
      ].join('\n'),
    };
  }

  return {
    handled: true,
    action: 'HELP',
    bookingId: booking.id,
    reply: buildInvalidCommandMessage(),
  };
}

// ----------------------------------------------------------------- reads ---

export interface MessageFilters {
  search?: string;
  status?: string;
  type?: string;
  direction?: string;
  limit?: number;
}

export async function listMessages(filters: MessageFilters = {}) {
  const db = await getDb();
  const where: string[] = [];
  const params: unknown[] = [];
  if (filters.search) {
    where.push('(body LIKE ? OR recipient LIKE ? OR booking_id LIKE ?)');
    params.push(`%${filters.search}%`, `%${filters.search}%`, `%${filters.search.toUpperCase()}%`);
  }
  if (filters.status && filters.status !== 'ALL') {
    where.push('status = ?');
    params.push(filters.status);
  }
  if (filters.type && filters.type !== 'ALL') {
    where.push('message_type = ?');
    params.push(filters.type);
  }
  if (filters.direction && filters.direction !== 'ALL') {
    where.push('direction = ?');
    params.push(filters.direction);
  }
  const clause = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const limit = Math.min(500, Math.max(1, filters.limit ?? 100));
  return db.all<WhatsAppMessage>(
    `SELECT * FROM whatsapp_messages ${clause} ORDER BY created_at DESC LIMIT ?`,
    [...params, limit],
  );
}

export async function getMessagesForBooking(bookingId: string): Promise<WhatsAppMessage[]> {
  const db = await getDb();
  return db.all<WhatsAppMessage>(
    'SELECT * FROM whatsapp_messages WHERE booking_id = ? ORDER BY created_at ASC',
    [bookingId],
  );
}

export function buildWaLink(number: string, text: string): string {
  const digits = number.replace(/\D/g, '');
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}
