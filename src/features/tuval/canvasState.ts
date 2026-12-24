import { DEFAULT_SIZE, MAX_HISTORY, type PlacedWidget, type WidgetSpec } from '../kutular/schema';
import type { Command } from '../niyet/command';
import { findFreeSlot, moveWidget, overlaps, resizeWidget, resolveCollisions } from './layout';

/** Onay bekleyen değişiklik. Kayıtlı kutulardan ayrıdır ve asla diske yazılmaz. */
export type Preview =
  | { kind: 'create'; widget: PlacedWidget }
  | { kind: 'update'; id: string; spec: WidgetSpec; sentences: string[] };

type Rect = Pick<PlacedWidget, 'x' | 'y' | 'w' | 'h'>;
type Undo = { type: 'layout'; rects: Map<string, Rect> } | { type: 'restore'; widget: PlacedWidget };

export interface Notice {
  id: number;
  message: string;
  undo?: Undo;
}

export interface CanvasState {
  widgets: PlacedWidget[];
  preview: Preview | null;
  notice: Notice | null;
}

/** Niyet katmanının onay bekleyen kutuya verdiği ad. */
export const PREVIEW_ID = 'onizleme';

export type Outcome = { ok: true; confirmDelete?: string } | { ok: false; message: string };

const GONE: Outcome = { ok: false, message: 'Bu kutu artık yok.' };
const STALE: Outcome = { ok: false, message: 'Kutu bu arada değişti. Tekrar dener misin?' };
const AT_LIMIT = 'Kutu bu yönde daha fazla değişemez.';

/** İstek gönderilirken görülen durum. */
export interface SentContext {
  /** Onay bekleyen kutunun kimliği. */
  pendingId: string | null;
  /** Yanıtın hedeflediği kutunun o anki içeriği. */
  targetSpec?: WidgetSpec;
}

export const previewId = (preview: Preview | null) =>
  preview === null ? null : preview.kind === 'create' ? preview.widget.id : preview.id;

/** Ekranda görünen kutular: kayıtlılar ve üzerlerine bindirilen önizleme. */
export function visibleWidgets({ widgets, preview }: CanvasState): PlacedWidget[] {
  if (!preview) return widgets;
  if (preview.kind === 'create') return [...widgets, preview.widget];
  return widgets.map((widget) => (widget.id === preview.id ? { ...widget, spec: preview.spec } : widget));
}

const appendHistory = (history: string[], sentences: string[]) => [...history, ...sentences].slice(-MAX_HISTORY);

let noticeSerial = 0;
export const notice = (message: string, undo?: Undo): Notice => ({ id: ++noticeSerial, message, undo });

/** Sınıra dayanan kutu için söyler; varsa önceki "Geri al" kaybolmaz. */
const atLimit = (state: CanvasState): CanvasState => ({ ...state, notice: notice(AT_LIMIT, state.notice?.undo) });

const sameRect = (a: Rect, b: Rect) => a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;

const rectsOf = (widgets: PlacedWidget[]) => new Map(widgets.map(({ id, x, y, w, h }) => [id, { x, y, w, h }]));

function relayout(state: CanvasState, widgets: PlacedWidget[], message: string): CanvasState {
  const changed = widgets.some((widget, i) => widget !== state.widgets[i]);
  return changed ? { ...state, widgets, notice: notice(message, { type: 'layout', rects: rectsOf(state.widgets) }) } : atLimit(state);
}

type Change = Extract<Command, { action: 'move' | 'resize' }>;

const transform = (widgets: PlacedWidget[], id: string, change: Change) =>
  change.action === 'move' ? moveWidget(widgets, id, change.direction) : resizeWidget(widgets, id, change.direction);

export function reshape(state: CanvasState, id: string, change: Change): CanvasState {
  const { preview } = state;
  if (preview?.kind === 'create' && preview.widget.id === id) {
    const moved = transform(visibleWidgets(state), id, change).find((widget) => widget.id === id)!;
    return sameRect(moved, preview.widget) ? atLimit(state) : { ...state, preview: { kind: 'create', widget: moved } };
  }
  return relayout(state, transform(state.widgets, id, change), change.action === 'move' ? 'Kutu taşındı.' : 'Boyut değişti.');
}

/** Sürükleme ya da köşeden boyutlandırma bitti: bırakılan kutu sabit kalır, ötekiler yol verir. */
export function place(state: CanvasState, id: string, rect: Rect): CanvasState {
  const { preview } = state;
  if (preview?.kind === 'create' && preview.widget.id === id) {
    return { ...state, preview: { kind: 'create', widget: { ...preview.widget, ...rect } } };
  }
  const target = state.widgets.find((widget) => widget.id === id);
  if (!target || sameRect(target, rect)) return state;
  const widgets = state.widgets.map((widget) => (widget.id === id ? { ...widget, ...rect } : widget));
  return { ...state, widgets: resolveCollisions(widgets, id) };
}

