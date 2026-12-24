import { useEffect, useRef, useState } from 'react';
import { Digits } from '../../ortak/Digits';
import { useNow } from '../../ortak/useNow';
import type { BodyProps } from '../types';
import { progressBetween, remainingParts } from './remaining';
import './countdown.css';

const DAY = 86_400_000;
const TYPING_PAUSE_MS = 900;
const EDIT_KEY = /^(\d|ArrowUp|ArrowDown|Backspace|Delete)$/;
const targetFormat = new Intl.DateTimeFormat('tr-TR', {
  day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit',
});

/**
 * Elle yazarken ara değerler oluşur; alan Enter ya da odak ayrılınca kaydedilir.
 * Klavyesiz değişim (takvim seçicisi) kısa bir duraklamadan sonra kaydedilir.
 */
function TargetField({ onPick }: { onPick: (value: string) => void }) {
  const [value, setValue] = useState('');
  const timer = useRef<number>(undefined);
  const typed = useRef(false);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  function commit(next: string) {
    window.clearTimeout(timer.current);
    // Yıl yazılırken "0002" gibi ara değerler gelir.
    if (next && Number(next.slice(0, 4)) >= 1970) onPick(next.slice(0, 16));
  }

  return (
    <div className="countdown-pick">
      <label>
        <span>Tarih ve saat</span>
        <input
          type="datetime-local"
          value={value}
          onChange={(event) => {
            const next = event.target.value;
            setValue(next);
            window.clearTimeout(timer.current);
            if (!typed.current) timer.current = window.setTimeout(() => commit(next), TYPING_PAUSE_MS);
          }}
          onBlur={() => commit(value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') return commit(value);
            // Alt+ok seçiciyi açar; elle düzenleme sayılmaz.
            if (event.altKey || !EDIT_KEY.test(event.key)) return;
            typed.current = true;
            window.clearTimeout(timer.current);
          }}
        />
      </label>
    </div>
  );
}

function Remaining({ target, createdAt, showProgress }: { target: string; createdAt: string; showProgress: boolean }) {
  const end = new Date(target).getTime();
  // Son gün saniyeler de görünür.
  const coarse = useNow(60_000);
  const now = useNow(end - coarse > DAY ? 60_000 : 1000);
  const { done, days, hours, minutes, seconds } = remainingParts(end, now);
  const percent = Math.round(progressBetween(new Date(createdAt).getTime(), end, now) * 100);
  const two = (value: number) => String(value).padStart(2, '0');

  return (
    <div className="countdown">
      {done ? (
        <p className="countdown-done">Süre doldu</p>
      ) : days > 0 ? (
        <p className="countdown-main">
          <strong>{days}</strong>
          <span>
            <b>gün</b>
            {hours} saat {minutes} dk
          </span>
        </p>
      ) : (
        <p className="countdown-main">
          <strong>
            <Digits value={`${two(hours)}:${two(minutes)}:${two(seconds)}`} />
          </strong>
        </p>
      )}
      <p className="countdown-date">{targetFormat.format(end)}</p>
      {showProgress && (
        <div className="progress" role="progressbar" aria-label="Geçen süre" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
          <span style={{ transform: `scaleX(${percent / 100})` }} />
        </div>
      )}
    </div>
  );
}

export function CountdownWidget({ spec, createdAt, onChange }: BodyProps<'countdown'>) {
  if (spec.target === null) return <TargetField onPick={(target) => onChange({ ...spec, target })} />;
  return <Remaining target={spec.target} createdAt={createdAt} showProgress={spec.showProgress} />;
}
