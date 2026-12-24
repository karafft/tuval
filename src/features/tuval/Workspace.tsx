import { ArrowCounterClockwise, SignOut } from '@phosphor-icons/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { WidgetSpec } from '../kutular/schema';
import { AiSettings } from '../niyet/AiSettings';
import { Composer } from '../niyet/Composer';
import { useIntent } from '../niyet/useIntent';
import { Dialog } from '../ortak/Dialog';
import { getApiKey } from '../oturum/apiKey';
import type { User } from '../oturum/auth';
import { CanvasGrid } from './CanvasGrid';
import { previewId, visibleWidgets } from './canvasState';
import { useCanvas } from './useCanvas';
import type { MenuAction } from './WidgetMenu';
import './workspace.css';

type Open = { kind: 'delete' | 'history'; id: string } | null;

export function Workspace({ user, onLogout }: { user: User; onLogout: () => void }) {
  const canvas = useCanvas(user.id);
  const { state } = canvas;
  const [sentence, setSentence] = useState('');
  const [boundId, setBoundId] = useState<string | null>(null);
  const [open, setOpen] = useState<Open>(null);
  const input = useRef<HTMLInputElement>(null);

  const widgets = useMemo(() => visibleWidgets(state), [state]);
  const previewIds = useMemo(() => new Set(state.previews.map(previewId)), [state.previews]);
  const bound = widgets.find((widget) => widget.id === boundId) ?? null;
  const lastPreview = state.previews.at(-1);
  const lastPending = lastPreview && widgets.find((widget) => widget.id === previewId(lastPreview));
  const dialogTarget = open ? (state.widgets.find((widget) => widget.id === open.id) ?? null) : null;

  const focusComposer = useCallback(() => input.current?.focus({ preventScroll: true }), []);

  // Dokunmatikte klavyeyi kendiliğinden açma.
  useEffect(() => {
    if (window.matchMedia('(pointer: fine)').matches) focusComposer();
  }, [focusComposer]);

  const intent = useIntent({
    canvas,
    getKey: () => getApiKey(user.id),
    boundId: bound?.id ?? null,
    onDone: (done, outcome) => {
      // İstek sürerken yazılan yeni cümle silinmez.
      setSentence((current) => (current === done ? '' : current));
      setBoundId(null);
      if (outcome.confirmDelete) setOpen({ kind: 'delete', id: outcome.confirmDelete });
    },
  });

  const announcement =
    intent.state.status === 'loading'
      ? 'Kutu hazırlanıyor'
      : previewIds.size > 1
        ? `${previewIds.size} kutu hazır. Saklayayım mı?`
        : lastPending
          ? `${lastPending.spec.title} önizlemesi hazır. Saklayayım mı?`
          : '';

  // Kart bileşenleri memo'lu; tutacaklar kimliğini korur.
  const { reshape, setSpec, accept, reject } = canvas;
  const onMenu = useCallback(
    (id: string, action: MenuAction) => {
      switch (action) {
        case 'refine':
          setBoundId(id);
          return focusComposer();
        case 'bigger':
        case 'smaller':
          return reshape(id, { action: 'resize', targetId: id, direction: action });
        case 'history':
        case 'delete':
          return setOpen({ kind: action, id });
        default:
          return reshape(id, { action: 'move', targetId: id, direction: action });
      }
    },
    [reshape, focusComposer],
  );
  const onChange = useCallback((id: string, spec: WidgetSpec) => setSpec(id, spec), [setSpec]);
  const onAccept = useCallback(
    (id: string) => {
      accept(id);
      focusComposer();
    },
    [accept, focusComposer],
  );
  const onReject = useCallback(
    (id: string) => {
      reject(id);
      focusComposer();
    },
    [reject, focusComposer],
  );

  return (
    <div className="workspace">
      <header className="topbar">
        <h1>Tuval</h1>
        <p>{user.username}</p>
        <AiSettings userId={user.id} />
        <button type="button" className="button button-quiet" onClick={onLogout}>
          <SignOut aria-hidden />
          Çıkış
        </button>
      </header>

      {/* Ekran okuyucunun duyurması için bölge metinden önce sayfada olmalı. */}
      <p className="visually-hidden" aria-live="polite">
        {announcement}
      </p>

      <main>
        <CanvasGrid
          widgets={widgets}
          previewIds={previewIds}
          loading={intent.state.status === 'loading'}
          onCancel={() => {
            intent.cancel();
            focusComposer();
          }}
          onPlace={canvas.place}
          onMenu={onMenu}
          onChange={onChange}
          onAccept={onAccept}
          onReject={onReject}
        />
      </main>

      <div className="dock">
        <div
          className="toast"
          role="status"
          onPointerEnter={() => canvas.holdNotice('pointer', true)}
          onPointerLeave={() => canvas.holdNotice('pointer', false)}
          onFocus={() => canvas.holdNotice('focus', true)}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) canvas.holdNotice('focus', false);
          }}
        >
          {state.notice && (
            <div key={state.notice.id}>
              <p>{state.notice.message}</p>
              {state.notice.undo && (
                <button
                  type="button"
                  className="button button-quiet"
                  onClick={() => {
                    canvas.undo();
                    focusComposer();
                  }}
                >
                  <ArrowCounterClockwise aria-hidden />
                  Geri al
                </button>
              )}
            </div>
          )}
        </div>
        {canvas.saveFailed && (
          <p className="save-error" role="alert">
            Değişiklik kaydedilemedi. Tarayıcının depolama alanı dolu ya da kapalı.
          </p>
        )}
        {previewIds.size > 1 && (
          <div className="bulk">
            <button
              type="button"
              className="button button-quiet"
              onClick={() => {
                canvas.rejectAll();
                focusComposer();
              }}
            >
              Hiçbirini saklama
            </button>
            <button
              type="button"
              className="button button-primary"
              onClick={() => {
                canvas.acceptAll();
                focusComposer();
              }}
            >
              Hepsini sakla
            </button>
          </div>
        )}
        <Composer
          inputRef={input}
          value={sentence}
          onChange={setSentence}
          intent={intent.state}
          onSubmit={(text, options) => void intent.submit(text, options)}
          boundTitle={bound?.spec.title ?? null}
          onUnbind={() => {
            setBoundId(null);
            focusComposer();
          }}
          empty={widgets.length === 0}
          previewing={previewIds.size > 0}
          onSpeechFailure={canvas.announce}
        />
      </div>

      {open?.kind === 'delete' && dialogTarget && (
        <Dialog title="Silinsin mi?" role="alertdialog" onClose={() => setOpen(null)}>
          <p>{dialogTarget.spec.title}</p>
          <div className="dialog-actions">
            <button type="button" className="button" data-autofocus onClick={() => setOpen(null)}>
              Vazgeç
            </button>
            <button
              type="button"
              className="button button-primary"
              onClick={() => {
                canvas.remove(dialogTarget.id);
                setOpen(null);
                // Dialog kapanırken odağı kaldırılan düğmeye döndürür; sonrasında söz satırına al.
                requestAnimationFrame(focusComposer);
              }}
            >
              Evet, sil
            </button>
          </div>
        </Dialog>
      )}
      {open?.kind === 'history' && dialogTarget && (
        <Dialog title="Geçmiş" onClose={() => setOpen(null)}>
          {dialogTarget.history.length === 0 ? (
            <p>Bu kutu için kayıtlı cümle yok.</p>
          ) : (
            <ol className="history">
              {dialogTarget.history.map((entry, index) => (
                <li key={index}>{entry}</li>
              ))}
            </ol>
          )}
        </Dialog>
      )}
    </div>
  );
}
