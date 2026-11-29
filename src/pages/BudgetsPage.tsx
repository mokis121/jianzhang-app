import { AlertTriangle, Check, ChevronLeft, ChevronRight, Plus, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useLedger } from '../context/ledgerStore';
import {
  formatAmountCompact,
  formatCents,
  formatMonthLabel,
  getCurrentMonthStr,
  getDaysInMonth,
  shiftMonth,
} from '../utils/format';

interface BudgetsPageProps {
  month: string;
  onChangeMonth: (next: string) => void;
}

export function BudgetsPage({ month, onChangeMonth }: BudgetsPageProps) {
  const { transactions, categories, budgets, saveBudget, deleteBudget, settings } = useLedger();

  const [editingTotal, setEditingTotal] = useState(false);
  const [totalInput, setTotalInput] = useState('');
  const [addingCatId, setAddingCatId] = useState('');
  const [addingCatAmount, setAddingCatAmount] = useState('');
  const [todayDate] = useState(() => new Date().getDate());

  const expenseCategories = useMemo(
    () => categories.filter((c) => c.type === 'expense'),
    [categories],
  );

  const monthExpenses = useMemo(
    () => transactions.filter((t) => t.type === 'expense' && t.date.startsWith(month)),
    [transactions, month],
  );

  const totalSpentCents = useMemo(
    () => monthExpenses.reduce((sum, t) => sum + t.amountCents, 0),
    [monthExpenses],
  );

  const spentByCategory = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of monthExpenses) {
      map.set(t.categoryId, (map.get(t.categoryId) ?? 0) + t.amountCents);
    }
    return map;
  }, [monthExpenses]);

  const effectiveTotalBudget = useMemo(() => {
    const specific = budgets.find((b) => b.month === month && b.categoryId === null);
    if (specific) return { record: specific, isOverride: true };
    const recurring = budgets.find((b) => b.month === 'default' && b.categoryId === null);
    return recurring ? { record: recurring, isOverride: false } : null;
  }, [budgets, month]);

  const categoryBudgets = useMemo(() => {
    return expenseCategories
      .map((cat) => {
        const specific = budgets.find((b) => b.month === month && b.categoryId === cat.id);
        const recurring = budgets.find((b) => b.month === 'default' && b.categoryId === cat.id);
        const budget = specific ?? recurring ?? null;
        const spentCents = spentByCategory.get(cat.id) ?? 0;
        return {
          cat,
          budget,
          isOverride: Boolean(specific),
          spentCents,
        };
      })
      .filter((item) => item.budget !== null);
  }, [expenseCategories, budgets, month, spentByCategory]);

  const unbudgetedCategories = useMemo(() => {
    const usedIds = new Set(categoryBudgets.map((b) => b.cat.id));
    return expenseCategories.filter((c) => !usedIds.has(c.id));
  }, [expenseCategories, categoryBudgets]);

  const handleSaveTotal = async () => {
    const num = Number(totalInput);
    if (!Number.isFinite(num) || num <= 0) return;
    await saveBudget('default', null, Math.round(num * 100));
    setEditingTotal(false);
  };

  const handleAddCategoryBudget = async () => {
    const targetCat = addingCatId || unbudgetedCategories[0]?.id;
    const num = Number(addingCatAmount);
    if (!targetCat || !Number.isFinite(num) || num <= 0) return;
    await saveBudget('default', targetCat, Math.round(num * 100));
    setAddingCatAmount('');
    setAddingCatId('');
  };

  const totalBudgetCents = effectiveTotalBudget?.record.amountCents ?? 0;
  const remainingCents = totalBudgetCents - totalSpentCents;
  const pct =
    totalBudgetCents > 0 ? Math.min(Math.round((totalSpentCents / totalBudgetCents) * 100), 100) : 0;

  // Daily remaining allowance if viewing current month
  const dailyAllowanceCents = useMemo(() => {
    if (totalBudgetCents <= 0 || remainingCents <= 0) return 0;
    const daysInMonth = getDaysInMonth(month);
    if (month === getCurrentMonthStr()) {
      const daysLeft = Math.max(daysInMonth - todayDate + 1, 1);
      return Math.round(remainingCents / daysLeft);
    }
    return Math.round(remainingCents / daysInMonth);
  }, [totalBudgetCents, remainingCents, month, todayDate]);

  return (
    <div className="space-y-5">
      {/* Month Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1 rounded-2xl bg-white p-1 shadow-2xs ring-1 ring-zinc-200/70 dark:bg-zinc-900 dark:ring-zinc-800">
          <button
            type="button"
            onClick={() => onChangeMonth(shiftMonth(month, -1))}
            className="rounded-xl p-1.5 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="min-w-[96px] text-center text-sm font-semibold tabular-nums">
            {formatMonthLabel(month)}
          </span>
          <button
            type="button"
            onClick={() => onChangeMonth(shiftMonth(month, 1))}
            className="rounded-xl p-1.5 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
        <span className="text-xs text-zinc-400">默认按每月循环预算生效</span>
      </div>

      {/* Overall Monthly Budget Card */}
      <div className="rounded-3xl bg-white p-6 shadow-2xs ring-1 ring-zinc-200/60 dark:bg-zinc-900 dark:ring-zinc-800">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="text-xs font-medium text-zinc-400">月度总预算</div>
            {editingTotal ? (
              <div className="mt-2 flex items-center gap-2">
                <input
                  type="number"
                  step="0.01"
                  value={totalInput}
                  onChange={(e) => setTotalInput(e.target.value)}
                  placeholder="例如 5000"
                  className="w-36 rounded-xl bg-zinc-100 px-3 py-1.5 text-base font-bold tabular-nums focus:ring-2 focus:ring-emerald-500/40 focus:outline-none dark:bg-zinc-800"
                  autoFocus
                />
                <button
                  type="button"
                  onClick={() => void handleSaveTotal()}
                  className="rounded-xl bg-emerald-500 p-2 text-white hover:bg-emerald-600"
                >
                  <Check className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <div className="mt-1 flex items-baseline gap-3">
                <span className="text-3xl font-bold tabular-nums">
                  {totalBudgetCents > 0
                    ? formatCents(totalBudgetCents, settings.defaultCurrencySymbol)
                    : '未设置'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setTotalInput(totalBudgetCents > 0 ? formatAmountCompact(totalBudgetCents) : '');
                    setEditingTotal(true);
                  }}
                  className="text-xs font-medium text-emerald-600 hover:underline dark:text-emerald-400"
                >
                  {totalBudgetCents > 0 ? '修改预算' : '立即设置'}
                </button>
                {effectiveTotalBudget && (
                  <button
                    type="button"
                    onClick={() => void deleteBudget(effectiveTotalBudget.record.id)}
                    className="text-xs text-zinc-400 hover:text-rose-500"
                  >
                    清除
                  </button>
                )}
              </div>
            )}
          </div>

          {totalBudgetCents > 0 && (
            <div className="text-right tabular-nums">
              <div className="text-xs text-zinc-400">
                {remainingCents >= 0 ? '剩余可用' : '已超支'}
              </div>
              <div
                className={`mt-1 text-xl font-bold ${
                  remainingCents >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'
                }`}
              >
                {formatCents(Math.abs(remainingCents), settings.defaultCurrencySymbol)}
              </div>
              {remainingCents > 0 && (
                <div className="text-xs text-zinc-400">
                  日均可用 {formatCents(dailyAllowanceCents, settings.defaultCurrencySymbol)}
                </div>
              )}
            </div>
          )}
        </div>

        {totalBudgetCents > 0 && (
          <div className="mt-5">
            <div className="mb-1.5 flex items-center justify-between text-xs tabular-nums">
              <span className="text-zinc-500">
                已支出 {formatCents(totalSpentCents, settings.defaultCurrencySymbol)}
              </span>
              <span className="font-semibold">{pct}%</span>
            </div>
            <div className="h-3 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  remainingCents < 0
                    ? 'bg-rose-500'
                    : pct >= 80
                      ? 'bg-amber-500'
                      : 'bg-emerald-500'
                }`}
                style={{ width: `${pct}%` }}
              />
            </div>
            {remainingCents < 0 && (
              <div className="mt-3 flex items-center gap-1.5 text-xs font-medium text-rose-500">
                <AlertTriangle className="h-4 w-4" />
                本月支出已超出总预算，注意控制后续开支
              </div>
            )}
          </div>
        )}
      </div>

      {/* Category Budgets */}
      <div className="rounded-3xl bg-white p-5 shadow-2xs ring-1 ring-zinc-200/60 dark:bg-zinc-900 dark:ring-zinc-800">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">分类预算</h3>

          {unbudgetedCategories.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={addingCatId || unbudgetedCategories[0]?.id}
                onChange={(e) => setAddingCatId(e.target.value)}
                className="rounded-xl bg-zinc-100 px-2.5 py-1.5 text-xs font-medium dark:bg-zinc-800"
              >
                {unbudgetedCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.icon} {c.name}
                  </option>
                ))}
              </select>
              <input
                type="number"
                step="0.01"
                value={addingCatAmount}
                onChange={(e) => setAddingCatAmount(e.target.value)}
                placeholder="月预算金额"
                className="w-28 rounded-xl bg-zinc-100 px-2.5 py-1.5 text-xs tabular-nums focus:outline-none dark:bg-zinc-800"
              />
              <button
                type="button"
                onClick={() => void handleAddCategoryBudget()}
                className="flex items-center gap-1 rounded-xl bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-zinc-800 dark:bg-emerald-500 dark:text-zinc-950"
              >
                <Plus className="h-3.5 w-3.5" />
                添加
              </button>
            </div>
          )}
        </div>

        {categoryBudgets.length === 0 ? (
          <p className="py-8 text-center text-xs text-zinc-400">
            还没有设置分类预算，可在上方选择「餐饮」「交通」等分类单独设定每月上限
          </p>
        ) : (
          <div className="space-y-4">
            {categoryBudgets.map(({ cat, budget, spentCents }) => {
              const limit = budget!.amountCents;
              const catPct = Math.min(Math.round((spentCents / limit) * 100), 100);
              const over = spentCents > limit;
              return (
                <div key={cat.id} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <span className="text-base">{cat.icon}</span>
                      <span className="font-semibold text-zinc-800 dark:text-zinc-200">
                        {cat.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 tabular-nums">
                      <span className={over ? 'font-semibold text-rose-500' : 'text-zinc-500'}>
                        {formatCents(spentCents)} / {formatCents(limit)}
                      </span>
                      <button
                        type="button"
                        onClick={() => void deleteBudget(budget!.id)}
                        className="text-zinc-400 hover:text-rose-500"
                        aria-label="删除分类预算"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                    <div
                      className={`h-full rounded-full transition-all ${
                        over ? 'bg-rose-500' : catPct >= 80 ? 'bg-amber-500' : 'bg-emerald-500'
                      }`}
                      style={{ width: `${catPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
