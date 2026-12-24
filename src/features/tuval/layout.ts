import { GRID_COLUMNS, MAX_HEIGHT, MIN_WIDTH, type PlacedWidget } from '../kutular/schema';

const MIN_HEIGHT = 1;

type Rect = Pick<PlacedWidget, 'x' | 'y' | 'w' | 'h'>;
export type Direction = 'left' | 'right' | 'up' | 'down';
export type ResizeDirection = 'bigger' | 'smaller';

const STEPS: Record<Direction, { dx: number; dy: number }> = {
  left: { dx: -1, dy: 0 },
  right: { dx: 1, dy: 0 },
  up: { dx: 0, dy: -1 },
  down: { dx: 0, dy: 1 },
};

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

export function overlaps(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

export function findFreeSlot(widgets: readonly PlacedWidget[], size: { w: number; h: number }): { x: number; y: number } {
  const w = Math.min(size.w, GRID_COLUMNS);
  // Bu satırın altında hiç kutu yok; arama en geç burada biter.
  const bottom = Math.max(0, ...widgets.map((widget) => widget.y + widget.h));
  for (let y = 0; y < bottom; y++) {
    for (let x = 0; x <= GRID_COLUMNS - w; x++) {
      const candidate = { x, y, w, h: size.h };
      if (!widgets.some((widget) => overlaps(candidate, widget))) return { x, y };
    }
  }
  return { x: 0, y: bottom };
}

/** `movedId` yerinde kalır. Ötekiler yukarıdan aşağı yerleşir; `first` içindekiler öncelikli olanlardır. */
export function resolveCollisions(
  widgets: readonly PlacedWidget[],
  movedId: string,
  first: ReadonlySet<string> = new Set(),
): PlacedWidget[] {
  const settled = widgets.filter((widget) => widget.id === movedId);
  const rank = (widget: PlacedWidget) => (first.has(widget.id) ? 0 : 1);
  const others = widgets
    .filter((widget) => widget.id !== movedId)
    .sort((a, b) => rank(a) - rank(b) || a.y - b.y || a.x - b.x);

  for (const widget of others) {
    let candidate = widget;
    let blockers = settled.filter((other) => overlaps(candidate, other));
    // y her turda kesin olarak artar, bu yüzden döngü sonlanır.
    while (blockers.length > 0) {
      candidate = { ...candidate, y: Math.max(...blockers.map((other) => other.y + other.h)) };
      blockers = settled.filter((other) => overlaps(candidate, other));
    }
    settled.push(candidate);
  }

  const byId = new Map(settled.map((widget) => [widget.id, widget]));
  return widgets.map((widget) => byId.get(widget.id) ?? widget);
}

function reshape(widgets: readonly PlacedWidget[], id: string, change: (widget: PlacedWidget) => Rect): PlacedWidget[] {
  const target = widgets.find((widget) => widget.id === id);
  if (!target) return [...widgets];

  const next = change(target);
  const unchanged = next.x === target.x && next.y === target.y && next.w === target.w && next.h === target.h;
  if (unchanged) return [...widgets];

  const updated = widgets.map((widget) => (widget.id === id ? { ...widget, ...next } : widget));
  return resolveCollisions(updated, id);
}

export function moveWidget(widgets: readonly PlacedWidget[], id: string, direction: Direction): PlacedWidget[] {
  const { dx, dy } = STEPS[direction];
  return reshape(widgets, id, ({ x, y, w, h }) => ({
    x: clamp(x + dx, 0, GRID_COLUMNS - w),
    y: Math.max(y + dy, 0),
    w,
    h,
  }));
}

export function resizeWidget(widgets: readonly PlacedWidget[], id: string, direction: ResizeDirection): PlacedWidget[] {
  const step = direction === 'bigger' ? 1 : -1;
  return reshape(widgets, id, ({ x, y, w, h }) => {
    const width = clamp(w + step, MIN_WIDTH, GRID_COLUMNS);
    return {
      x: Math.min(x, GRID_COLUMNS - width),
      y,
      w: width,
      h: clamp(h + step, MIN_HEIGHT, MAX_HEIGHT),
    };
  });
}
