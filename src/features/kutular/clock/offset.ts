/** Verilen dilimdeki duvar saatini UTC sayarak milisaniyeye çevirir. */
function wallClock(instant: number, timeZone?: string): number {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(instant);
  const get = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((part) => part.type === type)!.value);
  return Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'));
}

/** Saat farkı yoksa `null`. */
export function describeOffset(instant: number, timeZone: string): string | null {
  const minutes = Math.round((wallClock(instant, timeZone) - wallClock(instant)) / 60_000);
  if (minutes === 0) return null;
  const amount = Math.abs(minutes);
  const hours = Math.floor(amount / 60);
  const rest = amount % 60;
  const span = [hours && `${hours} saat`, rest && `${rest} dk`].filter(Boolean).join(' ');
  return `Senden ${span} ${minutes > 0 ? 'ileri' : 'geri'}`;
}
