import { useEffect, useRef } from 'react';

/**
 * Öğe etkinleşince (önizleme, bekleme) görünür alana kaydırır. Öğenin kendi içinde çalışır:
 * ızgara kütüphanesi yeni çocuğu ebeveyn etkisinden sonra da ekleyebiliyor.
 */
export function useRevealed<T extends HTMLElement>(active: boolean) {
  const ref = useRef<T>(null);
  useEffect(() => {
    if (!active) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    ref.current?.scrollIntoView({ block: 'nearest', behavior: reduced ? 'auto' : 'smooth' });
  }, [active]);
  return ref;
}
