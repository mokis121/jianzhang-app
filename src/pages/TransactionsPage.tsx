import {
  ChevronLeft,
  ChevronRight,
  Download,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { CategoryDonutChart } from '../components/Charts';
import { useLedger } from '../context/ledgerStore';
import { exportTransactionsCsv } from '../db/repository';
import type { Transaction, TransactionType } from '../types/ledger';
import {
  formatCents,
  formatDateGroupLabel,
  formatMonthLabel,
  shiftMonth,
} from '../utils/format';

interface TransactionsPageProps {
  month: string;
  onChangeMonth: (next: string) => void;
  onOpenNew: () => void;
  onEditTx: (tx: Transaction) => void;
  searchInputRef?: React.RefObject<HTMLInputElement | null>;
}

export function TransactionsPage({
  month,
  onChangeMonth,
  onOpenNew,
  onEditTx,
  searchInputRef,
}: TransactionsPageProps) {
  const { transactions, categoryMap, categories, budgets, deleteTx, settings } = useLedger();

  const [query, setQuery] = useState('');
  const [filterType, setFilterType] = useState<'all' | TransactionType>('all');
  const [filterCategoryId, setFilterCategoryId] = useState<string>('all');

  const monthTransactions = useMemo(
    () => transactions.filter((t) => t.date.startsWith(month)),
    [transactions, month],
  );

  const summary = useMemo(() => {
    let expenseCents = 0;
    let incomeCents = 0;
    for (const t of monthTransactions) {
      if (t.type === 'expense') expenseCents += t.amountCents;
      else incomeCents += t.amountCents;
    }
    return {
      expenseCents,
      incomeCents,
      netCents: incomeCents - expenseCents,
      count: monthTransactions.length,
    };
  }, [monthTransactions]);

  const monthBudgetCents = useMemo(() => {
    const specific = budgets.find((b) => b.month === month && b.categoryId === null);
    if (specific) return specific.amountCents;
    const recurring = budgets.find((b) => b.month === 'default' && b.categoryId === null);
    return recurring?.amountCents ?? 0;
  }, [budgets, month]);

  const filteredTransactions = useMemo(() => {
    const q = query.trim().toLowerCase();
    return monthTransactions.filter((t) => {
      if (filterType !== 'all' && t.type !== filterType) return false;
      if (filterCategoryId !== 'all' && t.categoryId !== filterCategoryId) return false;
      if (!q) return true;
      const catName = categoryMap.get(t.categoryId)?.name ?? '';
      return (
        t.note.toLowerCase().includes(q) ||
        catName.toLowerCase().includes(q) ||
        t.tags.some((tag) => tag.toLowerCase().includes(q)) ||
        (t.amountCents / 100).toFixed(2).includes(q)
      );
    });
  }, [monthTransactions, filterType, filterCategoryId, query, categoryMap]);

  const groupedByDate = useMemo(() => {
    const groups = new Map<
      string,
      { date: string; expenseCents: number; incomeCents: number; items: Transaction[] }
    >();
    for (const t of filteredTransactions) {
      const existing = groups.get(t.date);
      if (existing) {
        existing.items.push(t);
        if (t.type === 'expense') existing.expenseCents += t.amountCents;
        else existing.incomeCents += t.amountCents;
      } else {
        groups.set(t.date, {
          date: t.date,
          expenseCents: t.type === 'expense' ? t.amountCents : 0,
          incomeCents: t.type === 'income' ? t.amountCents : 0,
          items: [t],
        });
      }
    }
    return Array.from(groups.values()).sort((a, b) => b.date.localeCompare(a.date));
  }, [filteredTransactions]);

  const miniDonutSlices = useMemo(() => {
    const totals = new Map<string, number>();
    for (const t of monthTransactions) {
      if (t.type !== 'expense') continue;
      totals.set(t.categoryId, (totals.get(t.categoryId) ?? 0) + t.amountCents);
    }
    return Array.from(totals.entries())
      .map(([catId, valueCents]) => {
        const cat = categoryMap.get(catId);
        return {
          id: catId,
          label: cat?.name ?? '其他',
          icon: cat?.icon ?? '📦',
          color: cat?.color ?? '#64748B',
          valueCents,
        };
      })
      .sort((a, b) => b.valueCents - a.valueCents)
      .slice(0, 6);
  }, [monthTransactions, categoryMap]);

  const handleExportMonthCsv = async () => {
    const csv = await exportTransactionsCsv(filteredTransactions, categoryMap);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `简账_${month}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const budgetPct =
    monthBudgetCents > 0 ? Math.min(Math.round((summary.expenseCents / monthBudgetCents) * 100), 100) : 0;
  const isOverBudget = monthBudgetCents > 0 && summary.expenseCents > monthBudgetCents;

  return (
    <div className="space-y-5">
      {/* Month Bar & Quick Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 rounded-2xl bg-white p-1 shadow-2xs ring-1 ring-zinc-200/70 dark:bg-zinc-900 dark:ring-zinc-800">
          <button
            type="button"
            onClick={() => onChangeMonth(shiftMonth(month, -1))}
            className="rounded-xl p-1.5 text-zinc-500 transition hover:bg-zinc-100 dark:hover:bg-zinc-800"
            aria-label="上个月"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="min-w-[96px] text-center text-sm font-semibold tabular-nums">
            {formatMonthLabel(month)}
          </span>
          <button
            type="button"
            onClick={() => onChangeMonth(shiftMonth(month, 1))}
            className="rounded-xl p-1.5 text-zinc-500 transition hover:bg-zinc-100 dark:hover:bg-zinc-800"
            aria-label="下个月"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void handleExportMonthCsv()}
            className="flex items-center gap-1.5 rounded-xl bg-white px-3 py-2 text-xs font-medium text-zinc-700 shadow-2xs ring-1 ring-zinc-200/70 transition hover:bg-zinc-50 dark:bg-zinc-900 dark:text-zinc-200 dark:ring-zinc-800 dark:hover:bg-zinc-800"
          >
            <Download className="h-3.5 w-3.5" />
            导出本月 CSV
          </button>
          <button
            type="button"
            onClick={onOpenNew}
            className="hidden items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-600 md:flex"
          >
            <Plus className="h-4 w-4" />
            记一笔 (N)
          </button>
        </div>
      </div>

      {/* Desktop Dual-Column Layout: Left/Top Summary + Right/Main Ledger List */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Left Dashboard Column */}
        <div className="space-y-4 xl:col-span-4">
          <div className="rounded-3xl bg-white p-5 shadow-2xs ring-1 ring-zinc-200/60 dark:bg-zinc-900 dark:ring-zinc-800">
            <div className="text-xs font-medium text-zinc-400">本月支出</div>
            <div className="mt-1 text-3xl font-bold tracking-tight tabular-nums text-zinc-900 dark:text-zinc-50">
              {formatCents(summary.expenseCents, settings.defaultCurrencySymbol)}
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 border-t border-zinc-100 pt-4 dark:border-zinc-800">
              <div>
                <div className="text-xs text-zinc-400">本月收入</div>
                <div className="mt-0.5 text-base font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                  {formatCents(summary.incomeCents, settings.defaultCurrencySymbol)}
                </div>
              </div>
              <div>
                <div className="text-xs text-zinc-400">本月结余</div>
                <div
                  className={`mt-0.5 text-base font-semibold tabular-nums ${
                    summary.netCents >= 0
                      ? 'text-zinc-900 dark:text-zinc-100'
                      : 'text-rose-500'
                  }`}
                >
                  {formatCents(summary.netCents, settings.defaultCurrencySymbol, true)}
                </div>
              </div>
            </div>

            {monthBudgetCents > 0 && (
              <div className="mt-4 border-t border-zinc-100 pt-4 dark:border-zinc-800">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-zinc-500 dark:text-zinc-400">本月预算进度</span>
                  <span
                    className={`font-semibold tabular-nums ${
                      isOverBudget ? 'text-rose-500' : 'text-zinc-700 dark:text-zinc-200'
                    }`}
                  >
                    {isOverBudget
                      ? `已超支 ${formatCents(summary.expenseCents - monthBudgetCents)}`
                      : `剩余 ${formatCents(monthBudgetCents - summary.expenseCents)}`}
                  </span>
                </div>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      isOverBudget
                        ? 'bg-rose-500'
                        : budgetPct >= 80
                          ? 'bg-amber-500'
                          : 'bg-emerald-500'
                    }`}
                    style={{ width: `${budgetPct}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          <div className="hidden rounded-3xl bg-white p-5 shadow-2xs ring-1 ring-zinc-200/60 dark:bg-zinc-900 dark:ring-zinc-800 xl:block">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                支出分类速览
              </h3>
              <span className="text-xs text-zinc-400">共 {summary.count} 笔</span>
            </div>
            <CategoryDonutChart
              slices={miniDonutSlices}
              totalCents={summary.expenseCents}
              emptyText="本月暂无支出记录"
            />
          </div>
        </div>

        {/* Right Transaction Stream */}
        <div className="space-y-4 xl:col-span-8">
          {/* Search & Filters */}
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <input
                ref={searchInputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="搜索备注、分类、标签或金额 (按 / 聚焦)"
                className="w-full rounded-2xl bg-white py-2.5 pr-4 pl-10 text-sm text-zinc-900 shadow-2xs ring-1 ring-zinc-200/70 placeholder:text-zinc-400 focus:ring-2 focus:ring-emerald-500/40 focus:outline-none dark:bg-zinc-900 dark:text-zinc-100 dark:ring-zinc-800"
              />
            </div>

            <div className="flex items-center gap-2">
              <select
                value={filterType}
                onChange={(e) => setFilterType(e.target.value as 'all' | TransactionType)}
                className="rounded-2xl bg-white px-3 py-2.5 text-xs font-medium text-zinc-700 shadow-2xs ring-1 ring-zinc-200/70 focus:outline-none dark:bg-zinc-900 dark:text-zinc-200 dark:ring-zinc-800"
              >
                <option value="all">全部收支</option>
                <option value="expense">仅看支出</option>
                <option value="income">仅看收入</option>
              </select>

              <select
                value={filterCategoryId}
                onChange={(e) => setFilterCategoryId(e.target.value)}
                className="max-w-[140px] rounded-2xl bg-white px-3 py-2.5 text-xs font-medium text-zinc-700 shadow-2xs ring-1 ring-zinc-200/70 focus:outline-none dark:bg-zinc-900 dark:text-zinc-200 dark:ring-zinc-800"
              >
                <option value="all">全部分类</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.icon} {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Grouped Ledger List */}
          {groupedByDate.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-3xl bg-white px-6 py-16 text-center shadow-2xs ring-1 ring-zinc-200/60 dark:bg-zinc-900 dark:ring-zinc-800">
              <div className="text-4xl">🧾</div>
              <p className="mt-3 text-sm font-medium text-zinc-700 dark:text-zinc-200">
                {monthTransactions.length === 0 ? '这个月还没有记账记录' : '没有匹配筛选条件的账单'}
              </p>
              <p className="mt-1 text-xs text-zinc-400">
                点击「记一笔」快速录入，或在电脑端导入微信 / 支付宝账单
              </p>
              <button
                type="button"
                onClick={onOpenNew}
                className="mt-4 flex items-center gap-1.5 rounded-2xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-emerald-600"
              >
                <Plus className="h-4 w-4" />
                立即记一笔
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {groupedByDate.map((group) => (
                <div
                  key={group.date}
                  className="overflow-hidden rounded-3xl bg-white shadow-2xs ring-1 ring-zinc-200/60 dark:bg-zinc-900 dark:ring-zinc-800"
                >
                  <div className="flex items-center justify-between border-b border-zinc-100 bg-zinc-50/70 px-4 py-2.5 text-xs dark:border-zinc-800 dark:bg-zinc-900/80">
                    <span className="font-medium text-zinc-500 dark:text-zinc-400">
                      {formatDateGroupLabel(group.date)}
                    </span>
                    <div className="flex items-center gap-3 tabular-nums text-zinc-400">
                      {group.incomeCents > 0 && (
                        <span className="text-emerald-600 dark:text-emerald-400">
                          收 {formatCents(group.incomeCents)}
                        </span>
                      )}
                      {group.expenseCents > 0 && (
                        <span>支 {formatCents(group.expenseCents)}</span>
                      )}
                    </div>
                  </div>

                  <div className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                    {group.items.map((tx) => {
                      const cat = categoryMap.get(tx.categoryId);
                      return (
                        <div
                          key={tx.id}
                          onClick={() => onEditTx(tx)}
                          className="group flex cursor-pointer items-center justify-between gap-3 px-4 py-3.5 transition duration-100 hover:bg-zinc-50/90 active:scale-[0.985] active:bg-zinc-100 dark:hover:bg-zinc-800/40 dark:active:bg-zinc-800/80"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <div
                              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-lg"
                              style={{ backgroundColor: `${cat?.color ?? '#64748B'}1A` }}
                            >
                              {cat?.icon ?? '📦'}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                                  {cat?.name ?? '未分类'}
                                </span>
                                {tx.source !== 'manual' && (
                                  <span className="rounded-md bg-zinc-100 px-1.5 py-0.5 text-[10px] font-medium text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400">
                                    {tx.source === 'wechat' ? '微信' : '支付宝'}
                                  </span>
                                )}
                                {tx.tags.map((tag) => (
                                  <span
                                    key={tag}
                                    className="hidden rounded-md bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-600 sm:inline-block dark:bg-indigo-950/60 dark:text-indigo-300"
                                  >
                                    #{tag}
                                  </span>
                                ))}
                              </div>
                              <div className="truncate text-xs text-zinc-400">
                                {tx.note || (tx.time ? `${tx.time}` : '无备注')}
                              </div>
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-2">
                            <span
                              className={`text-sm font-semibold tabular-nums ${
                                tx.type === 'income'
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-zinc-900 dark:text-zinc-100'
                              }`}
                            >
                              {tx.type === 'income' ? '+' : '-'}
                              {formatCents(tx.amountCents, settings.defaultCurrencySymbol)}
                            </span>

                            <div className="hidden items-center gap-1 opacity-0 transition group-hover:opacity-100 md:flex">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onEditTx(tx);
                                }}
                                className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-200/70 hover:text-zinc-700 dark:hover:bg-zinc-700 dark:hover:text-zinc-200"
                                aria-label="编辑"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (window.confirm('确认删除这笔账单吗？')) {
                                    void deleteTx(tx.id);
                                  }
                                }}
                                className="rounded-lg p-1.5 text-zinc-400 hover:bg-rose-100 hover:text-rose-600 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
                                aria-label="删除"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
