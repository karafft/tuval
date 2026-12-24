import { useEffect, useRef, useState } from 'react';

// Web Speech API'nin TypeScript tanımı yok; yalnızca kullandığımız yüzey.
interface Recognition {
  lang: string;
  interimResults: boolean;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type RecognitionClass = new () => Recognition;

const speechWindow = window as Window & { SpeechRecognition?: RecognitionClass; webkitSpeechRecognition?: RecognitionClass };
const Recognizer = speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;

export const MAX_SENTENCE = 500;

export function useSpeech(value: string, onText: (text: string) => void, onFailure: (message: string) => void) {
  const [listening, setListening] = useState(false);
  const active = useRef<Recognition | null>(null);

  useEffect(() => () => active.current?.abort(), []);

  function toggle() {
    if (!Recognizer) return;
    if (active.current) return active.current.stop();

    const recognition = new Recognizer();
    recognition.lang = 'tr-TR';
    recognition.interimResults = true;
    // Ses, dinleme başlarken yazılı olan metnin sonuna eklenir.
    const typed = value.trimEnd();
    recognition.onresult = (event) => {
      const spoken = Array.from(event.results, (result) => result[0]!.transcript).join('');
      const text = typed ? `${typed} ${spoken.trimStart()}` : spoken;
      // maxLength yalnızca klavyeyle yazmayı sınırlar.
      onText(text.slice(0, MAX_SENTENCE));
    };
    recognition.onerror = ({ error }) => {
      if (error === 'aborted') return;
      onFailure(error === 'not-allowed' ? 'Mikrofon izni verilmedi.' : 'Ses algılanamadı. Yazarak deneyebilirsin.');
    };
    recognition.onend = () => {
      active.current = null;
      setListening(false);
    };
    try {
      recognition.start();
      active.current = recognition;
      setListening(true);
    } catch {
      onFailure('Sesli giriş başlatılamadı.');
    }
  }

  return { supported: Recognizer !== undefined, listening, toggle };
}
