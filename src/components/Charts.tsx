import { useMemo, useState } from 'react';
import { formatCents } from '../utils/format';

export interface DonutSlice {
  id: string;
  label: string;
  icon: string;
  color: string;
  valueCents: number;
}

export function CategoryDonutChart({
  slices,
  totalCents,
  emptyText = '暂无数据',
}: {
  slices: DonutSlice[];
  totalCents: number;
  emptyText?: string;
}) {
  const [activeId, setActiveId] = useState<string | null>(null);

  const segments = useMemo(() => {
    if (totalCents <= 0 || slices.length === 0) return [];
    const radius = 64;
    const circumference = 2 * Math.PI * radius;
    const result: Array<
      DonutSlice & { ratio: number; dasharray: string; dashoffset: number }
    > = [];
    let offset = 0;

    for (const slice of slices) {
      const ratio = slice.valueCents / totalCents;
      const length = ratio * circumference;
      result.push({
        ...slice,
        ratio,
        dasharray: `${Math.max(length - 2, 1)} ${circumference}`,
        dashoffset: -offset,
      });
      offset += length;
    }
    return result;
  }, [slices, totalCents]);

  const activeSlice = segments.find((s) => s.id === activeId) ?? segments[0] ?? null;

  if (totalCents <= 0 || segments.length === 0) {
    return (
      <div className="flex h-48 items-center justify-center text-sm text-zinc-400 dark:text-zinc-500">
        {emptyText}
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-center">
      <div className="relative h-44 w-44 shrink-0">
        <svg viewBox="0 0 160 160" className="h-full w-full -rotate-90">
          <circle
            cx="80"
            cy="80"
            r="64"
            fill="none"
            stroke="currentColor"
            strokeWidth="20"
            className="text-zinc-100 dark:text-zinc-800/80"
          />
          {segments.map((seg) => {
            const isActive = activeSlice?.id === seg.id;
            return (
              <circle
                key={seg.id}
                cx="80"
                cy="80"
                r="64"
                fill="none"
                stroke={seg.color}
                strokeWidth={isActive ? 24 : 20}
                strokeDasharray={seg.dasharray}
                strokeDashoffset={seg.dashoffset}
                strokeLinecap="butt"
                className="cursor-pointer transition-all duration-200"
                onMouseEnter={() => setActiveId(seg.id)}
                onClick={() => setActiveId(seg.id)}
              />
            );
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
          <span className="text-xs text-zinc-500 dark:text-zinc-400">
            {activeSlice ? `${activeSlice.icon} ${activeSlice.label}` : '总计'}
          </span>
          <span className="mt-0.5 text-sm font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
            {activeSlice ? formatCents(activeSlice.valueCents) : formatCents(totalCents)}
          </span>
          {activeSlice && (
            <span className="text-[11px] tabular-nums text-zinc-400">
              {(activeSlice.ratio * 100).toFixed(1)}%
            </span>
          )}
        </div>
      </div>

      <div className="grid w-full flex-1 grid-cols-1 gap-2 sm:max-h-48 sm:overflow-y-auto sm:pr-1">
        {segments.map((seg) => {
          const isActive = activeSlice?.id === seg.id;
          return (
            <button
              key={seg.id}
              type="button"
              onMouseEnter={() => setActiveId(seg.id)}
              onClick={() => setActiveId(seg.id)}
              className={`flex items-center justify-between rounded-xl px-2.5 py-1.5 text-left text-xs transition ${
                isActive
                  ? 'bg-zinc-100 dark:bg-zinc-800/90'
                  : 'hover:bg-zinc-50 dark:hover:bg-zinc-800/40'
              }`}
            >
              <div className="flex min-w-0 items-center gap-2">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: seg.color }}
                />
                <span className="truncate font-medium text-zinc-800 dark:text-zinc-200">
                  {seg.icon} {seg.label}
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-2 tabular-nums">
                <span className="text-zinc-400">{(seg.ratio * 100).toFixed(1)}%</span>
                <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                  {formatCents(seg.valueCents)}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export interface TrendBarItem {
  key: string;
  label: string;
  expenseCents: number;
  incomeCents: number;
}

export function TrendBarChart({
  items,
  mode = 'expense',
}: {
  items: TrendBarItem[];
  mode?: 'expense' | 'income' | 'both';
}) {
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  const maxCents = useMemo(() => {
    let max = 0;
    for (const item of items) {
      if (mode === 'expense') max = Math.max(max, item.expenseCents);
      else if (mode === 'income') max = Math.max(max, item.incomeCents);
      else max = Math.max(max, item.expenseCents, item.incomeCents);
    }
    return max || 100;
  }, [items, mode]);

  const hovered = items.find((i) => i.key === hoveredKey) ?? null;

  if (items.length === 0) {
    return (
      <div className="flex h-44 items-center justify-center text-sm text-zinc-400">暂无趋势数据</div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex h-6 items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
        {hovered ? (
          <div className="flex items-center gap-3 tabular-nums">
            <span className="font-medium text-zinc-800 dark:text-zinc-200">{hovered.label}</span>
            {(mode === 'expense' || mode === 'both') && (
              <span className="text-rose-500">支出 {formatCents(hovered.expenseCents)}</span>
            )}
            {(mode === 'income' || mode === 'both') && (
              <span className="text-emerald-500">收入 {formatCents(hovered.incomeCents)}</span>
            )}
          </div>
        ) : (
          <span>悬停或点击柱条查看具体金额</span>
        )}
        <span className="tabular-nums">峰值 {formatCents(maxCents)}</span>
      </div>

      <div className="flex h-40 items-end gap-1 overflow-x-auto pb-1">
        {items.map((item) => {
          const expPct = Math.round((item.expenseCents / maxCents) * 100);
          const incPct = Math.round((item.incomeCents / maxCents) * 100);
          const isHovered = hoveredKey === item.key;

          return (
            <button
              key={item.key}
              type="button"
              onMouseEnter={() => setHoveredKey(item.key)}
              onClick={() => setHoveredKey(item.key)}
              className="group flex min-w-[14px] flex-1 flex-col items-center gap-1.5 focus:outline-none"
            >
              <div className="flex h-32 w-full items-end justify-center gap-0.5">
                {(mode === 'expense' || mode === 'both') && (
                  <div
                    className={`w-full max-w-[14px] rounded-t-md transition-all ${
                      isHovered
                        ? 'bg-rose-500'
                        : 'bg-rose-400/80 group-hover:bg-rose-500 dark:bg-rose-500/75'
                    }`}
                    style={{ height: `${item.expenseCents > 0 ? Math.max(expPct, 4) : 0}%` }}
                  />
                )}
                {(mode === 'income' || mode === 'both') && (
                  <div
                    className={`w-full max-w-[14px] rounded-t-md transition-all ${
                      isHovered
                        ? 'bg-emerald-500'
                        : 'bg-emerald-400/80 group-hover:bg-emerald-500 dark:bg-emerald-500/75'
                    }`}
                    style={{ height: `${item.incomeCents > 0 ? Math.max(incPct, 4) : 0}%` }}
                  />
                )}
              </div>
              <span
                className={`text-[10px] tabular-nums ${
                  isHovered
                    ? 'font-semibold text-zinc-900 dark:text-zinc-100'
                    : 'text-zinc-400 dark:text-zinc-500'
                }`}
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
