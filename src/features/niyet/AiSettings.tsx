import { Info, SlidersHorizontal } from '@phosphor-icons/react';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { flushSync } from 'react-dom';
import { Dialog } from '../ortak/Dialog';
import { clearApiKey, getApiKey, setApiKey } from '../oturum/apiKey';
import './settings.css';

function KeyTooltip() {
  const [open, setOpen] = useState(false);
  const id = useId();

  // Yakalama aşamasında: Escape önce ipucunu kapatır, pencere açık kalır.
  useEffect(() => {
    if (!open) return;
    const dismiss = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      setOpen(false);
    };
    document.addEventListener('keydown', dismiss, true);
    return () => document.removeEventListener('keydown', dismiss, true);
  }, [open]);

  return (
    <span className="tip" onPointerEnter={() => setOpen(true)} onPointerLeave={() => setOpen(false)}>
      <button
        type="button"
        className="button button-quiet button-icon"
        aria-label="Anahtar hakkında"
        aria-describedby={open ? id : undefined}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onClick={(event) => {
          // Dokunmada her tarayıcı düğmeye odak vermez; odak, dışarı dokununca kapanmayı da sağlar.
          event.currentTarget.focus();
          setOpen(true);
        }}
      >
        <Info aria-hidden />
      </button>
      {open && (
        <span className="tip-text" role="tooltip" id={id}>
          Yalnızca bu tarayıcıda saklanır ve Google'a gönderilir.
        </span>
      )}
    </span>
  );
}

export function AiSettings({ userId }: { userId: string }) {
  const [hasKey, setHasKey] = useState(() => getApiKey(userId) !== null);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);
  const field = useRef<HTMLInputElement>(null);

  function reject(message: string) {
    flushSync(() => setError(message));
    field.current?.focus();
  }

  function isKey(value: string) {
    // Anahtar HTTP başlığında gider; başlığa yazılamayan karakter isteği baştan düşürür.
    return /^[\x21-\x7e]+$/.test(value);
  }

  function store(value: string): boolean {
    if (!setApiKey(userId, value)) {
      reject('Anahtar kaydedilemedi.');
      return false;
    }
    setHasKey(true);
    return true;
  }

  /** Yazılmış anahtar pencere kapanırken sessizce kaybolmaz. */
  function dismiss() {
    const key = draft.trim();
    if (isKey(key) && !store(key)) return;
    close();
  }

  function close() {
    setOpen(false);
    setDraft('');
    setError(null);
  }

  function save(event: FormEvent) {
    event.preventDefault();
    const key = draft.trim();
    if (!isKey(key)) return reject('Anahtar boş olamaz; boşluk ve Türkçe karakter içeremez.');
    if (store(key)) close();
  }

  function remove() {
    if (!clearApiKey(userId)) return reject('Anahtar silinemedi.');
    setHasKey(false);
    close();
  }

  return (
    <>
      <button type="button" className="button button-quiet" onClick={() => setOpen(true)}>
        <SlidersHorizontal aria-hidden />
        {hasKey ? 'Yapay zekâ açık' : 'Yapay zekâ kapalı'}
      </button>
      {open && (
        <Dialog title="Yapay zekâ" onClose={dismiss}>
          <form onSubmit={save} noValidate>
            <div className="field">
              <label htmlFor="api-key">Gemini API anahtarı</label>
              <div className="key-row">
                <input
                  id="api-key"
                  ref={field}
                  type="password"
                  autoComplete="off"
                  data-autofocus
                  value={draft}
                  aria-invalid={error ? true : undefined}
                  aria-describedby={error ? 'api-key-error' : undefined}
                  onPaste={(event) => {
                  const key = event.clipboardData.getData('text').trim();
                  if (!isKey(key)) return;
                  event.preventDefault();
                  if (store(key)) close();
                }}
                onChange={(event) => setDraft(event.target.value)}
                />
                <KeyTooltip />
              </div>
              {error && (
                <p className="field-error" id="api-key-error" role="alert">
                  {error}
                </p>
              )}
            </div>
            {!hasKey && (
              <a className="key-link" href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer">
                Ücretsiz anahtar al
              </a>
            )}
            <div className="dialog-actions">
              <button type="button" className="button button-quiet" onClick={dismiss}>
                Kapat
              </button>
              {hasKey && (
                <button type="button" className="button" onClick={remove}>
                  Anahtarı sil
                </button>
              )}
              <button type="submit" className="button button-primary">
                Anahtarı kaydet
              </button>
            </div>
          </form>
        </Dialog>
      )}
    </>
  );
}