export function applyCommand(
  state: CanvasState,
  command: Exclude<Command, { action: 'unsupported' }>,
  sentence: string,
  { pendingId, targetSpec }: SentContext,
): { state: CanvasState; outcome: Outcome } {
  if (command.action === 'create') {
    const size = command.size ?? DEFAULT_SIZE[command.spec.type];
    const widget: PlacedWidget = {
      id: crypto.randomUUID(),
      spec: command.spec,
      ...findFreeSlot(state.widgets, size),
      w: size.w,
      h: size.h,
      createdAt: new Date().toISOString(),
      history: [sentence].slice(-MAX_HISTORY),
    };
    return { state: { ...state, preview: { kind: 'create', widget } }, outcome: { ok: true } };
  }

  // Yanıt gelene kadar kutu silinmiş ya da değişmiş olabilir; hedef yeniden doğrulanır.
  const id = command.targetId === PREVIEW_ID ? pendingId : command.targetId;
  const target = visibleWidgets(state).find((widget) => widget.id === id);
  if (!target) return { state, outcome: GONE };
  const { preview } = state;

  switch (command.action) {
    case 'update': {
      if (command.spec.type !== target.spec.type) return { state, outcome: GONE };
      // Yanıt eski içeriğe göre üretildi; uygulanırsa aradaki değişiklik ezilir.
      if (JSON.stringify(target.spec) !== JSON.stringify(targetSpec)) return { state, outcome: STALE };
      if (preview?.kind === 'create' && preview.widget.id === target.id) {
        const widget = { ...preview.widget, spec: command.spec, history: appendHistory(preview.widget.history, [sentence]) };
        return { state: { ...state, preview: { kind: 'create', widget } }, outcome: { ok: true } };
      }
      const sentences = preview?.kind === 'update' && preview.id === target.id ? preview.sentences : [];
      const next: Preview = { kind: 'update', id: target.id, spec: command.spec, sentences: [...sentences, sentence] };
      return { state: { ...state, preview: next }, outcome: { ok: true } };
    }
    case 'delete':
      if (preview?.kind === 'create' && preview.widget.id === target.id) {
        return { state: { ...state, preview: null }, outcome: { ok: true } };
      }
      return { state, outcome: { ok: true, confirmDelete: target.id } };
    default:
      return { state: reshape(state, target.id, command), outcome: { ok: true } };
  }
}

export function setSpec(state: CanvasState, id: string, spec: WidgetSpec): CanvasState {
  const { preview } = state;
  if (preview && previewId(preview) === id) {
    const next: Preview =
      preview.kind === 'create' ? { ...preview, widget: { ...preview.widget, spec } } : { ...preview, spec };
    return { ...state, preview: next };
  }
  return { ...state, widgets: state.widgets.map((widget) => (widget.id === id ? { ...widget, spec } : widget)) };
}

export function acceptPreview(state: CanvasState): CanvasState {
  const { preview, widgets } = state;
  if (!preview) return state;
  if (preview.kind === 'create') {
    const next = [...widgets, preview.widget];
    const collides = widgets.some((widget) => overlaps(widget, preview.widget));
    return { ...state, preview: null, widgets: collides ? resolveCollisions(next, preview.widget.id) : next };
  }
  return {
    ...state,
    preview: null,
    widgets: widgets.map((widget) =>
      widget.id === preview.id
        ? { ...widget, spec: preview.spec, history: appendHistory(widget.history, preview.sentences) }
        : widget,
    ),
  };
}

export const rejectPreview = (state: CanvasState): CanvasState => ({ ...state, preview: null });

export function removeWidget(state: CanvasState, id: string): CanvasState {
  const widget = state.widgets.find((candidate) => candidate.id === id);
  if (!widget) return state;
  return {
    widgets: state.widgets.filter((candidate) => candidate.id !== id),
    preview: previewId(state.preview) === id ? null : state.preview,
    notice: notice(`"${widget.spec.title}" silindi.`, { type: 'restore', widget }),
  };
}

export function undo(state: CanvasState): CanvasState {
  const step = state.notice?.undo;
  if (!step) return state;
  if (step.type === 'layout') {
    const widgets = state.widgets.map((widget) => ({ ...widget, ...step.rects.get(widget.id) }));
    return { ...state, widgets, notice: null };
  }
  const widgets = [...state.widgets, step.widget];
  return { ...state, widgets: resolveCollisions(widgets, step.widget.id), notice: null };
}
