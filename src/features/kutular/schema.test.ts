import { describe, expect, it } from 'vitest';
import { DEFAULT_SIZE, placedWidgetSchema, WIDGET_TYPES, widgetSpecSchema } from './schema';
import { countdown, note, placed } from '../../test/fixtures';

const ok = (value: unknown) => widgetSpecSchema.safeParse(value).success;

describe('widgetSpecSchema', () => {
  it('sekiz kutu türünün her biri için varsayılan boyut vardır', () => {
    expect([...WIDGET_TYPES].sort()).toEqual(['chart', 'clock', 'countdown', 'counter', 'link', 'note', 'todo', 'weather']);
    expect(DEFAULT_SIZE.chart).toEqual({ w: 5, h: 3 });
    expect(DEFAULT_SIZE.link).toEqual({ w: 3, h: 1 });
  });

  it('başlığı kırpar', () => {
    expect(widgetSpecSchema.parse({ type: 'note', title: '  Not  ', text: '' }).title).toBe('Not');
  });

  it.each(['   ', 'a'.repeat(61)])('boş ya da 60 karakterden uzun başlığı reddeder: "%s"', (title) => {
    expect(ok({ type: 'note', title, text: '' })).toBe(false);
  });

  it('bilinmeyen alanı reddeder', () => {
    expect(ok({ type: 'note', title: 'Not', text: '', html: '<b>x</b>' })).toBe(false);
  });

  it.each(['2027-01-15T09:00', '2028-02-29T00:00', null])('geçerli geri sayım hedefini kabul eder: %s', (target) => {
    expect(ok(countdown('Final', target))).toBe(true);
  });

  it.each(['2027-02-31T09:00', '2027-02-29T09:00', '2027-01-15T25:00', '2027-01-15', '2027-01-15T09:00Z'])(
    'geçersiz geri sayım hedefini reddeder: %s',
    (target) => {
      expect(ok(countdown('Final', target))).toBe(false);
    },
  );

  it.each(['https://github.com', 'http://example.com/a?b=1'])('http/https bağlantıyı kabul eder: %s', (url) => {
    expect(ok({ type: 'link', title: 'Bağlantı', url })).toBe(true);
  });

  it.each(['javascript:alert(1)', 'data:text/html,x', 'ftp://example.com', 'github', `https://a.com/${'x'.repeat(2000)}`])(
    'güvensiz ya da geçersiz bağlantıyı reddeder: %s',
    (url) => {
      expect(ok({ type: 'link', title: 'Bağlantı', url })).toBe(false);
    },
  );

  it('yalnızca geçerli IANA saat dilimini kabul eder', () => {
    expect(ok({ type: 'clock', title: 'Saat', timeZone: 'Asia/Tokyo' })).toBe(true);
    expect(ok({ type: 'clock', title: 'Saat', timeZone: 'Mars/Olympus' })).toBe(false);
  });

  it('grafikte 1–24 sonlu değerli nokta ister', () => {
    const chart = (points: unknown[]) => ({ type: 'chart', title: 'G', kind: 'bar', points, unit: '' });
    expect(ok(chart([{ label: 'Pzt', value: 3 }]))).toBe(true);
    expect(ok(chart([]))).toBe(false);
    expect(ok(chart(Array(25).fill({ label: 'a', value: 1 })))).toBe(false);
    expect(ok(chart([{ label: 'a', value: Infinity }]))).toBe(false);
  });

  it('sayaçta tam sayı ve sınır içi değer ister', () => {
    const counter = (count: number, goal: number | null) => ({ type: 'counter', title: 'S', count, goal, unit: '' });
    expect(ok(counter(0, null))).toBe(true);
    expect(ok(counter(1.5, null))).toBe(false);
    expect(ok(counter(-1, null))).toBe(false);
    expect(ok(counter(0, 0))).toBe(false);
  });
});

describe('placedWidgetSchema', () => {
  it('ızgaraya sığan kutuyu kabul eder', () => {
    expect(placedWidgetSchema.safeParse(placed('a', note(), { x: 9, w: 3 })).success).toBe(true);
  });

  it.each([{ x: 10, w: 3 }, { w: 1 }, { h: 9 }, { y: -1 }])('ızgara sınırını aşan kutuyu reddeder: %o', (box) => {
    expect(placedWidgetSchema.safeParse(placed('a', note(), box)).success).toBe(false);
  });
});
