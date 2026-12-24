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
  /** Eklenme sırasıyla; sonuncusu en yeni olandır. */
  previews: Preview[];
  notice: Notice | null;
}

export type CanvasCommand = Exclude<Command, { action: 'unsupported' }>;

export type Outcome = { ok: true; confirmDelete?: string } | { ok: false; message: string };

const GONE: Outcome = { ok: false, message: 'Bu kutu artık yok.' };
const STALE: Outcome = { ok: false, message: 'Kutu bu arada değişti. Tekrar dener misin?' };
const AT_LIMIT = 'Kutu bu yönde daha fazla değişemez.';

export const previewId = (preview: Preview) => (preview.kind === 'create' ? preview.widget.id : preview.id);

const previewOf = (state: CanvasState, id: string) => state.previews.find((preview) => previewId(preview) === id);

const withPreview = (state: CanvasState, next: Preview): CanvasState => ({
  ...state,
  previews: state.previews.map((preview) => (previewId(preview) === previewId(next) ? next : preview)),
});

const withoutPreview = (state: CanvasState, id: string): CanvasState => ({
  ...state,
  previews: state.previews.filter((preview) => previewId(preview) !== id),
});

/** Ekranda görünen kutular: kayıtlılar, bekleyen değişiklikler ve bekleyen yeni kutular. */
export function visibleWidgets({ widgets, previews }: CanvasState): PlacedWidget[] {
  const updates = new Map(previews.flatMap((p) => (p.kind === 'update' ? [[p.id, p.spec] as const] : [])));
  const current = widgets.map((widget) => {
    const spec = updates.get(widget.id);
    return spec ? { ...widget, spec } : widget;
  });
  return [...current, ...previews.flatMap((p) => (p.kind === 'create' ? [p.widget] : []))];
}

const appendHistory = (history: string[], sentences: string[]) => [...history, ...sentences].slice(-MAX_HISTORY);

let noticeSerial = 0;
export const notice = (message: string, undo?: Undo): Notice => ({ id: ++noticeSerial, message, undo });

/** Sınıra dayanan kutu için söyler; varsa önceki "Geri al" kaybolmaz. */
const atLimit = (state: CanvasState): CanvasState => ({ ...state, notice: notice(AT_LIMIT, state.notice?.undo) });

const sameRect = (a: Rect, b: Rect) => a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;

const rectsOf = (widgets: PlacedWidget[]) => new Map(widgets.map(({ id, x, y, w, h }) => [id, { x, y, w, h }]));

/** Yerleşimdeki konumları bekleyen yeni kutulara yazar; kayıtlı kutulara dokunmaz. */
function movePreviews(state: CanvasState, layout: PlacedWidget[]): CanvasState {
  const byId = new Map(layout.map((widget) => [widget.id, widget]));
  const previews = state.previews.map((preview): Preview => {
    if (preview.kind !== 'create') return preview;
    const widget = byId.get(preview.widget.id)!;
    return sameRect(widget, preview.widget) ? preview : { kind: 'create', widget };
  });
  return previews.some((preview, i) => preview !== state.previews[i]) ? { ...state, previews } : state;
}

/** Bekleyen yeni kutular, kayıtlı kutulara ve yeni bırakılan kutuya yol verir. */
export function makeRoom(state: CanvasState, movedId = ''): CanvasState {
  const saved = new Set(state.widgets.map((widget) => widget.id));
  return movePreviews(state, resolveCollisions(visibleWidgets(state), movedId, saved));
}

function relayout(state: CanvasState, widgets: PlacedWidget[], message: string): CanvasState {
  const changed = widgets.some((widget, i) => widget !== state.widgets[i]);
  return changed ? { ...state, widgets, notice: notice(message, { type: 'layout', rects: rectsOf(state.widgets) }) } : atLimit(state);
}

type Change = Extract<Command, { action: 'move' | 'resize' }>;

const transform = (widgets: PlacedWidget[], id: string, change: Change) =>
  change.action === 'move' ? moveWidget(widgets, id, change.direction) : resizeWidget(widgets, id, change.direction);

export function reshape(state: CanvasState, id: string, change: Change): CanvasState {
  const preview = previewOf(state, id);
  if (preview?.kind === 'create') {
    const layout = transform(visibleWidgets(state), id, change);
    const moved = layout.find((widget) => widget.id === id)!;
    return sameRect(moved, preview.widget) ? atLimit(state) : movePreviews(state, layout);
  }
  const message = change.action === 'move' ? 'Kutu taşındı.' : 'Boyut değişti.';
  return makeRoom(relayout(state, transform(state.widgets, id, change), message), id);
}

/** Sürükleme ya da köşeden boyutlandırma bitti: bırakılan kutu sabit kalır, ötekiler yol verir. */
export function place(state: CanvasState, id: string, rect: Rect): CanvasState {
  const preview = previewOf(state, id);
  // Önizlemenin boyutlandırma tutamağı yok; gösterimdeki iki satırlık yükseklik kutuya yazılmaz.
  const dropped = preview ? { x: rect.x, y: rect.y } : rect;
  if (preview?.kind === 'create') {
    return makeRoom(withPreview(state, { kind: 'create', widget: { ...preview.widget, ...dropped } }), id);
  }
  const target = state.widgets.find((widget) => widget.id === id);
  if (!target || sameRect(target, { ...target, ...dropped })) return state;
  const widgets = state.widgets.map((widget) => (widget.id === id ? { ...widget, ...dropped } : widget));
  return makeRoom({ ...state, widgets: resolveCollisions(widgets, id) }, id);
}

