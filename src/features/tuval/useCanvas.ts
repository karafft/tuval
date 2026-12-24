import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PlacedWidget, WidgetSpec } from '../kutular/schema';
import * as canvas from './canvasState';
import { loadCanvas, saveCanvas } from './storage';

const NOTICE_MS = 10_000;

/** Bildirimin süresini durduran etkileşimler; biri sürdükçe bildirim kapanmaz. */
type Hold = 'pointer' | 'focus';
const RELEASED: Record<Hold, boolean> = { pointer: false, focus: false };

function load(userId: string): canvas.CanvasState {
  const { widgets, dropped } = loadCanvas(userId);
  return {
    widgets,
    previews: [],
    notice: dropped > 0 ? canvas.notice('Kayıtlı kutuların bir kısmı okunamadı.') : null,
  };
}

export function useCanvas(userId: string) {
  const [state, setState] = useState(() => load(userId));
  const [saveFailed, setSaveFailed] = useState(false);
  // Ardışık olaylar aynı karede gelebilir; dönüşümler her zaman en güncel durumdan hesaplanır.
  const latest = useRef(state);
  const [held, setHeld] = useState(RELEASED);

  const show = useCallback((next: canvas.CanvasState) => {
    const previous = latest.current;
    latest.current = next;
    setState(next);
    // Kaldırılan düğme blur olayı üretmez; tutuş burada bırakılır.
    if (!next.notice) setHeld(RELEASED);
    else if (next.notice.id !== previous.notice?.id) setHeld((current) => ({ ...current, focus: false }));
  }, []);

  const commit = useCallback(
    (next: canvas.CanvasState) => {
      const previous = latest.current;
      show(next);
      if (next.widgets !== previous.widgets) setSaveFailed(!saveCanvas(userId, next.widgets));
    },
    [userId, show],
  );

  const actions = useMemo(() => {
    const run = (step: (current: canvas.CanvasState) => canvas.CanvasState) => commit(step(latest.current));
    return {
      snapshot: () => latest.current,
      apply(commands: canvas.CanvasCommand[], sentence: string, sent: PlacedWidget[]) {
        const { state: next, outcome } = canvas.applyCommands(latest.current, commands, sentence, sent);
        commit(next);
        return outcome;
      },
      accept: (id: string) => run((current) => canvas.acceptPreview(current, id)),
      reject: (id: string) => run((current) => canvas.rejectPreview(current, id)),
      acceptAll: () => run(canvas.acceptAll),
      rejectAll: () => run(canvas.rejectAll),
      remove: (id: string) => run((current) => canvas.removeWidget(current, id)),
      setSpec: (id: string, spec: WidgetSpec) => run((current) => canvas.setSpec(current, id, spec)),
      reshape: (id: string, change: Parameters<typeof canvas.reshape>[2]) =>
        run((current) => canvas.reshape(current, id, change)),
      place: (id: string, rect: Parameters<typeof canvas.place>[2]) => run((current) => canvas.place(current, id, rect)),
      undo: () => run(canvas.undo),
      announce: (message: string) => run((current) => ({ ...current, notice: canvas.notice(message) })),
      dismissNotice: () => run((current) => ({ ...current, notice: null })),
      holdNotice: (source: Hold, on: boolean) => setHeld((current) => ({ ...current, [source]: on })),
    };
  }, [commit]);

  // Başka sekmedeki değişiklik yansır; okunan veri geri yazılmaz.
  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key !== `tuval:kutular:${userId}`) return;
      const { widgets } = loadCanvas(userId);
      // Silinen kutunun bekleyen değişikliği de düşer.
      const previews = latest.current.previews.filter(
        (preview) => preview.kind === 'create' || widgets.some((widget) => widget.id === preview.id),
      );
      show(canvas.makeRoom({ widgets, previews, notice: null }));
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, [userId, show]);

  const noticeId = state.notice?.id;
  const paused = held.pointer || held.focus;
  useEffect(() => {
    if (noticeId === undefined || paused) return;
    const timer = window.setTimeout(actions.dismissNotice, NOTICE_MS);
    return () => window.clearTimeout(timer);
  }, [noticeId, paused, actions]);

  return { state, saveFailed, ...actions };
}

export type Canvas = ReturnType<typeof useCanvas>;
