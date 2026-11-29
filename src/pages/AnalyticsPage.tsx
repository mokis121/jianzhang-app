import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import { CategoryDonutChart, TrendBarChart } from '../components/Charts';
import { useLedger } from '../context/ledgerStore';
import type { TransactionType } from '../types/ledger';
import { formatCents, formatMonthLabel, getDaysInMonth, shiftMonth } from '../utils/format';

interface AnalyticsPageProps {
  month: string;
  onChangeMonth: (next: string) => void;
}

export function AnalyticsPage({ month, onChangeMonth }: AnalyticsPageProps) {
  const { transactions, categoryMap, settings } = useLedger();
  const [period, setPeriod] = useState<'month' | 'year'>('month');
  const [txType, setTxType] = useState<TransactionType>('expense');

  const year = month.slice(0, 4);

  const scopedTransactions = useMemo(() => {
    const prefix = period === 'month' ? month : year;
    return transactions.filter((t) => t.date.startsWith(prefix));
  }, [transactions, period, month, year]);

  const totals = useMemo(() => {
    let expenseCents = 0;
    let incomeCents = 0;
    for (const t of scopedTransactions) {
      if (t.type === 'expense') expenseCents += t.amountCents;
      else incomeCents += t.amountCents;
    }
    return { expenseCents, incomeCents };
  }, [scopedTransactions]);

  const donutSlices = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of scopedTransactions) {
      if (t.type !== txType) continue;
      map.set(t.categoryId, (map.get(t.categoryId) ?? 0) + t.amountCents);
    }
    return Array.from(map.entries())
      .map(([catId, valueCents]) => {
        const cat = categoryMap.get(catId);
        return {
          id: catId,
          label: cat?.name ?? '未分类',
          icon: cat?.icon ?? '📦',
          color: cat?.color ?? '#64748B',
          valueCents,
        };
      })
      .sort((a, b) => b.valueCents - a.valueCents);
  }, [scopedTransactions, txType, categoryMap]);

  const trendItems = useMemo(() => {
    if (period === 'month') {
      const days = getDaysInMonth(month);
      const byDay = new Map<string, { expense: number; income: number }>();
      for (const t of scopedTransactions) {
        const dayKey = t.date.slice(8, 10);
        const cur = byDay.get(dayKey) ?? { expense: 0, income: 0 };
        if (t.type === 'expense') cur.expense += t.amountCents;
        else cur.income += t.amountCents;
        byDay.set(dayKey, cur);
      }
      return Array.from({ length: days }, (_, i) => {
        const d = String(i + 1).padStart(2, '0');
        const val = byDay.get(d) ?? { expense: 0, income: 0 };
        return {
          key: d,
          label: String(i + 1),
          expenseCents: val.expense,
          incomeCents: val.income,
        };
      });
    }

    const byMonth = new Map<string, { expense: number; income: number }>();
    for (const t of scopedTransactions) {
      const mKey = t.date.slice(5, 7);
      const cur = byMonth.get(mKey) ?? { expense: 0, income: 0 };
      if (t.type === 'expense') cur.expense += t.amountCents;
      else cur.income += t.amountCents;
      byMonth.set(mKey, cur);
    }
    return Array.from({ length: 12 }, (_, i) => {
      const m = String(i + 1).padStart(2, '0');
      const val = byMonth.get(m) ?? { expense: 0, income: 0 };
      return {
        key: m,
        label: `${i + 1}月`,
        expenseCents: val.expense,
        incomeCents: val.income,
      };
    });
  }, [period, month, scopedTransactions]);

  const topExpenses = useMemo(() => {
    return scopedTransactions
      .filter((t) => t.type === txType)
      .sort((a, b) => b.amountCents - a.amountCents)
      .slice(0, 8);
  }, [scopedTransactions, txType]);

  const activeTotal = txType === 'expense' ? totals.expenseCents : totals.incomeCents;
  const divisor = period === 'month' ? getDaysInMonth(month) : 12;
  const avgCents = Math.round(activeTotal / divisor);

  return (
    <div className="space-y-5">
      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="flex rounded-2xl bg-white p-1 shadow-2xs ring-1 ring-zinc-200/70 dark:bg-zinc-900 dark:ring-zinc-800">
            <button
              type="button"
              onClick={() => setPeriod('month')}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                period === 'month'
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                  : 'text-zinc-500'
              }`}
            >
              按月
            </button>
            <button
              type="button"
              onClick={() => setPeriod('year')}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                period === 'year'
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                  : 'text-zinc-500'
              }`}
            >
              按年
            </button>
          </div>

          <div className="flex items-center gap-1 rounded-2xl bg-white p-1 shadow-2xs ring-1 ring-zinc-200/70 dark:bg-zinc-900 dark:ring-zinc-800">
            <button
              type="button"
              onClick={() => onChangeMonth(shiftMonth(month, period === 'month' ? -1 : -12))}
              className="rounded-xl p-1.5 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="min-w-[88px] text-center text-xs font-semibold tabular-nums">
              {period === 'month' ? formatMonthLabel(month) : `${year}年`}
            </span>
            <button
              type="button"
              onClick={() => onChangeMonth(shiftMonth(month, period === 'month' ? 1 : 12))}
              className="rounded-xl p-1.5 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex rounded-2xl bg-white p-1 shadow-2xs ring-1 ring-zinc-200/70 dark:bg-zinc-900 dark:ring-zinc-800">
          <button
            type="button"
            onClick={() => setTxType('expense')}
            className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
              txType === 'expense'
                ? 'bg-rose-500 text-white'
                : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
            }`}
          >
            支出分析
          </button>
          <button
            type="button"
            onClick={() => setTxType('income')}
            className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
              txType === 'income'
                ? 'bg-emerald-500 text-white'
                : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
            }`}
          >
            收入分析
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-3xl bg-white p-4 shadow-2xs ring-1 ring-zinc-200/60 dark:bg-zinc-900 dark:ring-zinc-800">
          <div className="text-xs text-zinc-400">
            {period === 'month' ? '本月' : '本年'}总{txType === 'expense' ? '支出' : '收入'}
          </div>
          <div className="mt-1 text-lg font-bold tabular-nums sm:text-2xl">
            {formatCents(activeTotal, settings.defaultCurrencySymbol)}
          </div>
        </div>
        <div className="rounded-3xl bg-white p-4 shadow-2xs ring-1 ring-zinc-200/60 dark:bg-zinc-900 dark:ring-zinc-800">
          <div className="text-xs text-zinc-400">
            {period === 'month' ? '日均' : '月均'}
            {txType === 'expense' ? '支出' : '收入'}
          </div>
          <div className="mt-1 text-lg font-bold tabular-nums sm:text-2xl">
            {formatCents(avgCents, settings.defaultCurrencySymbol)}
          </div>
        </div>
        <div className="rounded-3xl bg-white p-4 shadow-2xs ring-1 ring-zinc-200/60 dark:bg-zinc-900 dark:ring-zinc-800">
          <div className="text-xs text-zinc-400">净结余</div>
          <div
            className={`mt-1 text-lg font-bold tabular-nums sm:text-2xl ${
              totals.incomeCents - totals.expenseCents >= 0
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-rose-500'
            }`}
          >
            {formatCents(
              totals.incomeCents - totals.expenseCents,
              settings.defaultCurrencySymbol,
              true,
            )}
          </div>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-3xl bg-white p-5 shadow-2xs ring-1 ring-zinc-200/60 dark:bg-zinc-900 dark:ring-zinc-800">
          <h3 className="mb-4 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            分类占比
          </h3>
          <CategoryDonutChart
            slices={donutSlices}
            totalCents={activeTotal}
            emptyText={`当前周期暂无${txType === 'expense' ? '支出' : '收入'}数据`}
          />
        </div>

        <div className="rounded-3xl bg-white p-5 shadow-2xs ring-1 ring-zinc-200/60 dark:bg-zinc-900 dark:ring-zinc-800">
          <h3 className="mb-4 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            {period === 'month' ? '每日趋势' : '月度趋势'}
          </h3>
          <TrendBarChart items={trendItems} mode={txType} />
        </div>
      </div>

      {/* Top Transactions */}
      <div className="rounded-3xl bg-white p-5 shadow-2xs ring-1 ring-zinc-200/60 dark:bg-zinc-900 dark:ring-zinc-800">
        <h3 className="mb-3 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
          大额{txType === 'expense' ? '支出' : '收入'}排行
        </h3>
        {topExpenses.length === 0 ? (
          <p className="py-6 text-center text-xs text-zinc-400">暂无记录</p>
        ) : (
          <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {topExpenses.map((tx, idx) => {
              const cat = categoryMap.get(tx.categoryId);
              return (
                <div key={tx.id} className="flex items-center justify-between py-2.5 text-sm">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="w-5 text-xs font-bold tabular-nums text-zinc-400">
                      {idx + 1}
                    </span>
                    <span className="text-lg">{cat?.icon ?? '📦'}</span>
                    <div className="min-w-0">
                      <div className="truncate font-medium text-zinc-800 dark:text-zinc-200">
                        {tx.note || cat?.name || '未分类'}
                      </div>
                      <div className="text-xs text-zinc-400">
                        {tx.date} · {cat?.name ?? '未分类'}
                      </div>
                    </div>
                  </div>
                  <span className="shrink-0 font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                    {formatCents(tx.amountCents, settings.defaultCurrencySymbol)}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
