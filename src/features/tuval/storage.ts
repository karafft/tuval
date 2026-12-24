import { readItem, writeItem } from '../depolama/safeStorage';
import { placedWidgetSchema, type PlacedWidget } from '../kutular/schema';

const FORMAT_VERSION = 1;

const storageKey = (userId: string) => `tuval:kutular:${userId}`;

function parseEntries(raw: string): unknown[] | null {
  try {
    const data: unknown = JSON.parse(raw);
    if (typeof data !== 'object' || data === null || !('v' in data) || !('widgets' in data)) return null;
    return data.v === FORMAT_VERSION && Array.isArray(data.widgets) ? data.widgets : null;
  } catch {
    return null;
  }
}

/** `dropped`: okunamayan kutu sayısı; kaydın tamamı okunamıyorsa 1. */
export function loadCanvas(userId: string): { widgets: PlacedWidget[]; dropped: number } {
  const key = storageKey(userId);
  const raw = readItem(key);
  if (raw === null) return { widgets: [], dropped: 0 };

  const entries = parseEntries(raw);
  const widgets = (entries ?? []).flatMap((entry) => {
    const parsed = placedWidgetSchema.safeParse(entry);
    return parsed.success ? [parsed.data] : [];
  });
  const dropped = entries ? entries.length - widgets.length : 1;

  // Sonraki kayıt bozuk verinin üzerine yazacağı için ham hâli saklanır.
  if (dropped > 0) writeItem(`${key}:yedek`, raw);
  return { widgets, dropped };
}

export function saveCanvas(userId: string, widgets: readonly PlacedWidget[]): boolean {
  return writeItem(storageKey(userId), JSON.stringify({ v: FORMAT_VERSION, widgets }));
}
