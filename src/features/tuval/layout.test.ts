import { describe, expect, it } from 'vitest';
import { findFreeSlot, moveWidget, overlaps, resizeWidget, resolveCollisions } from './layout';
import type { PlacedWidget } from '../kutular/schema';
import { note, placed } from '../../test/fixtures';

const box = (id: string, x: number, y: number, w = 3, h = 2) => placed(id, note(), { x, y, w, h });
const get = (widgets: PlacedWidget[], id: string) => widgets.find((widget) => widget.id === id)!;
const anyOverlap = (widgets: PlacedWidget[]) => widgets.some((a, i) => widgets.slice(i + 1).some((b) => overlaps(a, b)));
function frozen(widgets: PlacedWidget[]) {
  widgets.forEach(Object.freeze);
  Object.freeze(widgets);
  return widgets;
}

describe('overlaps', () => {
  it('kesişen kutular için true döner', () => {
    expect(overlaps(box('a', 0, 0), box('b', 2, 1))).toBe(true);
  });

  it('yalnızca kenarı değen kutular için false döner', () => {
    expect(overlaps(box('a', 0, 0), box('b', 3, 0))).toBe(false);
    expect(overlaps(box('a', 0, 0), box('b', 0, 2))).toBe(false);
  });
});

describe('findFreeSlot', () => {
  it.each([
    ['boş tuval', [], { x: 0, y: 0 }],
    ['yanında yer var', [box('a', 0, 0)], { x: 3, y: 0 }],
    ['satır dolu', [box('a', 0, 0, 12, 2)], { x: 0, y: 2 }],
    ['aradaki boşluk', [box('a', 0, 0), box('b', 6, 0, 6)], { x: 3, y: 0 }],
  ])('ilk boş yeri bulur: %s', (_name, widgets, slot) => {
    expect(findFreeSlot(widgets, { w: 3, h: 2 })).toEqual(slot);
  });
});

describe('resolveCollisions', () => {
  it('hareket edeni sabit tutup çakışanları zincirleme aşağı iter', () => {
    const widgets = frozen([box('a', 0, 0), box('b', 0, 2), box('moved', 0, 1), box('uzak', 6, 0)]);

    const result = resolveCollisions(widgets, 'moved');

    expect(get(result, 'moved')).toMatchObject({ x: 0, y: 1 });
    expect(get(result, 'uzak')).toMatchObject({ x: 6, y: 0 });
    expect(get(result, 'a').y).toBeGreaterThanOrEqual(3);
    expect(get(result, 'b').y).toBeGreaterThanOrEqual(3);
    expect(anyOverlap(result)).toBe(false);
  });
});

describe('moveWidget', () => {
  it.each([
    ['left', -1, 0],
    ['right', 1, 0],
    ['up', 0, -1],
    ['down', 0, 1],
  ] as const)('kutuyu %s yönüne taşır', (direction, dx, dy) => {
    const result = get(moveWidget(frozen([box('a', 4, 4)]), 'a', direction), 'a');

    expect([Math.sign(result.x - 4), Math.sign(result.y - 4)]).toEqual([dx, dy]);
  });

  it.each([
    ['left', 0],
    ['up', 0],
    ['right', 9],
  ] as const)('%s sınırında kutu ızgaradan çıkmaz', (direction, x) => {
    expect(get(moveWidget([box('a', x, 0)], 'a', direction), 'a')).toMatchObject({ x, y: 0 });
  });
});

describe('resizeWidget', () => {
  it.each([
    ['bigger', { w: 5, h: 4 }],
    ['smaller', { w: 3, h: 2 }],
  ] as const)('%s ile iki boyutu birer birim değiştirir', (direction, size) => {
    expect(get(resizeWidget(frozen([box('a', 0, 0, 4, 3)]), 'a', direction), 'a')).toMatchObject(size);
  });

  it.each([
    ['bigger', 12, 8],
    ['smaller', 2, 1],
  ] as const)('%s sınırda boyutu aşmaz', (direction, w, h) => {
    expect(get(resizeWidget([box('a', 0, 0, w, h)], 'a', direction), 'a')).toMatchObject({ w, h });
  });

  it('sağ kenarda büyüyen kutuyu ızgarada tutar', () => {
    const result = get(resizeWidget([box('a', 9, 0)], 'a', 'bigger'), 'a');

    expect(result.w).toBe(4);
    expect(result.x + result.w).toBeLessThanOrEqual(12);
  });
});
