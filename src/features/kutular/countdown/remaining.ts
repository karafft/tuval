export function remainingParts(end: number, now: number) {
  const total = Math.max(0, Math.ceil((end - now) / 1000));
  return {
    done: total === 0,
    days: Math.floor(total / 86_400),
    hours: Math.floor(total / 3600) % 24,
    minutes: Math.floor(total / 60) % 60,
    seconds: total % 60,
  };
}

/** 0 ile 1 arasında; hedef oluşturma anından önceyse süre dolmuş sayılır. */
export function progressBetween(start: number, end: number, now: number): number {
  if (now >= end) return 1;
  if (end <= start) return 1;
  return Math.max(0, (now - start) / (end - start));
}
