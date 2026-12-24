import { Minus, Plus } from '@phosphor-icons/react';
import { MAX_COUNT } from '../schema';
import type { BodyProps } from '../types';
import './counter.css';

export function CounterWidget({ spec, onChange }: BodyProps<'counter'>) {
  const { count, goal, unit } = spec;
  const set = (next: number) => {
    const clamped = Math.min(MAX_COUNT, Math.max(0, next));
    if (clamped !== count) onChange({ ...spec, count: clamped });
  };

  return (
    <div className="counter">
      <div className="counter-row">
        <p>
          <output>
            <strong>{count}</strong>
          </output>
          <span>
            {goal !== null && `/ ${goal} `}
            {unit}
          </span>
        </p>
        <div className="counter-buttons">
          <button type="button" className="button button-icon" aria-label="Azalt" aria-disabled={count === 0} onClick={() => set(count - 1)}>
            <Minus aria-hidden />
          </button>
          <button type="button" className="button button-icon" aria-label="Artır" aria-disabled={count >= MAX_COUNT} onClick={() => set(count + 1)}>
            <Plus aria-hidden />
          </button>
        </div>
      </div>
      {goal !== null && (
        <div className="progress" role="progressbar" aria-label="Hedef" aria-valuemin={0} aria-valuemax={goal} aria-valuenow={Math.min(count, goal)}>
          <span style={{ transform: `scaleX(${Math.min(1, count / goal)})` }} />
        </div>
      )}
    </div>
  );
}
