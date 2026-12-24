import { useEffect, useRef, useState } from 'react';
import type { BodyProps } from '../types';
import { scaleFor } from './geometry';
import './chart.css';

const VALUE_SPACE = 20;
const LABEL_SPACE = 20;
const MIN_LABEL_WIDTH = 34;
const MAX_BAR_WIDTH = 44;
/** Bundan alçak çizimde yazılara yer yoktur; yalnızca şekil çizilir. Değerler gizli listede okunur. */
const MIN_TEXT_PLOT_HEIGHT = 60;
const BARE_PADDING = 4;
const POINT_SIZE = 8;

const number = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 2 });
const compact = new Intl.NumberFormat('tr-TR', { notation: 'compact', maximumFractionDigits: 1 });

function useSize() {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry!.contentRect;
      setSize({ width, height });
    });
    observer.observe(ref.current!);
    return () => observer.disconnect();
  }, []);
  return { ref, ...size };
}

export function ChartWidget({ spec }: BodyProps<'chart'>) {
  const { ref, width, height } = useSize();
  const { points, unit, kind } = spec;

  const hasNegative = points.some((point) => point.value < 0);
  const texts = height > MIN_TEXT_PLOT_HEIGHT;
  const y = scaleFor(
    points.map((point) => point.value),
    texts ? VALUE_SPACE : BARE_PADDING,
    height - (texts ? LABEL_SPACE + (hasNegative ? VALUE_SPACE : 4) : BARE_PADDING),
  );
  const slot = width / points.length;
  const center = (index: number) => slot * (index + 0.5);
  const barWidth = Math.min(MAX_BAR_WIDTH, slot * 0.66);
  const labelEvery = Math.max(1, Math.ceil(MIN_LABEL_WIDTH / (slot || 1)));
  const zero = y(0);

  return (
    <div className="chart">
      {unit && <p className="chart-unit">{unit}</p>}
      <div className="chart-plot" ref={ref}>
        {width > 0 && height > 0 && (
          <svg width={width} height={height} aria-hidden="true">
            <line className="chart-axis" x1={0} x2={width} y1={zero} y2={zero} />
            {kind === 'line' && points.length > 1 && (
              <polyline className="chart-line" points={points.map((point, i) => `${center(i)},${y(point.value)}`).join(' ')} />
            )}
            {points.map((point, i) => (
              <g key={i}>
                {kind === 'bar' ? (
                  <rect
                    x={center(i) - barWidth / 2}
                    y={Math.min(y(point.value), zero)}
                    width={barWidth}
                    height={Math.abs(y(point.value) - zero)}
                  />
                ) : (
                  <rect x={center(i) - POINT_SIZE / 2} y={y(point.value) - POINT_SIZE / 2} width={POINT_SIZE} height={POINT_SIZE} />
                )}
                {texts && labelEvery === 1 && (
                  <text className="chart-value" x={center(i)} y={point.value < 0 ? y(point.value) + 16 : y(point.value) - 8}>
                    {compact.format(point.value)}
                  </text>
                )}
                {texts && i % labelEvery === 0 && (
                  <text className="chart-label" x={center(i)} y={height - 4}>
                    {point.label.length * 7 > slot * labelEvery ? `${point.label.slice(0, Math.max(1, Math.floor((slot * labelEvery) / 7) - 1))}…` : point.label}
                  </text>
                )}
              </g>
            ))}
          </svg>
        )}
      </div>
      <ul className="visually-hidden">
        {points.map((point, i) => (
          <li key={i}>
            {point.label}: {number.format(point.value)} {unit}
          </li>
        ))}
      </ul>
    </div>
  );
}
