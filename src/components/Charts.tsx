import React, { useState } from 'react';
import type { DashboardData } from '../types';

export const CompletionRing: React.FC<{
  percentage: number;
  posted: number;
  target: number;
}> = ({ percentage, posted, target }) => {
  const clamped = Math.max(0, Math.min(100, percentage));
  const radius = 50;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (clamped / 100) * circumference;

  const strokeColor =
    clamped >= 100 ? '#16A34A' : clamped >= 50 ? '#3B7DDD' : '#F59E0B';

  return (
    <div className="flex items-center gap-6">
      <div className="relative h-32 w-32 shrink-0">
        <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
          <circle
            cx="60"
            cy="60"
            r={radius}
            fill="none"
            stroke="#E8EEF8"
            strokeWidth="10"
          />
          <circle
            cx="60"
            cy="60"
            r={radius}
            fill="none"
            stroke={strokeColor}
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            className="transition-all duration-500"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-mono text-2xl font-bold text-[#153D77] tabular-nums">
            {clamped}%
          </span>
          <span className="text-[11px] font-medium text-slate-500">Complete</span>
        </div>
      </div>

      <div className="space-y-2 text-sm">
        <div>
          <p className="text-xs text-slate-500">Posts Completed</p>
          <p className="font-mono text-xl font-bold text-[#153D77] tabular-nums">
            {posted} / {target}
          </p>
        </div>
        <p className="text-xs text-slate-600 leading-relaxed">
          {target === 0
            ? 'Add active accounts to establish a daily target.'
            : posted >= target
            ? 'Daily posting quota reached across active accounts.'
            : `${target - posted} post${target - posted === 1 ? '' : 's'} remaining to hit today's goal.`}
        </p>
      </div>
    </div>
  );
};

function buildSmoothPath(points: Array<{ x: number; y: number }>): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let path = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const midX = (p0.x + p1.x) / 2;
    path += ` C ${midX.toFixed(1)} ${p0.y.toFixed(1)}, ${midX.toFixed(1)} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
  }
  return path;
}

export const DailyTrendChart: React.FC<{
  data: DashboardData['dailyTrends'];
}> = ({ data }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (data.length === 0) {
    return (
      <div className="flex h-56 items-center justify-center text-sm text-slate-500">
        No trend data recorded yet.
      </div>
    );
  }

  const maxVal = Math.max(
    4,
    ...data.map((d) => Math.max(d.posted, d.target))
  );
  const chartHeight = 190;
  const chartWidth = 660;
  const padLeft = 36;
  const padRight = 18;
  const padBottom = 30;
  const padTop = 16;
  const plotHeight = chartHeight - padTop - padBottom;
  const plotWidth = chartWidth - padLeft - padRight;

  const points = data.map((item, idx) => {
    const x =
      data.length === 1
        ? padLeft + plotWidth / 2
        : padLeft + (idx / (data.length - 1)) * plotWidth;
    const y = padTop + plotHeight - (item.posted / maxVal) * plotHeight;
    return { x, y, item };
  });

  const linePath = buildSmoothPath(points);
  const areaPath =
    points.length > 0
      ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(padTop + plotHeight).toFixed(1)} L ${points[0].x.toFixed(1)} ${(padTop + plotHeight).toFixed(1)} Z`
      : '';

  const targetVal = data[data.length - 1]?.target ?? 0;
  const targetY = padTop + plotHeight - (targetVal / maxVal) * plotHeight;
  const activePoint = hoveredIdx !== null ? data[hoveredIdx] : null;
  const slotWidth = plotWidth / Math.max(1, data.length);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 min-h-[20px]">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
            <span className="h-2.5 w-2.5 rounded-full bg-[#3B7DDD]" />
            Posted Videos
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-4 border-t-2 border-dashed border-slate-400" />
            Daily Target ({targetVal})
          </span>
        </div>
        {activePoint ? (
          <span className="font-mono text-xs font-semibold text-[#153D77] tabular-nums">
            {activePoint.date} · {activePoint.posted} posted / {activePoint.target} target
          </span>
        ) : (
          <span className="text-slate-400">Last 14 days</span>
        )}
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${chartWidth} ${chartHeight}`}
          className="w-full min-w-[460px] h-52 select-none"
          role="img"
          aria-label="Daily video posting trends for the last 14 days"
        >
          <defs>
            <linearGradient id="sparkAreaGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#3B7DDD" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#3B7DDD" stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
            const val = Math.round(maxVal * ratio);
            const y = padTop + plotHeight - ratio * plotHeight;
            return (
              <g key={ratio}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={chartWidth - padRight}
                  y2={y}
                  stroke="#E2E8F0"
                  strokeDasharray={ratio === 0 ? undefined : '3 3'}
                />
                {(ratio === 0 || ratio === 0.5 || ratio === 1) && (
                  <text
                    x={padLeft - 8}
                    y={y + 4}
                    textAnchor="end"
                    className="fill-slate-400 text-[10px] font-mono"
                  >
                    {val}
                  </text>
                )}
              </g>
            );
          })}

          {targetVal > 0 && (
            <line
              x1={padLeft}
              y1={targetY}
              x2={chartWidth - padRight}
              y2={targetY}
              stroke="#94A3B8"
              strokeWidth="1.5"
              strokeDasharray="5 4"
            />
          )}

          {areaPath && <path d={areaPath} fill="url(#sparkAreaGradient)" />}
          {linePath && (
            <path
              d={linePath}
              fill="none"
              stroke="#3B7DDD"
              strokeWidth="2.75"
              strokeLinecap="round"
            />
          )}

          {points.map((pt, idx) => {
            const isHovered = hoveredIdx === idx;
            const metTarget = pt.item.target > 0 && pt.item.posted >= pt.item.target;
            return (
              <g
                key={pt.item.date}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                onClick={() => setHoveredIdx(idx)}
                className="cursor-pointer"
              >
                <rect
                  x={pt.x - slotWidth / 2}
                  y={padTop}
                  width={slotWidth}
                  height={plotHeight + padBottom}
                  fill="transparent"
                />
                {isHovered && (
                  <line
                    x1={pt.x}
                    y1={padTop}
                    x2={pt.x}
                    y2={padTop + plotHeight}
                    stroke="#CBD5E1"
                    strokeWidth="1"
                  />
                )}
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={isHovered ? 5.5 : 3.5}
                  fill={metTarget ? '#16A34A' : '#3B7DDD'}
                  stroke="#FFFFFF"
                  strokeWidth="2"
                />
                <text
                  x={pt.x}
                  y={chartHeight - 8}
                  textAnchor="middle"
                  className={`text-[10px] font-mono ${
                    isHovered ? 'fill-[#153D77] font-semibold' : 'fill-slate-500'
                  }`}
                >
                  {idx % 2 === 0 || isHovered ? pt.item.label : ''}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
};

export const PlatformBreakdownChart: React.FC<{
  items: DashboardData['platformBreakdown'];
}> = ({ items }) => {
  if (items.length === 0) {
    return (
      <div className="py-10 text-center text-sm text-slate-500">
        No accounts configured yet.
      </div>
    );
  }

  const maxPosted = Math.max(1, ...items.map((i) => i.posted_30d));
  const barColors = ['#153D77', '#3B7DDD', '#2563EB', '#0EA5E9', '#16A34A'];

  return (
    <div className="space-y-4">
      {items.map((row, idx) => {
        const pct = Math.round((row.posted_30d / maxPosted) * 100);
        const color = barColors[idx % barColors.length];
        return (
          <div key={row.platform} className="space-y-1.5">
            <div className="flex items-center justify-between text-sm">
              <div className="flex items-center gap-2">
                <span className="font-medium text-slate-900">{row.platform}</span>
                <span className="text-xs text-slate-400">
                  {row.account_count} {row.account_count === 1 ? 'account' : 'accounts'}
                </span>
              </div>
              <div className="flex items-center gap-3 font-mono text-xs tabular-nums">
                <span className="text-slate-500">Today: {row.posted_today}</span>
                <span className="font-semibold text-[#153D77]">30d: {row.posted_30d}</span>
              </div>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#EBF2FF]">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${Math.max(row.posted_30d > 0 ? 4 : 0, pct)}%`,
                  backgroundColor: color,
                }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
};
