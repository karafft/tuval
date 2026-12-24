import { useSyncExternalStore } from 'react';

// Tüm saatler tek zamanlayıcıyı paylaşır; her bileşen yalnızca kendi hassasiyetinde yeniden çizilir.
const listeners = new Set<() => void>();
let timer: number | undefined;

function subscribe(listener: () => void) {
  listeners.add(listener);
  timer ??= window.setInterval(() => listeners.forEach((notify) => notify()), 1000);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      window.clearInterval(timer);
      timer = undefined;
    }
  };
}

export function useNow(precisionMs: number): number {
  return useSyncExternalStore(subscribe, () => Math.floor(Date.now() / precisionMs) * precisionMs);
}
