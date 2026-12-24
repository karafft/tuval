import type { CSSProperties } from 'react';
import ReactGridLayout, { noCompactor, useContainerWidth, type LayoutItem } from 'react-grid-layout';
import 'react-grid-layout/css/styles.css';
import { DEFAULT_SIZE, GRID_COLUMNS, MAX_HEIGHT, MIN_WIDTH, type PlacedWidget } from '../kutular/schema';
import { useMediaQuery } from '../ortak/useMediaQuery';
import { findFreeSlot, resolveCollisions } from './layout';
import { useRevealed } from './useRevealed';
import { WidgetCard, type CardHandlers } from './WidgetCard';
import './grid.css';

const ROW_HEIGHT = 96;
const GAP = 16;
const PENDING_KEY = 'bekleme';
// Sıkıştırma yok; çakışmayı kütüphane değil resolveCollisions çözer.
const FREE = { ...noCompactor, allowOverlap: true };

interface Props extends CardHandlers {
  widgets: PlacedWidget[];
  previewId: string | null;
  loading: boolean;
  onCancel: () => void;
  onPlace: (id: string, rect: Pick<PlacedWidget, 'x' | 'y' | 'w' | 'h'>) => void;
}

/** Onay şeridi tek satıra sığmaz; önizleme ekranda en az iki satır kaplar. */
function displayLayout(widgets: PlacedWidget[], previewId: string | null): PlacedWidget[] {
  const preview = widgets.find((widget) => widget.id === previewId);
  if (!preview || preview.h > 1) return widgets;
  return resolveCollisions(widgets.map((widget) => (widget === preview ? { ...widget, h: 2 } : widget)), preview.id);
}

function Pending({ onCancel }: { onCancel: () => void }) {
  const ref = useRevealed<HTMLDivElement>(true);
  return (
    <div className="pending" ref={ref}>
      <p>Kutu hazırlanıyor</p>
      <span className="skeleton" />
      <span className="skeleton" />
      <button type="button" className="button" onClick={onCancel}>
        Vazgeç
      </button>
    </div>
  );
}

export function CanvasGrid({ widgets, previewId, loading, onCancel, onPlace, ...handlers }: Props) {
  const narrow = useMediaQuery('(max-width: 719px)');
  const { width, containerRef, mounted } = useContainerWidth({ measureBeforeMount: true });
  const shown = displayLayout(widgets, previewId);

  const card = (widget: PlacedWidget) => <WidgetCard widget={widget} preview={widget.id === previewId} {...handlers} />;

  const pendingSize = DEFAULT_SIZE.note;
  const pendingItem = { i: PENDING_KEY, ...findFreeSlot(shown, pendingSize), ...pendingSize, static: true };

  const stacked = () => (
    <div className="stack">
      {[...shown]
        .sort((a, b) => a.y - b.y || a.x - b.x)
        .map((widget) => (
          <div key={widget.id} className="stack-item" style={{ '--rows': widget.h } as CSSProperties}>
            {card(widget)}
          </div>
        ))}
      {loading && (
        <div className="stack-item" style={{ '--rows': pendingSize.h } as CSSProperties}>
          <Pending onCancel={onCancel} />
        </div>
      )}
    </div>
  );

  const grid = () => {
    const layout: LayoutItem[] = shown.map(({ id, x, y, w, h }) => ({
      i: id, x, y, w, h, minW: MIN_WIDTH, maxH: MAX_HEIGHT, static: false,
    }));
    if (loading) layout.push(pendingItem);
    const commit = (_: unknown, __: unknown, item: LayoutItem | null) => {
      if (item) onPlace(item.i, { x: item.x, y: item.y, w: item.w, h: item.h });
    };
    return (
      <ReactGridLayout
        width={width}
        layout={layout}
        compactor={FREE}
        gridConfig={{ cols: GRID_COLUMNS, rowHeight: ROW_HEIGHT, margin: [GAP, GAP], containerPadding: [0, 0] }}
        dragConfig={{ handle: '.kutu-tutamak', cancel: 'button' }}
        resizeConfig={{ handles: ['se'] }}
        onDragStop={commit}
        onResizeStop={commit}
      >
        {shown.map((widget) => (
          <div key={widget.id}>
            {card(widget)}
          </div>
        ))}
        {loading && (
          <div key={PENDING_KEY}>
            <Pending onCancel={onCancel} />
          </div>
        )}
      </ReactGridLayout>
    );
  };

  return (
    <section className="canvas" aria-label="Tuval">
      <div ref={containerRef}>{mounted && (narrow ? stacked() : grid())}</div>
    </section>
  );
}
