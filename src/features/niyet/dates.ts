import { NUMBER, toNumber, word } from './text';

export interface ParsedDate {
  /** Takvimde olmayan tarihte (31 Şubat) `null`. */
  target: string | null;
  /** Başlıktan çıkarılacak ifadeler. */
  patterns: RegExp[];
}

const MONTHS = [
  'oca[kğ]', 'şubat', 'mart', 'nisan', 'mayıs', 'haziran', 'temmuz', 'ağustos', 'eylül', 'ekim', 'kasım', 'aral[ıi][kğ]',
];
const SUFFIX = "(?:'?\\p{L}+)?";

const NAMED_DATE = word(`(\\d{1,2}) (${MONTHS.join('|')})${SUFFIX}(?: (\\d{4})${SUFFIX})?`);
const NUMERIC_DATE = word(`(\\d{1,2})[./](\\d{1,2})[./](\\d{4})${SUFFIX}`);
const OFFSET = word(`(${NUMBER}) (gün|hafta|ay|yıl|sene) (?:sonra(?:ya|sı(?:na)?)?|kaldı|var)`);
const NEW_YEAR = word(`(?:yılbaşı|yeni yıl)${SUFFIX}`);
const NEXT_WEEK = word('haftaya');
const DAY_AFTER = word(`(?:öbür|ertesi) gün${SUFFIX}`);
const TOMORROW = word(`yarın${SUFFIX}`);
const TODAY = word(`bugün${SUFFIX}`);
const TIME = word(`(?:saat (\\d{1,2})(?:[:.](\\d{2}))?|(\\d{1,2}):(\\d{2}))${SUFFIX}`);

interface Day {
  year: number;
  month: number;
  day: number;
}

const toDay = (date: Date): Day => ({ year: date.getFullYear(), month: date.getMonth() + 1, day: date.getDate() });
const calendar = ({ year, month, day }: Day) => new Date(year, month - 1, day);

function exists(value: Day): boolean {
  const date = calendar(value);
  return date.getMonth() === value.month - 1 && date.getDate() === value.day;
}

/** Yıl söylenmediyse bugünden itibaren ilk geçerli yıl (29 Şubat için birkaç yıl ileri bakılır). */
function upcoming(month: number, day: number, now: Date): Day | null {
  const today = calendar(toDay(now));
  for (let year = now.getFullYear(); year <= now.getFullYear() + 8; year += 1) {
    const candidate = { year, month, day };
    if (exists(candidate) && calendar(candidate) >= today) return candidate;
  }
  return null;
}

function later(now: Date, amount: number, unit: string): Day {
  const date = calendar(toDay(now));
  if (unit === 'gün') date.setDate(date.getDate() + amount);
  else if (unit === 'hafta') date.setDate(date.getDate() + amount * 7);
  else if (unit === 'ay') date.setMonth(date.getMonth() + amount);
  else date.setFullYear(date.getFullYear() + amount);
  return toDay(date);
}

const RELATIVE: [RegExp, (now: Date) => Day | null][] = [
  [NEW_YEAR, (now) => ({ year: now.getFullYear() + 1, month: 1, day: 1 })],
  [NEXT_WEEK, (now) => later(now, 7, 'gün')],
  [DAY_AFTER, (now) => later(now, 2, 'gün')],
  [TOMORROW, (now) => later(now, 1, 'gün')],
  [TODAY, (now) => later(now, 0, 'gün')],
];

function findDay(lower: string, now: Date): { day: Day | null; pattern: RegExp } | null {
  const numeric = NUMERIC_DATE.exec(lower);
  if (numeric) {
    const day = { year: Number(numeric[3]), month: Number(numeric[2]), day: Number(numeric[1]) };
    return { day: exists(day) ? day : null, pattern: NUMERIC_DATE };
  }
  const named = NAMED_DATE.exec(lower);
  if (named) {
    const month = MONTHS.findIndex((name) => new RegExp(`^${name}$`, 'u').test(named[2]!)) + 1;
    const dayOfMonth = Number(named[1]);
    if (!named[3]) return { day: upcoming(month, dayOfMonth, now), pattern: NAMED_DATE };
    const day = { year: Number(named[3]), month, day: dayOfMonth };
    return { day: exists(day) ? day : null, pattern: NAMED_DATE };
  }
  const offset = OFFSET.exec(lower);
  if (offset) return { day: later(now, toNumber(offset[1]!), offset[2]!), pattern: OFFSET };

  const relative = RELATIVE.find(([pattern]) => pattern.test(lower));
  return relative ? { day: relative[1](now), pattern: relative[0] } : null;
}

const pad = (value: number, length = 2) => String(value).padStart(length, '0');

export const formatDay = ({ year, month, day }: Day) => `${pad(year, 4)}-${pad(month)}-${pad(day)}`;

export function formatLocal(date: Date): { date: string; time: string } {
  return { date: formatDay(toDay(date)), time: `${pad(date.getHours())}:${pad(date.getMinutes())}` };
}

/** Cümlede tarih yoksa `null`; tarih uydurulmaz. Saat söylenmediyse 00:00. */
export function parseDate(lower: string, now: Date): ParsedDate | null {
  const found = findDay(lower, now);
  if (!found) return null;

  const time = TIME.exec(lower);
  const hour = Number(time?.[1] ?? time?.[3] ?? 0);
  const minute = Number(time?.[2] ?? time?.[4] ?? 0);
  const valid = found.day && hour < 24 && minute < 60;
  return {
    target: valid ? `${formatDay(found.day!)}T${pad(hour)}:${pad(minute)}` : null,
    patterns: [found.pattern, TIME],
  };
}
