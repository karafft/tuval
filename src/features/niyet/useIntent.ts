import { useCallback, useEffect, useRef, useState } from 'react';
import { PREVIEW_ID, previewId, visibleWidgets, type Outcome } from '../tuval/canvasState';
import type { Canvas } from '../tuval/useCanvas';
import { IntentError, type Command } from './command';
import type { EditContext } from './edit';
import { interpretWithGemini } from './gemini';
import { interpretWithRules } from './rules';

export type IntentState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'error'; message: string; retry: boolean; sentence: string };

interface Options {
  canvas: Canvas;
  getKey: () => string | null;
  boundId: string | null;
  onDone: (sentence: string, outcome: Extract<Outcome, { ok: true }>) => void;
}

/** Niyet bağlamı: onay bekleyen kutu "onizleme" adıyla görünür ve seçili sayılır. */
function contextFor(canvas: Canvas, boundId: string | null) {
  const state = canvas.snapshot();
  const pendingId = previewId(state.preview);
  const alias = (id: string | null) => (id !== null && id === pendingId ? PREVIEW_ID : id);
  const ctx: EditContext = {
    now: new Date(),
    widgets: visibleWidgets(state).map((widget) => ({ ...widget, id: alias(widget.id)! })),
    selectedId: alias(boundId ?? pendingId),
  };
  return { ctx, pendingId };
}

export function useIntent({ canvas, getKey, boundId, onDone }: Options) {
  const [state, setState] = useState<IntentState>({ status: 'idle' });
  const inflight = useRef<AbortController | null>(null);

  const cancel = useCallback(() => {
    inflight.current?.abort();
    inflight.current = null;
    setState({ status: 'idle' });
  }, []);

  useEffect(() => () => inflight.current?.abort(), []);

  async function submit(sentence: string, { localOnly = false } = {}) {
    if (inflight.current || !sentence.trim()) return;
    const { ctx, pendingId } = contextFor(canvas, boundId);
    const apiKey = localOnly ? null : getKey();
    const fail = (message: string, retry = false) => setState({ status: 'error', message, retry, sentence });

    const finish = (command: Command) => {
      if (command.action === 'unsupported') return fail(command.message);
      const targetId = 'targetId' in command ? command.targetId : null;
      const targetSpec = ctx.widgets.find((widget) => widget.id === targetId)?.spec;
      const outcome = canvas.apply(command, sentence, { pendingId, targetSpec });
      if (!outcome.ok) return fail(outcome.message);
      setState({ status: 'idle' });
      onDone(sentence, outcome);
    };
    const report = (error: unknown) => {
      if (!(error instanceof IntentError)) return fail('Bu cümle işlenemedi.', apiKey !== null);
      fail(error.message, apiKey !== null && error.code !== 'ambiguous');
    };

    if (apiKey === null) {
      try {
        finish(interpretWithRules(sentence, ctx));
      } catch (error) {
        report(error);
      }
      return;
    }

    const controller = new AbortController();
    inflight.current = controller;
    setState({ status: 'loading' });
    // İptal edilen ya da yerini yenisine bırakan isteğin yanıtı yok sayılır.
    const stale = () => inflight.current !== controller;
    try {
      const command = await interpretWithGemini(sentence, ctx, { apiKey, signal: controller.signal });
      if (stale()) return;
      inflight.current = null;
      finish(command);
    } catch (error) {
      if (stale()) return;
      inflight.current = null;
      report(error);
    }
  }

  return { state, submit, cancel };
}
