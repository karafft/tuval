import { z } from 'zod';

export const GRID_COLUMNS = 12;
export const MIN_WIDTH = 2;
export const MAX_HEIGHT = 8;
export const MAX_TODO_ITEMS = 50;
export const MAX_CHART_POINTS = 24;
export const MAX_COUNT = 1_000_000;
export const MAX_HISTORY = 20;

const LOCAL_DATE_TIME = /^(\d{4})-(\d{2})-(\d{2})T(?:[01]\d|2[0-3]):[0-5]\d$/;

function isRealLocalDateTime(value: string): boolean {
  const match = LOCAL_DATE_TIME.exec(value);
  if (!match) return false;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function isWebUrl(value: string): boolean {
  if (!URL.canParse(value)) return false;
  const { protocol } = new URL(value);
  return protocol === 'http:' || protocol === 'https:';
}

function isTimeZone(value: string): boolean {
  // Intl "+03:00" gibi sabit farkları da kabul edebiliyor; yalnızca IANA adı istiyoruz.
  if (!/^[A-Za-z]/.test(value)) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

const title = z.string().trim().min(1).max(60);

export const widgetSpecSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('note'), title, text: z.string().max(2000) }),
  z.strictObject({
    type: z.literal('todo'),
    title,
    items: z.array(z.strictObject({ text: z.string().trim().min(1).max(200), done: z.boolean() })).max(MAX_TODO_ITEMS),
  }),
  z.strictObject({
    type: z.literal('countdown'),
    title,
    target: z.string().refine(isRealLocalDateTime, 'Geçerli bir tarih değil.').nullable(),
    showProgress: z.boolean(),
  }),
  z.strictObject({
    type: z.literal('link'),
    title,
    url: z.string().max(2000).refine(isWebUrl, 'Yalnızca http ve https adresleri.'),
  }),
  z.strictObject({ type: z.literal('clock'), title, timeZone: z.string().refine(isTimeZone, 'Geçersiz saat dilimi.') }),
  z.strictObject({ type: z.literal('weather'), title, city: z.string().trim().min(1).max(80) }),
  z.strictObject({
    type: z.literal('chart'),
    title,
    kind: z.enum(['bar', 'line']),
    points: z
      .array(z.strictObject({ label: z.string().trim().min(1).max(24), value: z.number() }))
      .min(1)
      .max(MAX_CHART_POINTS),
    unit: z.string().max(12),
  }),
  z.strictObject({
    type: z.literal('counter'),
    title,
    count: z.int().min(0).max(MAX_COUNT),
    goal: z.int().min(1).max(MAX_COUNT).nullable(),
    unit: z.string().max(20),
  }),
]);

export type WidgetSpec = z.infer<typeof widgetSpecSchema>;
export type WidgetType = WidgetSpec['type'];

export const DEFAULT_SIZE: Record<WidgetType, { w: number; h: number }> = {
  note: { w: 3, h: 2 },
  todo: { w: 3, h: 3 },
  countdown: { w: 4, h: 2 },
  link: { w: 3, h: 1 },
  clock: { w: 3, h: 2 },
  weather: { w: 3, h: 2 },
  chart: { w: 5, h: 3 },
  counter: { w: 3, h: 2 },
};

export const WIDGET_TYPES = Object.keys(DEFAULT_SIZE) as WidgetType[];

export const placedWidgetSchema = z
  .strictObject({
    id: z.string().min(1),
    spec: widgetSpecSchema,
    x: z.int().min(0),
    y: z.int().min(0),
    w: z.int().min(MIN_WIDTH).max(GRID_COLUMNS),
    h: z.int().min(1).max(MAX_HEIGHT),
    createdAt: z.iso.datetime(),
    history: z.array(z.string()).max(MAX_HISTORY),
  })
  .refine((widget) => widget.x + widget.w <= GRID_COLUMNS, { message: 'Kutu ızgaranın dışına taşıyor.', path: ['x'] });

export type PlacedWidget = z.infer<typeof placedWidgetSchema>;
