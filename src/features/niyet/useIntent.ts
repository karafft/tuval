import { useCallback, useEffect, useRef, useState } from 'react';
import { previewId, visibleWidgets, type CanvasCommand, type Outcome } from '../tuval/canvasState';
import type { Canvas } from '../tuval/useCanvas';
import { IntentError, type Command } from './command';
import type { EditContext } from './edit';
import { interpretWithGemini } from './gemini';
import { interpretAllWithRules } from './rules';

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

/** Niyet bağlamı: bekleyen kutular da görünür; seçim yoksa son önizleme seçili sayılır. */
function contextFor(canvas: Canvas, boundId: string | null): EditContext {
  const state = canvas.snapshot();
  const last = state.previews.at(-1);
  return { now: new Date(), widgets: visibleWidgets(state), selectedId: boundId ?? (last ? previewId(last) : null) };
}

const isCanvasCommand = (command: Command): command is CanvasCommand => command.action !== 'unsupported';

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
    const ctx = contextFor(canvas, boundId);
    const apiKey = localOnly ? null : getKey();
    const fail = (message: string, retry = false) => setState({ status: 'error', message, retry, sentence });

    const finish = (commands: Command[]) => {
      const actions = commands.filter(isCanvasCommand);
      const refusal = commands.find((command) => command.action === 'unsupported');
      if (actions.length === 0) return fail(refusal!.message);
      const outcome = canvas.apply(actions, sentence, ctx.widgets);
      if (!outcome.ok) return fail(outcome.message);
      // Bir kısmı yapılabildiyse kalanı söylenir.
      if (refusal) fail(refusal.message);
      else setState({ status: 'idle' });
      onDone(sentence, outcome);
    };
    const report = (error: unknown) => {
      if (!(error instanceof IntentError)) return fail('Bu cümle işlenemedi.', apiKey !== null);
      fail(error.message, apiKey !== null && error.code !== 'ambiguous');
    };

    if (apiKey === null) {
      try {
        finish(interpretAllWithRules(sentence, ctx));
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
      const commands = await interpretWithGemini(sentence, ctx, { apiKey, signal: controller.signal });
      if (stale()) return;
      inflight.current = null;
      finish(commands);
    } catch (error) {
      if (stale()) return;
      inflight.current = null;
      report(error);
    }
  }

  return { state, submit, cancel };
}
