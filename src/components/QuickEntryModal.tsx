import { Calendar, Check, Delete, History, Plus, Tag, Trash2, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLedger } from '../context/ledgerStore';
import type { Transaction, TransactionType } from '../types/ledger';
import { evaluateExpression, expressionToCents, hasPendingOperator } from '../utils/calculator';
import {
  formatAmountCompact,
  getNowTimeStr,
  getTodayDateStr,
  getYesterdayDateStr,
} from '../utils/format';
import { getNoteSuggestions } from '../utils/noteSuggestions';

interface QuickEntryModalProps {
  open: boolean;
  editingTx: Transaction | null;
  onClose: () => void;
  onNotify?: (message: string) => void;
}

export function QuickEntryModal({ open, editingTx, onClose, onNotify }: QuickEntryModalProps) {
  if (!open) return null;
  return (
    <QuickEntryDialog
      key={editingTx?.id ?? 'new'}
      editingTx={editingTx}
      onClose={onClose}
      onNotify={onNotify}
    />
  );
}

function QuickEntryDialog({
  editingTx,
  onClose,
  onNotify,
}: {
  editingTx: Transaction | null;
  onClose: () => void;
  onNotify?: (message: string) => void;
}) {
  const { categories, transactions, addTx, editTx, deleteTx, settings } = useLedger();

  const initialType: TransactionType = editingTx?.type ?? 'expense';
  const [type, setType] = useState<TransactionType>(initialType);
  const [expr, setExpr] = useState(() =>
    editingTx ? formatAmountCompact(editingTx.amountCents) : '',
  );
  const [categoryId, setCategoryId] = useState(() => {
    if (editingTx) return editingTx.categoryId;
    return categories.find((c) => c.type === initialType)?.id ?? '';
  });
  const [date, setDate] = useState(() => editingTx?.date ?? getTodayDateStr());
  const [time] = useState(() => editingTx?.time ?? getNowTimeStr());
  const [note, setNote] = useState(() => editingTx?.note ?? '');
  const [tagsText, setTagsText] = useState(() => (editingTx ? editingTx.tags.join(' ') : ''));
  const [showTagsInput, setShowTagsInput] = useState(() => Boolean(editingTx?.tags.length));
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const noteInputRef = useRef<HTMLInputElement>(null);

  const filteredCategories = useMemo(
    () => categories.filter((c) => c.type === type),
    [categories, type],
  );

  const noteSuggestions = useMemo(
    () => getNoteSuggestions(transactions, categoryId, type, note, 8),
    [transactions, categoryId, type, note],
  );

  const handleDeleteCurrent = useCallback(async () => {
    if (!editingTx) return;
    if (!window.confirm('确认删除这笔账单吗？')) return;
    setSaving(true);
    try {
      await deleteTx(editingTx.id);
      onNotify?.('已删除账单');
      onClose();
    } finally {
      setSaving(false);
    }
  }, [editingTx, deleteTx, onNotify, onClose]);

  const handleTypeChange = useCallback(
    (nextType: TransactionType) => {
      setType(nextType);
      const nextCats = categories.filter((c) => c.type === nextType);
      if (!nextCats.some((c) => c.id === categoryId)) {
        setCategoryId(nextCats[0]?.id ?? '');
      }
    },
    [categories, categoryId],
  );

  const evaluated = useMemo(() => evaluateExpression(expr), [expr]);
  const isMathPending = useMemo(() => hasPendingOperator(expr), [expr]);

  const appendChar = useCallback((ch: string) => {
    setErrorMsg(null);
    setExpr((prev) => {
      const operators = ['+', '-', '*', '/'];
      if (operators.includes(ch)) {
        if (!prev) return ch === '-' ? '-' : '';
        const last = prev[prev.length - 1];
        if (operators.includes(last)) {
          return prev.slice(0, -1) + ch;
        }
        return prev + ch;
      }

      if (ch === '.') {
        const lastSegment = prev.split(/[+\-*/]/).pop() ?? '';
        if (lastSegment.includes('.')) return prev;
        return lastSegment === '' ? prev + '0.' : prev + '.';
      }

      // Limit decimal precision to 2 digits in current operand
      const lastSegment = prev.split(/[+\-*/]/).pop() ?? '';
      const dotIdx = lastSegment.indexOf('.');
      if (dotIdx !== -1 && lastSegment.length - dotIdx > 2) {
        return prev;
      }

      if (prev.length >= 24) return prev;
      return prev + ch;
    });
  }, []);

  const handleBackspace = useCallback(() => {
    setErrorMsg(null);
    setExpr((prev) => prev.slice(0, -1));
  }, []);

  const handleEvaluateInPlace = useCallback(() => {
    const val = evaluateExpression(expr);
    if (val !== null) {
      setExpr(String(val));
    }
  }, [expr]);

  const handleSave = useCallback(
    async (keepOpen = false) => {
      const amountCents = expressionToCents(expr);
      if (!amountCents) {
        setErrorMsg('请输入大于 0 的有效金额');
        return;
      }
      if (!categoryId) {
        setErrorMsg('请选择分类');
        return;
      }

      setSaving(true);
      setErrorMsg(null);
      const parsedTags = tagsText
        .split(/[\s,，]+/)
        .map((s) => s.trim().replace(/^#/, ''))
        .filter(Boolean);

      try {
        if (editingTx) {
          await editTx(editingTx.id, {
            type,
            amountCents,
            categoryId,
            date,
            time,
            note,
            tags: parsedTags,
          });
          onNotify?.(`已更新 ${settings.defaultCurrencySymbol}${(amountCents / 100).toFixed(2)}`);
          onClose();
        } else {
          await addTx({
            type,
            amountCents,
            categoryId,
            date,
            time,
            note,
            tags: parsedTags,
            source: 'manual',
          });
          if (keepOpen) {
            setExpr('');
            setNote('');
            setTagsText('');
            setToast('已记一笔，继续输入下一笔');
            window.setTimeout(() => setToast(null), 1800);
          } else {
            onNotify?.(`已记一笔 ${settings.defaultCurrencySymbol}${(amountCents / 100).toFixed(2)}`);
            onClose();
          }
        }
      } finally {
        setSaving(false);
      }
    },
    [expr, categoryId, tagsText, editingTx, editTx, type, date, time, note, onNotify, settings.defaultCurrencySymbol, onClose, addTx],
  );

  // Desktop physical keyboard support when modal is open
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }

      const activeTag = (document.activeElement?.tagName ?? '').toLowerCase();
      const isTypingText = activeTag === 'input' || activeTag === 'textarea';

      if (e.key === 'Enter') {
        if (isMathPending && !isTypingText) {
          e.preventDefault();
          handleEvaluateInPlace();
          return;
        }
        e.preventDefault();
        void handleSave(e.shiftKey);
        return;
      }

      if (isTypingText) return;

      if ((e.key >= '0' && e.key <= '9') || e.key === '.' || e.key === '+' || e.key === '-' || e.key === '*' || e.key === '/') {
        e.preventDefault();
        appendChar(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleBackspace();
      } else if (e.key === '=') {
        e.preventDefault();
        handleEvaluateInPlace();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, isMathPending, handleEvaluateInPlace, handleSave, appendChar, handleBackspace]);

  const today = getTodayDateStr();
  const yesterday = getYesterdayDateStr();

  const hasUnsavedInput = !editingTx && (expr.trim().length > 0 || note.trim().length > 0);

  const handleBackdropClick = () => {
    if (hasUnsavedInput) {
      setToast('已输入内容，请点右上角关闭或完成');
      window.setTimeout(() => setToast(null), 1600);
      return;
    }
    onClose();
  };

  return (
    <div className="animate-fade-in fixed inset-0 z-50 flex items-end justify-center bg-black/40 backdrop-blur-[2px] md:items-center md:p-4">
      <div className="absolute inset-0" onClick={handleBackdropClick} />

      <div className="animate-sheet-up relative z-10 flex max-h-[94dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl dark:bg-zinc-900 md:max-w-lg md:rounded-3xl md:border md:border-zinc-200/80 dark:md:border-zinc-800">
        {/* Header: Type switcher & Close */}
        <div className="flex items-center justify-between border-b border-zinc-100 px-4 py-3 dark:border-zinc-800">
          <div className="flex rounded-xl bg-zinc-100 p-1 dark:bg-zinc-800">
            <button
              type="button"
              onClick={() => handleTypeChange('expense')}
              className={`rounded-lg px-4 py-1.5 text-sm font-semibold transition active:scale-95 ${
                type === 'expense'
                  ? 'bg-white text-rose-600 shadow-xs dark:bg-zinc-900 dark:text-rose-400'
                  : 'text-zinc-500 hover:text-zinc-800 dark:text-zinc-400'
              }`}
            >
              支出
            </button>
            <button
              type="button"
              onClick={() => handleTypeChange('income')}
              className={`rounded-lg px-4 py-1.5 text-sm font-semibold transition active:scale-95 ${
                type === 'income'
                  ? 'bg-white text-emerald-600 shadow-xs dark:bg-zinc-900 dark:text-emerald-400'
                  : 'text-zinc-500 hover:text-zinc-800 dark:text-zinc-400'
              }`}
            >
              收入
            </button>
          </div>

          <div className="flex items-center gap-2">
            {toast && (
              <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                {toast}
              </span>
            )}
            <button
              type="button"
              onClick={onClose}
              className="flex h-10 w-10 items-center justify-center rounded-full text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-700 active:scale-90 active:bg-zinc-200 dark:hover:bg-zinc-800 dark:hover:text-zinc-200 dark:active:bg-zinc-700"
              aria-label="关闭"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Amount Banner */}
        <div className="flex items-baseline justify-between bg-zinc-50/70 px-5 py-3 dark:bg-zinc-950/50">
          <span
            className={`text-xl font-bold ${
              type === 'expense' ? 'text-rose-500' : 'text-emerald-500'
            }`}
          >
            {settings.defaultCurrencySymbol}
          </span>
          <div className="flex flex-col items-end">
            <div className="min-h-[2.25rem] text-right text-3xl font-bold tracking-tight tabular-nums text-zinc-900 dark:text-zinc-50">
              {expr || '0.00'}
            </div>
            {isMathPending && evaluated !== null && (
              <div className="text-xs font-medium tabular-nums text-zinc-400">
                = {settings.defaultCurrencySymbol}
                {evaluated.toFixed(2)}
              </div>
            )}
          </div>
        </div>

        {errorMsg && (
          <div className="bg-rose-50 px-5 py-1.5 text-xs font-medium text-rose-600 dark:bg-rose-950/50 dark:text-rose-400">
            {errorMsg}
          </div>
        )}

        {/* Categories Grid */}
        <div className="max-h-44 overflow-y-auto px-4 py-3 md:max-h-52">
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
            {filteredCategories.map((cat) => {
              const selected = cat.id === categoryId;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategoryId(cat.id)}
                  className={`flex flex-col items-center gap-1 rounded-2xl px-1.5 py-2.5 transition duration-100 active:scale-95 ${
                    selected
                      ? 'bg-zinc-900 text-white shadow-sm dark:bg-emerald-500 dark:text-zinc-950'
                      : 'bg-zinc-100/80 text-zinc-700 hover:bg-zinc-200/70 active:bg-zinc-200 dark:bg-zinc-800/70 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:active:bg-zinc-700'
                  }`}
                >
                  <span className="text-xl leading-none">{cat.icon}</span>
                  <span className="w-full truncate text-center text-[11px] font-medium">
                    {cat.name}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Date, Note & Tags Row */}
        <div className="space-y-2 border-t border-zinc-100 px-4 py-2.5 dark:border-zinc-800">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setDate(today)}
              className={`rounded-full px-3 py-1.5 text-xs font-medium transition active:scale-95 ${
                date === today
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : 'bg-zinc-100 text-zinc-600 active:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-400'
              }`}
            >
              今天
            </button>
            <button
              type="button"
              onClick={() => setDate(yesterday)}
              className={`rounded-full px-3 py-1.5 text-xs font-medium transition active:scale-95 ${
                date === yesterday
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : 'bg-zinc-100 text-zinc-600 active:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-400'
              }`}
            >
              昨天
            </button>
            <label className="relative flex cursor-pointer items-center gap-1 rounded-full bg-zinc-100 px-3 py-1.5 text-xs font-medium text-zinc-600 transition active:scale-95 dark:bg-zinc-800 dark:text-zinc-300">
              <Calendar className="h-3.5 w-3.5" />
              <input
                type="date"
                value={date}
                onChange={(e) => e.target.value && setDate(e.target.value)}
                className="bg-transparent text-xs focus:outline-none"
              />
            </label>
            <button
              type="button"
              onClick={() => setShowTagsInput((v) => !v)}
              className={`ml-auto flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium transition active:scale-95 ${
                showTagsInput || tagsText
                  ? 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-300'
                  : 'bg-zinc-100 text-zinc-500 active:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-400'
              }`}
            >
              <Tag className="h-3 w-3" />
              标签
            </button>
          </div>

          {noteSuggestions.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              <History className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
              {noteSuggestions.map((item) => {
                const isActive = note.trim() === item;
                return (
                  <button
                    key={item}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => setNote(item)}
                    className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-medium transition active:scale-95 ${
                      isActive
                        ? 'bg-emerald-500 text-white'
                        : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200 active:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700'
                    }`}
                  >
                    {item}
                  </button>
                );
              })}
            </div>
          )}

          <input
            ref={noteInputRef}
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="写点备注（如：瑞幸咖啡、周末聚餐...）"
            className="w-full rounded-xl bg-zinc-100/80 px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:ring-2 focus:ring-emerald-500/40 focus:outline-none dark:bg-zinc-800/80 dark:text-zinc-100"
          />

          {showTagsInput && (
            <input
              type="text"
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              placeholder="输入标签，用空格隔开（如：出差 可报销）"
              className="w-full rounded-xl bg-indigo-50/70 px-3 py-1.5 text-xs text-zinc-900 placeholder:text-zinc-400 focus:ring-2 focus:ring-indigo-500/40 focus:outline-none dark:bg-indigo-950/30 dark:text-zinc-100"
            />
          )}
        </div>

        {/* Tactile Calculator Keypad */}
        <div className="safe-pb grid grid-cols-4 gap-1.5 border-t border-zinc-100 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-zinc-950">
          {['7', '8', '9'].map((k) => (
            <KeypadBtn key={k} label={k} onClick={() => appendChar(k)} />
          ))}
          <button
            type="button"
            onClick={handleBackspace}
            className="flex h-12 items-center justify-center rounded-2xl bg-zinc-200/70 text-zinc-700 active:scale-95 dark:bg-zinc-800 dark:text-zinc-200"
            aria-label="退格"
          >
            <Delete className="h-5 w-5" />
          </button>

          {['4', '5', '6'].map((k) => (
            <KeypadBtn key={k} label={k} onClick={() => appendChar(k)} />
          ))}
          <KeypadBtn label="+" variant="op" onClick={() => appendChar('+')} />

          {['1', '2', '3'].map((k) => (
            <KeypadBtn key={k} label={k} onClick={() => appendChar(k)} />
          ))}
          <KeypadBtn label="-" variant="op" onClick={() => appendChar('-')} />

          <KeypadBtn label="." onClick={() => appendChar('.')} />
          <KeypadBtn label="0" onClick={() => appendChar('0')} />

          {!editingTx ? (
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave(true)}
              className="flex h-13 items-center justify-center gap-1 rounded-2xl bg-zinc-200/80 text-xs font-semibold text-zinc-800 transition active:scale-95 active:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-100 dark:active:bg-zinc-700 md:h-12"
            >
              <Plus className="h-3.5 w-3.5" />
              再记
            </button>
          ) : (
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleDeleteCurrent()}
              className="flex h-13 items-center justify-center gap-1 rounded-2xl bg-rose-50 text-xs font-semibold text-rose-600 transition active:scale-95 active:bg-rose-100 disabled:opacity-50 dark:bg-rose-950/60 dark:text-rose-400 dark:active:bg-rose-900 md:h-12"
              aria-label="删除账单"
            >
              <Trash2 className="h-3.5 w-3.5" />
              删除
            </button>
          )}

          {isMathPending ? (
            <button
              type="button"
              onClick={handleEvaluateInPlace}
              className="flex h-13 items-center justify-center rounded-2xl bg-amber-500 text-lg font-bold text-white shadow-sm transition active:scale-95 active:brightness-95 md:h-12"
            >
              =
            </button>
          ) : (
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave(false)}
              className={`flex h-13 items-center justify-center gap-1 rounded-2xl text-sm font-semibold text-white shadow-sm transition active:scale-95 active:brightness-95 md:h-12 ${
                type === 'expense'
                  ? 'bg-rose-500 hover:bg-rose-600'
                  : 'bg-emerald-500 hover:bg-emerald-600'
              }`}
            >
              <Check className="h-4 w-4" />
              完成
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function KeypadBtn({
  label,
  variant = 'num',
  onClick,
}: {
  label: string;
  variant?: 'num' | 'op';
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex h-13 items-center justify-center rounded-2xl text-lg font-semibold tabular-nums transition duration-75 active:scale-95 md:h-12 ${
        variant === 'op'
          ? 'bg-zinc-200/70 text-zinc-800 hover:bg-zinc-200 active:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-200 dark:active:bg-zinc-700'
          : 'bg-white text-zinc-900 shadow-2xs hover:bg-zinc-100/80 active:bg-zinc-200/80 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800/90 dark:active:bg-zinc-700'
      }`}
    >
      {label}
    </button>
  );
}
