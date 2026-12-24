// ============================================================================
// GULLY TURF GKL - Booking workflow orchestration
// Ties the database transitions to WhatsApp notifications.
// ============================================================================
import {
  approveBooking,
  cancelBooking,
  createBooking,
  rejectBooking,
  sweepExpiredBookings,
  type CreateBookingInput,
  type CreateBookingResult,
  type TransitionResult,
} from './bookings';
import {
  sendCustomerConfirmation,
  sendCustomerRejection,
  sendExpiryNotice,
  sendOwnerAck,
  sendOwnerNotification,
} from './whatsapp';
import type { Booking } from './types';

export async function createBookingWithNotification(
  input: CreateBookingInput,
): Promise<CreateBookingResult> {
  const result = await createBooking(input);
  if (result.ok) {
    try {
      await sendOwnerNotification(result.booking);
    } catch (err) {
      console.error('[workflow] owner notification failed', err);
    }
  }
  return result;
}

export async function approveAndNotify(
  id: string,
  actor: string,
  detail: string | null,
): Promise<TransitionResult> {
  const result = await approveBooking(id, actor, detail);
  if (result.ok && result.booking && result.reason !== 'already_confirmed') {
    try {
      await sendCustomerConfirmation(result.booking);
    } catch (err) {
      console.error('[workflow] customer confirmation failed', err);
    }
    try {
      await sendOwnerAck(result.booking, 'APPROVED');
    } catch (err) {
      console.error('[workflow] owner ack failed', err);
    }
  }
  return result;
}

export async function rejectAndNotify(
  id: string,
  actor: string,
  detail: string | null,
  reason: string | null,
): Promise<TransitionResult> {
  const result = await rejectBooking(id, actor, detail, reason);
  if (result.ok && result.booking && result.reason !== 'already_rejected') {
    try {
      await sendCustomerRejection(result.booking, reason);
    } catch (err) {
      console.error('[workflow] customer rejection notice failed', err);
    }
    try {
      await sendOwnerAck(result.booking, 'REJECTED');
    } catch (err) {
      console.error('[workflow] owner ack failed', err);
    }
  }
  return result;
}

export async function cancelAndNotify(
  id: string,
  actor: string,
  detail: string | null,
  reason: string | null,
): Promise<TransitionResult> {
  return cancelBooking(id, actor, detail, reason);
}

/** Expire stale pending requests and notify the affected customers. */
export async function sweepExpiredWithNotification(): Promise<Booking[]> {
  const expired = await sweepExpiredBookings();
  for (const booking of expired) {
    try {
      await sendExpiryNotice(booking);
    } catch (err) {
      console.error('[workflow] expiry notice failed', err);
    }
  }
  return expired;
}