function addPreview(state: CanvasState, command: Extract<Command, { action: 'create' }>, sentence: string): CanvasState {
  const size = command.size ?? DEFAULT_SIZE[command.spec.type];
  const widget: PlacedWidget = {
    id: crypto.randomUUID(),
    spec: command.spec,
    ...findFreeSlot(visibleWidgets(state), size),
    w: size.w,
    h: size.h,
    createdAt: new Date().toISOString(),
    history: [sentence].slice(-MAX_HISTORY),
  };
  return { ...state, previews: [...state.previews, { kind: 'create', widget }] };
}

function updatePreview(state: CanvasState, id: string, spec: WidgetSpec, sentence: string): CanvasState {
  const preview = previewOf(state, id);
  if (preview?.kind === 'create') {
    const widget = { ...preview.widget, spec, history: appendHistory(preview.widget.history, [sentence]) };
    return withPreview(state, { kind: 'create', widget });
  }
  if (preview) return withPreview(state, { kind: 'update', id, spec, sentences: [...preview.sentences, sentence] });
  return { ...state, previews: [...state.previews, { kind: 'update', id, spec, sentences: [sentence] }] };
}

/** Yanıt gelene kadar hedef silinmiş ya da değişmiş olabilir. */
function conflict(state: CanvasState, commands: CanvasCommand[], sent: PlacedWidget[]): Outcome | null {
  const current = visibleWidgets(state);
  for (const command of commands) {
    if (command.action === 'create') continue;
    const target = current.find((widget) => widget.id === command.targetId);
    if (!target) return GONE;
    if (command.action !== 'update') continue;
    if (command.spec.type !== target.spec.type) return GONE;
    // Yanıt eski içeriğe göre üretildi; uygulanırsa aradaki değişiklik ezilir.
    const seen = sent.find((widget) => widget.id === command.targetId);
    if (JSON.stringify(target.spec) !== JSON.stringify(seen?.spec)) return STALE;
  }
  return null;
}

/** Komutları sırasıyla uygular. Biri eskimiş bir kutuya dokunuyorsa hiçbiri uygulanmaz. */
export function applyCommands(
  state: CanvasState,
  commands: CanvasCommand[],
  sentence: string,
  /** İstek gönderilirken görülen kutular. */
  sent: PlacedWidget[],
): { state: CanvasState; outcome: Outcome } {
  const failed = conflict(state, commands, sent);
  if (failed) return { state, outcome: failed };

  let next = state;
  let confirmDelete: string | undefined;
  for (const command of commands) {
    if (command.action === 'create') {
      next = addPreview(next, command, sentence);
      continue;
    }
    const id = command.targetId;
    // Aynı cümledeki önceki bir komut bekleyen kutuyu kaldırmış olabilir.
    if (!visibleWidgets(next).some((widget) => widget.id === id)) continue;
    if (command.action === 'update') next = updatePreview(next, id, command.spec, sentence);
    else if (command.action !== 'delete') next = reshape(next, id, command);
    else if (previewOf(next, id)?.kind === 'create') next = withoutPreview(next, id);
    else confirmDelete ??= id;
  }

  // Bir cümlede birden çok taşıma olsa da "Geri al" hepsini geri alır.
  if (next.widgets !== state.widgets && next.notice?.undo) {
    next = { ...next, notice: { ...next.notice, undo: { type: 'layout', rects: rectsOf(state.widgets) } } };
  }
  return { state: next, outcome: { ok: true, confirmDelete } };
}

export function setSpec(state: CanvasState, id: string, spec: WidgetSpec): CanvasState {
  const preview = previewOf(state, id);
  if (preview) {
    const next: Preview =
      preview.kind === 'create' ? { ...preview, widget: { ...preview.widget, spec } } : { ...preview, spec };
    return withPreview(state, next);
  }
  return { ...state, widgets: state.widgets.map((widget) => (widget.id === id ? { ...widget, spec } : widget)) };
}

/** Önizlemeyi kayıtlı kutulara geçirir; çakışırsa yeni kaydedilen yerinde kalır. */
function commitPreview(state: CanvasState, id: string): CanvasState {
  const preview = previewOf(state, id);
  if (!preview) return state;
  const rest = withoutPreview(state, id);
  if (preview.kind === 'create') {
    const widgets = [...state.widgets, preview.widget];
    const collides = state.widgets.some((widget) => overlaps(widget, preview.widget));
    return { ...rest, widgets: collides ? resolveCollisions(widgets, id) : widgets };
  }
  return {
    ...rest,
    widgets: state.widgets.map((widget) =>
      widget.id === id ? { ...widget, spec: preview.spec, history: appendHistory(widget.history, preview.sentences) } : widget,
    ),
  };
}

export const acceptPreview = (state: CanvasState, id: string): CanvasState => makeRoom(commitPreview(state, id));

export const acceptAll = (state: CanvasState): CanvasState => state.previews.map(previewId).reduce(commitPreview, state);

export const rejectPreview = withoutPreview;

export const rejectAll = (state: CanvasState): CanvasState => ({ ...state, previews: [] });

export function removeWidget(state: CanvasState, id: string): CanvasState {
  const widget = state.widgets.find((candidate) => candidate.id === id);
  if (!widget) return state;
  return {
    ...withoutPreview(state, id),
    widgets: state.widgets.filter((candidate) => candidate.id !== id),
    notice: notice(`"${widget.spec.title}" silindi.`, { type: 'restore', widget }),
  };
}

export function undo(state: CanvasState): CanvasState {
  const step = state.notice?.undo;
  if (!step) return state;
  if (step.type === 'layout') {
    const widgets = state.widgets.map((widget) => ({ ...widget, ...step.rects.get(widget.id) }));
    return makeRoom({ ...state, widgets, notice: null });
  }
  const widgets = [...state.widgets, step.widget];
  return makeRoom({ ...state, widgets: resolveCollisions(widgets, step.widget.id), notice: null });
}
