// Silent offline outbox for homework, projects, chat messages, and board snapshots.
// Items automatically sync when connectivity returns.

export interface OfflineOutboxItem {
  id: string;
  kind: 'chat' | 'board' | 'homework_submission' | 'project';
  payload: Record<string, unknown>;
  createdAtMs: number;
}

const OUTBOX_KEY = 'vokam_offline_outbox';

export function readOfflineOutbox(): OfflineOutboxItem[] {
  try {
    const raw = localStorage.getItem(OUTBOX_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as OfflineOutboxItem[]) : [];
  } catch {
    return [];
  }
}

export function enqueueOfflineItem(
  kind: OfflineOutboxItem['kind'],
  payload: Record<string, unknown>
): OfflineOutboxItem {
  const item: OfflineOutboxItem = {
    id: `off_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    kind,
    payload,
    createdAtMs: Date.now(),
  };
  const next = [...readOfflineOutbox().slice(-49), item];
  try {
    localStorage.setItem(OUTBOX_KEY, JSON.stringify(next));
  } catch {
    // ignore storage limits
  }
  return item;
}

export function removeOfflineItem(id: string): void {
  try {
    const next = readOfflineOutbox().filter((i) => i.id !== id);
    localStorage.setItem(OUTBOX_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
}
