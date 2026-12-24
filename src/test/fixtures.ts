import type { PlacedWidget, WidgetSpec } from '../features/kutular/schema';

export function placed(id: string, spec: WidgetSpec, box: Partial<Pick<PlacedWidget, 'x' | 'y' | 'w' | 'h'>> = {}): PlacedWidget {
  return { id, spec, x: 0, y: 0, w: 3, h: 2, createdAt: '2026-12-24T09:00:00.000Z', history: [], ...box };
}

export const countdown = (title = 'Final', target: string | null = '2027-01-15T09:00'): WidgetSpec =>
  ({ type: 'countdown', title, target, showProgress: false });
export const todo = (title = 'Yapılacaklar'): WidgetSpec =>
  ({ type: 'todo', title, items: [{ text: 'ekmek al', done: true }] });
export const note = (title = 'Not'): WidgetSpec => ({ type: 'note', title, text: 'merhaba' });
