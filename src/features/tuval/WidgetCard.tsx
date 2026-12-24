import { memo, useId } from 'react';
import type { PlacedWidget, WidgetSpec } from '../kutular/schema';
import { WidgetBody } from '../kutular/WidgetBody';
import { WidgetBoundary } from '../kutular/WidgetBoundary';
import { useRevealed } from './useRevealed';
import { WidgetMenu, type MenuAction } from './WidgetMenu';
import '../kutular/widget.css';

export interface CardHandlers {
  onMenu: (id: string, action: MenuAction) => void;
  onChange: (id: string, spec: WidgetSpec) => void;
  onAccept: (id: string) => void;
  onReject: (id: string) => void;
}

interface Props extends CardHandlers {
  widget: PlacedWidget;
  preview: boolean;
}

export const WidgetCard = memo(function WidgetCard({ widget, preview, onMenu, onChange, onAccept, onReject }: Props) {
  const titleId = useId();
  const { id, spec, createdAt } = widget;
  const ref = useRevealed<HTMLElement>(preview);

  return (
    <article
      ref={ref}
      className={`kutu kutu-${spec.type}`}
      aria-labelledby={titleId}
      data-widget-id={id}
      data-widget-type={spec.type}
      data-preview={preview ? 'true' : undefined}
    >
      <header className="kutu-tutamak">
        <h2 id={titleId}>{spec.title}</h2>
        {!preview && <WidgetMenu title={spec.title} onSelect={(action) => onMenu(id, action)} />}
      </header>
      <div className="kutu-govde">
        <WidgetBoundary resetKey={spec}>
          <WidgetBody spec={spec} createdAt={createdAt} onChange={(next) => onChange(id, next)} />
        </WidgetBoundary>
      </div>
      {preview && (
        <footer className="kutu-onay">
          <p>Saklayayım mı?</p>
          <button type="button" className="button button-quiet" onClick={() => onReject(id)}>
            Hayır
          </button>
          <button type="button" className="button button-primary" onClick={() => onAccept(id)}>
            Evet, sakla
          </button>
        </footer>
      )}
    </article>
  );
});
