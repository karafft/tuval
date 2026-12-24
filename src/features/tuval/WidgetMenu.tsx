import {
  ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ArrowsInSimple, ArrowsOutSimple, ClockCounterClockwise, DotsThree,
  PencilSimple, Trash, type Icon,
} from '@phosphor-icons/react';
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { useMediaQuery } from '../ortak/useMediaQuery';
import './menu.css';

export type MenuAction = 'refine' | 'bigger' | 'smaller' | 'up' | 'down' | 'left' | 'right' | 'history' | 'delete';

const ITEMS: [MenuAction, string, Icon][] = [
  ['refine', 'İyileştir', PencilSimple],
  ['bigger', 'Büyüt', ArrowsOutSimple],
  ['smaller', 'Küçült', ArrowsInSimple],
  ['up', 'Yukarı taşı', ArrowUp],
  ['down', 'Aşağı taşı', ArrowDown],
  ['left', 'Sola taşı', ArrowLeft],
  ['right', 'Sağa taşı', ArrowRight],
  ['history', 'Geçmiş', ClockCounterClockwise],
  ['delete', 'Sil', Trash],
];

const GAP = 8;

/** Menü gövdeye taşınır: ızgara öğesinin transform bağlamı onu kırpamaz. */
function Menu({ anchor, label, onSelect, onClose }: {
  anchor: HTMLElement;
  label: string;
  onSelect: (action: MenuAction) => void;
  onClose: (restoreFocus: boolean) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null);
  // Dar ekranda kutular tek sütundadır; yana taşımanın karşılığı yoktur.
  const narrow = useMediaQuery('(max-width: 719px)');
  const shown = narrow ? ITEMS.filter(([action]) => action !== 'left' && action !== 'right') : ITEMS;

  const items = () => [...ref.current!.querySelectorAll<HTMLElement>('[role="menuitem"]')];

  useLayoutEffect(() => {
    const trigger = anchor.getBoundingClientRect();
    const { offsetWidth: width, offsetHeight: height } = ref.current!;
    const below = trigger.bottom + height + GAP <= window.innerHeight;
    const top = below ? trigger.bottom : Math.max(GAP, Math.min(trigger.top - height, window.innerHeight - height - GAP));
    const left = Math.max(GAP, Math.min(trigger.right - width, window.innerWidth - width - GAP));
    setPosition({ left, top });
  }, [anchor]);

  const placed = position !== null;
  useEffect(() => {
    if (placed) items()[0]?.focus({ preventScroll: true });
  }, [placed]);

  useEffect(() => {
    const outside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!ref.current?.contains(target) && !anchor.contains(target)) onClose(false);
    };
    // resize olayının hedefi window'dur; Node değildir.
    const away = ({ target }: Event) => !(target instanceof Node && ref.current?.contains(target)) && onClose(true);
    document.addEventListener('pointerdown', outside, true);
    window.addEventListener('resize', away);
    window.addEventListener('wheel', away, { passive: true });
    return () => {
      document.removeEventListener('pointerdown', outside, true);
      window.removeEventListener('resize', away);
      window.removeEventListener('wheel', away);
    };
  }, [anchor, onClose]);

  function keyDown(event: KeyboardEvent) {
    const list = items();
    const index = list.indexOf(document.activeElement as HTMLElement);
    const moves: Record<string, number> = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: list.length - 1 };
    if (event.key in moves) {
      event.preventDefault();
      list[(moves[event.key]! + list.length) % list.length]!.focus();
    } else if (event.key === 'Escape' || event.key === 'Tab') {
      event.preventDefault();
      onClose(true);
    }
  }

  return createPortal(
    <div
      ref={ref}
      className="menu"
      role="menu"
      aria-label={label}
      style={position ?? { left: 0, top: 0, visibility: 'hidden' }}
      onKeyDown={keyDown}
    >
      {shown.map(([action, text, ItemIcon]) => (
        <button key={action} type="button" role="menuitem" tabIndex={-1} onClick={() => onSelect(action)}>
          <ItemIcon aria-hidden />
          {text}
        </button>
      ))}
    </div>,
    document.body,
  );
}

export function WidgetMenu({ title, onSelect }: { title: string; onSelect: (action: MenuAction) => void }) {
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const label = `${title} menüsü`;

  const [close] = useState(() => (restoreFocus: boolean) => {
    setOpen(false);
    if (restoreFocus) trigger.current?.focus({ preventScroll: true });
  });

  return (
    <>
      <button
        ref={trigger}
        type="button"
        className="button button-quiet button-icon"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <DotsThree aria-hidden />
      </button>
      {open && (
        <Menu
          anchor={trigger.current!}
          label={label}
          onClose={close}
          onSelect={(action) => {
            // Önce odak düğmeye döner; eylem isterse onu başka yere taşır.
            close(true);
            onSelect(action);
          }}
        />
      )}
    </>
  );
}
