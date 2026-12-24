import { Digits } from '../../ortak/Digits';
import { useNow } from '../../ortak/useNow';
import type { BodyProps } from '../types';
import { describeOffset } from './offset';
import './clock.css';

export function ClockWidget({ spec }: BodyProps<'clock'>) {
  const now = useNow(60_000);
  const format = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat('tr-TR', { ...options, timeZone: spec.timeZone }).format(now);
  const time = format({ hour: '2-digit', minute: '2-digit' });
  const offset = describeOffset(now, spec.timeZone);

  return (
    <div className="clock">
      <time dateTime={new Date(now).toISOString()}>
        <Digits value={time} />
      </time>
      <p>
        {format({ weekday: 'long', day: 'numeric', month: 'long' })}
        {offset && <span>{offset}</span>}
      </p>
    </div>
  );
}
