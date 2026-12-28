import type { WhatsAppQueue } from '../types/vokam';

export function parseQueueSnapshotForOwner(
  raw: string | null,
  expectedOwnerId?: string
): WhatsAppQueue | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as WhatsAppQueue;
    if (!parsed?.id || !Array.isArray(parsed.recipients)) return null;
    if (expectedOwnerId && parsed.teacherId !== expectedOwnerId) return null;
    return parsed;
  } catch {
    return null;
  }
}
