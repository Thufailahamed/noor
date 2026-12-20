'use client';

import React, { useState } from 'react';

export interface TrendPoint {
  label: string;
  value: number;
}

export function TrendChart({
  data,
  height = 220,
  color = 'var(--brand)',
  formatValue = (value: number) => value.toLocaleString('en-US'),
  secondary,
  secondaryColor = 'var(--gold)',
  ariaLabel,
}: {
  data: TrendPoint[];
  height?: number;
  color?: string;
  formatValue?: (value: number) => string;
  secondary?: TrendPoint[];
  secondaryColor?: string;
  ariaLabel?: string;
}) {
  const [active, setActive] = useState<number | null>(null);
  const width = 620;
  const padding = { top: 18, right: 16, bottom: 28, left: 16 };
  const plotW = width - padding.left - padding.right;
  const plotH = height - padding.top - padding.bottom;
  const allValues = [...data.map((point) => point.value), ...(secondary ?? []).map((point) => point.value)];
  const rawMax = Math.max(1, ...allValues);
  const rawMin = Math.min(0, ...allValues);
  const max = rawMax + (rawMax - rawMin) * 0.08;
  const min = rawMin;
  const toPoints = (series: TrendPoint[]) =>
    series.map((point, index) => ({
      ...point,
      x: padding.left + (series.length <= 1 ? plotW / 2 : (index / (series.length - 1)) * plotW),
      y: padding.top + (1 - (point.value - min) / Math.max(1, max - min)) * plotH,
    }));
  const primary = toPoints(data);
  const second = secondary ? toPoints(secondary) : [];
  const path = (points: ReturnType<typeof toPoints>) => points.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`).join(' ');
  const area = primary.length
    ? `${path(primary)} L ${primary[primary.length - 1]!.x} ${padding.top + plotH} L ${primary[0]!.x} ${padding.top + plotH} Z`
    : '';
  const ticks = [max, (max + min) / 2, min];
  const activePoint = active != null ? primary[active] : null;

  const onMove = (event: React.MouseEvent<SVGSVGElement>) => {
    if (primary.length === 0) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * width;
    let nearest = 0;
    let best = Number.POSITIVE_INFINITY;
    primary.forEach((point, index) => {
      const distance = Math.abs(point.x - x);
      if (distance < best) {
        best = distance;
        nearest = index;
      }
    });
    setActive(nearest);
  };

  const summary = ariaLabel ?? `Trend chart: ${data.map((point) => `${point.label} ${formatValue(point.value)}`).join(', ')}`;

  return (
    <div className="relative w-full" role="img" aria-label={summary}>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-auto w-full overflow-visible"
        onMouseMove={onMove}
        onMouseLeave={() => setActive(null)}
      >
        {ticks.map((tick, index) => {
          const y = padding.top + (index / (ticks.length - 1)) * plotH;
          return (
            <g key={index}>
              <line x1={padding.left} x2={padding.left + plotW} y1={y} y2={y} stroke="var(--chart-grid)" strokeWidth="1" />
              <text x={padding.left + plotW} y={y - 4} textAnchor="end" fontSize="10" fill="var(--text-muted)">
                {formatValue(Math.round(tick))}
              </text>
            </g>
          );
        })}
        {primary.length > 1 ? <path d={area} fill={color} fillOpacity="0.1" /> : null}
        {primary.length > 1 ? <path d={path(primary)} fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" /> : null}
        {second.length > 1 ? <path d={path(second)} fill="none" stroke={secondaryColor} strokeWidth="2" strokeDasharray="5 5" strokeLinecap="round" /> : null}
        {primary.map((point, index) => (
          <circle key={`${point.label}-${index}`} cx={point.x} cy={point.y} r={active === index ? 5 : 3} fill={active === index ? color : 'var(--surface)'} stroke={color} strokeWidth="2" />
        ))}
        {activePoint ? (
          <line x1={activePoint.x} x2={activePoint.x} y1={padding.top} y2={padding.top + plotH} stroke="var(--border-strong)" strokeDasharray="3 3" />
        ) : null}
        {data.map((point, index) => {
          const x = padding.left + (data.length <= 1 ? plotW / 2 : (index / (data.length - 1)) * plotW);
          return (
            <text key={`label-${point.label}-${index}`} x={x} y={height - 6} textAnchor="middle" fontSize="10" fill="var(--text-muted)">
              {point.label}
            </text>
          );
        })}
      </svg>
      {activePoint ? (
        <div
          className="pointer-events-none absolute rounded-xl border border-line bg-raised px-2.5 py-1.5 text-xs shadow-lg"
          style={{ left: `${(activePoint.x / width) * 100}%`, top: 0, transform: 'translateX(-50%)' }}
        >
          <p className="text-[10px] text-muted">{activePoint.label}</p>
          <p className="font-semibold text-ink">{formatValue(activePoint.value)}</p>
        </div>
      ) : null}
    </div>
  );
}

export interface BarDatum {
  label: string;
  value: number;
  secondary?: number;
}

export function BarChart({
  data,
  height = 200,
  color = 'var(--brand)',
  secondaryColor = 'var(--gold)',
  formatValue = (value: number) => value.toLocaleString('en-US'),
  ariaLabel,
}: {
  data: BarDatum[];
  height?: number;
  color?: string;
  secondaryColor?: string;
  formatValue?: (value: number) => string;
  ariaLabel?: string;
}) {
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(1, ...data.flatMap((item) => [item.value, item.secondary ?? 0]));
  const summary = ariaLabel ?? `Bar chart: ${data.map((item) => `${item.label} ${formatValue(item.value)}`).join(', ')}`;
  return (
    <div role="img" aria-label={summary}>
      <div className="flex items-end gap-2" style={{ height }}>
        {data.map((item, index) => {
          const barHeight = Math.max(4, (item.value / max) * (height - 28));
          const secondHeight = item.secondary != null ? Math.max(4, (item.secondary / max) * (height - 28)) : null;
          return (
            <div
              key={`${item.label}-${index}`}
              className="relative flex h-full flex-1 flex-col items-center justify-end gap-1.5"
              onMouseEnter={() => setActive(index)}
              onMouseLeave={() => setActive(null)}
            >
              {active === index ? (
                <div className="absolute -top-1 z-10 whitespace-nowrap rounded-lg border border-line bg-raised px-2 py-1 text-[10px] font-semibold text-ink shadow-md">
                  {formatValue(item.value)}
                </div>
              ) : null}
              <div className="flex w-full items-end justify-center gap-1">
                {secondHeight != null ? <div className="w-2.5 rounded-t-md opacity-70" style={{ height: secondHeight, background: secondaryColor }} /> : null}
                <div className="w-5 rounded-t-md transition-opacity md:w-6" style={{ height: barHeight, background: color, opacity: active == null || active === index ? 1 : 0.55 }} />
              </div>
              <span className="text-[10px] text-muted">{item.label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
