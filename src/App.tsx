import {
  BarChart3,
  CheckCircle2,
  Cloud,
  CloudOff,
  FileUp,
  ListOrdered,
  PiggyBank,
  Plus,
  RefreshCw,
  Settings,
  Sparkles,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { QuickEntryModal } from './components/QuickEntryModal';
import { useLedger } from './context/ledgerStore';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { BudgetsPage } from './pages/BudgetsPage';
import { ImportPage } from './pages/ImportPage';
import { SettingsPage } from './pages/SettingsPage';
import { TransactionsPage } from './pages/TransactionsPage';
import type { Transaction } from './types/ledger';
import { getCurrentMonthStr } from './utils/format';

type NavTab = 'transactions' | 'analytics' | 'budgets' | 'import' | 'settings';

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: typeof ListOrdered }> = [
  { id: 'transactions', label: '明细', icon: ListOrdered },
  { id: 'analytics', label: '统计', icon: BarChart3 },
  { id: 'budgets', label: '预算', icon: PiggyBank },
  { id: 'import', label: '导入', icon: FileUp },
  { id: 'settings', label: '设置', icon: Settings },
];

export default function App() {
  const { ready, syncStatus, triggerSync, settings } = useLedger();

  const [tab, setTab] = useState<NavTab>('transactions');
  const [month, setMonth] = useState<string>(getCurrentMonthStr);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [globalToast, setGlobalToast] = useState<string | null>(null);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = (msg: string) => {
    setGlobalToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setGlobalToast(null), 1800);
  };

  const openNewEntry = () => {
    setEditingTx(null);
    setModalOpen(true);
  };

  const openEditEntry = (tx: Transaction) => {
    setEditingTx(tx);
    setModalOpen(true);
  };

  // Global desktop keyboard shortcuts: N = New Entry, / = Focus search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (modalOpen) return;
      const activeTag = (document.activeElement?.tagName ?? '').toLowerCase();
      if (activeTag === 'input' || activeTag === 'textarea' || activeTag === 'select') return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        openNewEntry();
      } else if (e.key === '/') {
        e.preventDefault();
        setTab('transactions');
        window.setTimeout(() => searchInputRef.current?.focus(), 40);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalOpen]);

  if (!ready) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#F5F5F7] dark:bg-zinc-950">
        <div className="flex flex-col items-center gap-3 text-zinc-500">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500 text-white shadow-md">
            <Sparkles className="h-6 w-6" />
          </div>
          <span className="text-xs font-medium">正在加载本地账本...</span>
        </div>
      </div>
    );
  }

  const isSyncConfigured = Boolean(
    settings.githubToken.trim() && settings.githubOwner.trim() && settings.githubRepo.trim(),
  );

  const syncBadgeLabel =
    syncStatus.state === 'syncing'
      ? '同步中...'
      : syncStatus.state === 'offline'
        ? '离线本地模式'
        : syncStatus.state === 'synced'
          ? '已同步至 GitHub'
          : syncStatus.state === 'error'
            ? '同步需检查'
            : isSyncConfigured
              ? '点击同步 GitHub'
              : '纯本地模式';

  return (
    <div className="min-h-dvh bg-[#F5F5F7] text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100 md:flex">
      {/* Desktop Left Sidebar */}
      <aside className="hidden md:sticky md:top-0 md:flex md:h-dvh md:w-64 md:shrink-0 md:flex-col md:justify-between md:border-r md:border-zinc-200/70 md:bg-white/80 md:p-4 md:backdrop-blur-xl dark:md:border-zinc-800/80 dark:md:bg-zinc-900/70">
        <div className="space-y-6">
          <div className="flex items-center gap-2.5 px-2 pt-1">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500 text-white shadow-xs">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-bold tracking-tight">简账</div>
              <div className="text-[11px] text-zinc-400">PC · iOS 极简账本</div>
            </div>
          </div>

          <button
            type="button"
            onClick={openNewEntry}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-600 active:scale-[0.98]"
          >
            <Plus className="h-4 w-4" />
            记一笔 (N)
          </button>

          <nav className="space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`flex w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-medium transition ${
                    active
                      ? 'bg-zinc-900 text-white shadow-xs dark:bg-zinc-100 dark:text-zinc-900'
                      : 'text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800/70 dark:hover:text-zinc-200'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Sync Status Card */}
        <button
          type="button"
          onClick={() => {
            if (!isSyncConfigured) {
              setTab('settings');
            } else {
              void triggerSync();
            }
          }}
          className="flex items-center gap-2.5 rounded-2xl bg-zinc-100/80 p-3 text-left transition hover:bg-zinc-200/70 dark:bg-zinc-800/60 dark:hover:bg-zinc-800"
        >
          <div className="shrink-0">
            {syncStatus.state === 'syncing' ? (
              <RefreshCw className="h-4 w-4 animate-spin text-emerald-500" />
            ) : syncStatus.state === 'offline' ? (
              <CloudOff className="h-4 w-4 text-zinc-400" />
            ) : syncStatus.state === 'synced' ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-500" />
            ) : (
              <Cloud className="h-4 w-4 text-zinc-500" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-xs font-semibold text-zinc-800 dark:text-zinc-200">
              {syncBadgeLabel}
            </div>
            <div className="truncate text-[11px] text-zinc-400">
              {syncStatus.accountLabel || 'IndexedDB 本地优先'}
            </div>
          </div>
        </button>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-h-dvh flex-1 flex-col">
        {/* Mobile Top Header */}
        <header className="safe-pt sticky top-0 z-30 flex items-center justify-between border-b border-zinc-200/60 bg-[#F5F5F7]/85 px-4 pb-2.5 backdrop-blur-xl dark:border-zinc-800/70 dark:bg-zinc-950/85 md:hidden">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500 text-white">
              <Sparkles className="h-4 w-4" />
            </div>
            <span className="text-base font-bold tracking-tight">
              {NAV_ITEMS.find((i) => i.id === tab)?.label ?? '简账'}
            </span>
          </div>

          <button
            type="button"
            onClick={() => {
              if (!isSyncConfigured) setTab('settings');
              else void triggerSync();
            }}
            className="flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-xs font-medium text-zinc-600 shadow-2xs ring-1 ring-zinc-200/70 transition active:scale-95 active:bg-zinc-100 dark:bg-zinc-900 dark:text-zinc-300 dark:ring-zinc-800"
          >
            {syncStatus.state === 'syncing' ? (
              <RefreshCw className="h-3 w-3 animate-spin text-emerald-500" />
            ) : syncStatus.state === 'offline' ? (
              <CloudOff className="h-3 w-3 text-zinc-400" />
            ) : (
              <Cloud
                className={`h-3 w-3 ${
                  syncStatus.state === 'synced' ? 'text-emerald-500' : 'text-zinc-400'
                }`}
              />
            )}
            <span>{syncStatus.state === 'synced' ? '已同步' : '同步'}</span>
          </button>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-4 pb-28 md:px-8 md:py-7">
          {tab === 'transactions' && (
            <TransactionsPage
              month={month}
              onChangeMonth={setMonth}
              onOpenNew={openNewEntry}
              onEditTx={openEditEntry}
              searchInputRef={searchInputRef}
            />
          )}
          {tab === 'analytics' && <AnalyticsPage month={month} onChangeMonth={setMonth} />}
          {tab === 'budgets' && <BudgetsPage month={month} onChangeMonth={setMonth} />}
          {tab === 'import' && <ImportPage />}
          {tab === 'settings' && <SettingsPage />}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar with Elevated '+' Quick Entry Button */}
      <nav className="safe-pb fixed right-0 bottom-0 left-0 z-40 flex items-center justify-around border-t border-zinc-200/70 bg-white/90 px-2 pt-1.5 backdrop-blur-xl dark:border-zinc-800/80 dark:bg-zinc-900/90 md:hidden">
        <MobileNavBtn
          label="明细"
          icon={ListOrdered}
          active={tab === 'transactions'}
          onClick={() => setTab('transactions')}
        />
        <MobileNavBtn
          label="统计"
          icon={BarChart3}
          active={tab === 'analytics'}
          onClick={() => setTab('analytics')}
        />

        <button
          type="button"
          onClick={openNewEntry}
          className="-mt-6 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500 text-white shadow-lg shadow-emerald-500/30 transition duration-100 active:scale-90 active:brightness-95"
          aria-label="记一笔"
        >
          <Plus className="h-7 w-7" />
        </button>

        <MobileNavBtn
          label="预算"
          icon={PiggyBank}
          active={tab === 'budgets'}
          onClick={() => setTab('budgets')}
        />
        <MobileNavBtn
          label="设置"
          icon={Settings}
          active={tab === 'settings' || tab === 'import'}
          onClick={() => setTab(tab === 'settings' ? 'import' : 'settings')}
          badge={tab === 'import' ? '导入' : undefined}
        />
      </nav>

      {globalToast && (
        <div className="animate-toast-pop pointer-events-none fixed top-16 left-1/2 z-[60] flex items-center gap-1.5 rounded-full bg-zinc-900/90 px-4 py-2 text-xs font-medium text-white shadow-lg backdrop-blur-md dark:bg-zinc-100/95 dark:text-zinc-900 md:top-6">
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 dark:text-emerald-600" />
          <span>{globalToast}</span>
        </div>
      )}

      <QuickEntryModal
        open={modalOpen}
        editingTx={editingTx}
        onNotify={showToast}
        onClose={() => {
          setModalOpen(false);
          setEditingTx(null);
        }}
      />
    </div>
  );
}

function MobileNavBtn({
  label,
  icon: Icon,
  active,
  onClick,
  badge,
}: {
  label: string;
  icon: typeof ListOrdered;
  active: boolean;
  onClick: () => void;
  badge?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex min-w-[56px] flex-col items-center gap-0.5 rounded-2xl px-2 py-1.5 text-[10px] font-medium transition duration-100 active:scale-90 active:bg-zinc-100 dark:active:bg-zinc-800 ${
        active ? 'text-emerald-600 dark:text-emerald-400' : 'text-zinc-400 dark:text-zinc-500'
      }`}
    >
      <Icon className="h-5 w-5" />
      <span>{badge ?? label}</span>
    </button>
  );
}
