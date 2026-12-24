import { z } from 'zod';
import { checkOrigin, error, json, parseJson, requireAdmin } from '@/lib/api';
import {
  addManualSlot,
  deleteSlot,
  getSlotsForDate,
  regenerateSlotsForDate,
  setSlotBlocked,
} from '@/lib/slots';
import { isValidYmd, isValidTime, todayYmd } from '@/lib/utils';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const auth = await requireAdmin();
  if ('response' in auth) return auth.response;
  const date = new URL(req.url).searchParams.get('date') || todayYmd();
  if (!isValidYmd(date)) return error('Invalid date.');
  const slots = await getSlotsForDate(date);
  return json({ ok: true, date, slots });
}

const schema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('block'), id: z.string().min(3), reason: z.string().max(200).optional() }),
  z.object({ action: z.literal('unblock'), id: z.string().min(3) }),
  z.object({
    action: z.literal('add'),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    start: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
    end: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  }),
  z.object({ action: z.literal('delete'), id: z.string().min(3) }),
  z.object({ action: z.literal('regenerate'), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }),
]);

export async function POST(req: Request) {
  const auth = await requireAdmin();
  if ('response' in auth) return auth.response;
  const originError = checkOrigin(req);
  if (originError) return originError;
  const body = await parseJson(req);
  if (!body) return error('Invalid request body.');
  const parsed = schema.safeParse(body);
  if (!parsed.success) return error(parsed.error.issues[0]?.message || 'Invalid slot action.');
  const data = parsed.data;

  switch (data.action) {
    case 'block': {
      const slot = await setSlotBlocked(data.id, true, data.reason ?? null);
      if (!slot) return error('Slot not found.', 404);
      return json({ ok: true, slot });
    }
    case 'unblock': {
      const slot = await setSlotBlocked(data.id, false);
      if (!slot) return error('Slot not found.', 404);
      return json({ ok: true, slot });
    }
    case 'add': {
      if (!isValidTime(data.start) || !isValidTime(data.end)) return error('Invalid time.');
      const result = await addManualSlot(data.date, data.start, data.end);
      if (!result.ok) return error(result.error || 'Could not add slot.', 409);
      return json({ ok: true, slot: result.slot });
    }
    case 'delete': {
      const result = await deleteSlot(data.id);
      if (!result.ok) return error(result.error || 'Could not delete slot.', 409);
      return json({ ok: true });
    }
    case 'regenerate': {
      await regenerateSlotsForDate(data.date);
      const slots = await getSlotsForDate(data.date);
      return json({ ok: true, slots });
    }
    default:
      return error('Unknown action.', 422);
  }
}
