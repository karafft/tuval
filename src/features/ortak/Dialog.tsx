import { X } from '@phosphor-icons/react';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import './dialog.css';

interface DialogProps {
  title: string;
  onClose: () => void;
  role?: 'dialog' | 'alertdialog';
  children: ReactNode;
}

/** Yerel <dialog>: odak hapsi, Escape ve kapanınca odağın geri dönmesi tarayıcıdan gelir. */
export function Dialog({ title, onClose, role = 'dialog', children }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    dialog.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={ref}
      className="dialog"
      role={role}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClose={() => !ref.current?.open && onClose()}
    >
      <header>
        <h2 id={titleId}>{title}</h2>
        {role === 'dialog' && (
          <button type="button" className="button button-quiet button-icon" aria-label="Kapat" onClick={onClose}>
            <X aria-hidden />
          </button>
        )}
      </header>
      {children}
    </dialog>
  );
}
