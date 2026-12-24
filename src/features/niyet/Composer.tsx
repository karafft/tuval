import { ArrowUp, Microphone, Stop, X } from '@phosphor-icons/react';
import type { FormEvent, RefObject } from 'react';
import type { IntentState } from './useIntent';
import { MAX_SENTENCE, useSpeech } from './useSpeech';
import './composer.css';

interface Props {
  inputRef: RefObject<HTMLInputElement | null>;
  value: string;
  onChange: (value: string) => void;
  intent: IntentState;
  onSubmit: (sentence: string, options?: { localOnly?: boolean }) => void;
  boundTitle: string | null;
  onUnbind: () => void;
  empty: boolean;
  /** Onay bekleyen kutu varken tek dolu düğme "Evet, sakla"dır. */
  previewing: boolean;
  onSpeechFailure: (message: string) => void;
}

export function Composer({ inputRef, value, onChange, intent, onSubmit, boundTitle, onUnbind, empty, previewing, onSpeechFailure }: Props) {
  const speech = useSpeech(value, onChange, onSpeechFailure);
  const loading = intent.status === 'loading';

  // Yeniden deneme düğmeleri hata kutusuyla birlikte kalkar; odak söz satırına geçer.
  function retry(sentence: string, options?: { localOnly: boolean }) {
    onSubmit(sentence, options);
    inputRef.current?.focus({ preventScroll: true });
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    onSubmit(value);
  }

  return (
    <>
      {intent.status === 'error' && (
        <div className="composer-error">
          <p role="alert">{intent.message}</p>
          {intent.retry && (
            <div>
              <button type="button" className="button" onClick={() => retry(intent.sentence)}>
                Tekrar dene
              </button>
              <button type="button" className="button" onClick={() => retry(intent.sentence, { localOnly: true })}>
                Yapay zekâ olmadan dene
              </button>
            </div>
          )}
        </div>
      )}
      <form className="composer" onSubmit={submit}>
        {boundTitle !== null && (
          <p className="composer-bound">
            <span>{boundTitle} için</span>
            <button type="button" className="button button-quiet button-icon" aria-label="Bağı kaldır" onClick={onUnbind}>
              <X aria-hidden />
            </button>
          </p>
        )}
        <div className="composer-row">
          <input
            ref={inputRef}
            aria-label="Ne istiyorsun?"
            placeholder={empty ? "Örneğin: Ankara'da hava" : 'Ne istiyorsun?'}
            autoComplete="off"
            enterKeyHint="send"
            maxLength={MAX_SENTENCE}
            value={value}
            onChange={(event) => onChange(event.target.value)}
          />
          {speech.supported && (
            <button
              type="button"
              className="button button-quiet button-icon"
              aria-label="Sesle söyle"
              aria-pressed={speech.listening}
              onClick={speech.toggle}
            >
              {speech.listening ? <Stop aria-hidden /> : <Microphone aria-hidden />}
            </button>
          )}
          <button
            type="submit"
            className={`button button-icon ${previewing ? 'button-quiet' : 'button-primary'}`}
            aria-label="Gönder"
            aria-disabled={loading || !value.trim()}
          >
            <ArrowUp aria-hidden />
          </button>
        </div>
      </form>
    </>
  );
}
