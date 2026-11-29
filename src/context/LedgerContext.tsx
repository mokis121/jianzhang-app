import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  bulkImportTransactions,
  createTransaction,
  ensureInitialized,
  getLastSyncInfo,
  getSettings,
  listActiveBudgets,
  listActiveCategories,
  listActiveTransactions,
  saveSettings,
  softDeleteBudget,
  softDeleteCategory,
  softDeleteTransaction,
  updateTransaction,
  upsertBudget,
  upsertCategory,
  type CreateTransactionInput,
} from '../db/repository';
import { isGitHubConfigReady, syncWithGitHub } from '../sync/githubSync';
import type { AppSettings, Budget, Category, GitHubSyncConfig, SyncStatus, Transaction } from '../types/ledger';
import { LedgerContext, type LedgerContextValue } from './ledgerStore';

function toGitHubConfig(s: AppSettings): GitHubSyncConfig {
  return {
    token: s.githubToken,
    owner: s.githubOwner,
    repo: s.githubRepo,
    branch: s.githubBranch,
    filePath: s.githubFilePath,
  };
}

export function LedgerProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [settings, setSettings] = useState<AppSettings>({
    theme: 'system',
    githubToken: '',
    githubOwner: '',
    githubRepo: '',
    githubBranch: 'main',
    githubFilePath: 'ledger-sync-v1.json',
    autoSync: true,
    defaultCurrencySymbol: '¥',
    deviceId: '',
  });
  const [syncStatus, setSyncStatus] = useState<SyncStatus>({
    state: 'idle',
    lastSyncAt: null,
    lastError: null,
    accountLabel: null,
  });

  const autoSyncTimerRef = useRef<number | null>(null);
  const syncInFlightRef = useRef(false);
  const lastAutoSyncAtRef = useRef(0);

  const refreshData = useCallback(async () => {
    const [txs, cats, bgs] = await Promise.all([
      listActiveTransactions(),
      listActiveCategories(),
      listActiveBudgets(),
    ]);
    setTransactions(txs);
    setCategories(cats);
    setBudgets(bgs);
  }, []);

  // Apply theme class to <html>
  useEffect(() => {
    const root = document.documentElement;
    const media = window.matchMedia('(prefers-color-scheme: dark)');

    const applyTheme = () => {
      const isDark =
        settings.theme === 'dark' || (settings.theme === 'system' && media.matches);
      root.classList.toggle('dark', isDark);
    };

    applyTheme();
    media.addEventListener('change', applyTheme);
    return () => media.removeEventListener('change', applyTheme);
  }, [settings.theme]);

  const triggerSync = useCallback(
    async (overrideSettings?: AppSettings): Promise<boolean> => {
      if (syncInFlightRef.current) return false;

      const effective = overrideSettings ?? settings;
      const cfg = toGitHubConfig(effective);

      if (!navigator.onLine) {
        setSyncStatus((s) => ({ ...s, state: 'offline', lastError: '当前处于离线状态，已保存在本地' }));
        return false;
      }
      if (!isGitHubConfigReady(cfg)) {
        setSyncStatus((s) => ({
          ...s,
          state: 'error',
          lastError: '尚未配置 GitHub 仓库与 Token，请前往「设置」填写',
        }));
        return false;
      }

      syncInFlightRef.current = true;
      lastAutoSyncAtRef.current = Date.now();
      setSyncStatus((s) => ({ ...s, state: 'syncing', lastError: null }));
      try {
        const res = await syncWithGitHub(cfg, effective.deviceId);
        await refreshData();
        setSyncStatus({
          state: 'synced',
          lastSyncAt: res.syncAt,
          lastError: null,
          accountLabel: res.accountLabel,
        });
        return true;
      } catch (err) {
        const message = err instanceof Error ? err.message : '同步失败';
        setSyncStatus((s) => ({
          ...s,
          state: 'error',
          lastError: message,
        }));
        return false;
      } finally {
        syncInFlightRef.current = false;
      }
    },
    [refreshData, settings],
  );

  // Initial load (+ quiet startup sync if configured)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      await ensureInitialized();
      const [loadedSettings, lastSync] = await Promise.all([getSettings(), getLastSyncInfo()]);
      if (cancelled) return;
      setSettings(loadedSettings);
      setSyncStatus((prev) => ({
        ...prev,
        lastSyncAt: lastSync.lastSyncAt,
        accountLabel: lastSync.accountLabel,
        state: navigator.onLine ? 'idle' : 'offline',
      }));
      await refreshData();
      if (!cancelled) {
        setReady(true);
        if (
          navigator.onLine &&
          loadedSettings.autoSync &&
          isGitHubConfigReady(toGitHubConfig(loadedSettings))
        ) {
          void triggerSync(loadedSettings);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshData]);

  // Auto-pull on online, window focus / tab return (15s cooldown), and 60s foreground interval
  useEffect(() => {
    const canAutoPull = () =>
      ready &&
      navigator.onLine &&
      settings.autoSync &&
      isGitHubConfigReady(toGitHubConfig(settings));

    const tryAutoPull = (minCooldownMs = 15_000) => {
      if (!canAutoPull()) return;
      if (Date.now() - lastAutoSyncAtRef.current < minCooldownMs) return;
      void triggerSync();
    };

    const handleOnline = () => {
      setSyncStatus((s) => (s.state === 'offline' ? { ...s, state: 'idle' } : s));
      tryAutoPull(0);
    };
    const handleOffline = () => setSyncStatus((s) => ({ ...s, state: 'offline' }));
    const handleFocus = () => tryAutoPull(15_000);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        tryAutoPull(15_000);
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibility);

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        tryAutoPull(55_000);
      }
    }, 60_000);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.clearInterval(intervalId);
    };
  }, [ready, settings, triggerSync]);

  const scheduleAutoSync = useCallback(() => {
    if (!settings.autoSync || !isGitHubConfigReady(toGitHubConfig(settings))) {
      return;
    }
    if (autoSyncTimerRef.current) {
      window.clearTimeout(autoSyncTimerRef.current);
    }
    autoSyncTimerRef.current = window.setTimeout(() => {
      void triggerSync();
    }, 1500);
  }, [settings, triggerSync]);

  const addTx = useCallback(
    async (input: CreateTransactionInput) => {
      const tx = await createTransaction(input);
      await refreshData();
      scheduleAutoSync();
      return tx;
    },
    [refreshData, scheduleAutoSync],
  );

  const editTx = useCallback(
    async (id: string, patch: Partial<Omit<Transaction, 'id' | 'createdAt'>>) => {
      await updateTransaction(id, patch);
      await refreshData();
      scheduleAutoSync();
    },
    [refreshData, scheduleAutoSync],
  );

  const deleteTx = useCallback(
    async (id: string) => {
      await softDeleteTransaction(id);
      await refreshData();
      scheduleAutoSync();
    },
    [refreshData, scheduleAutoSync],
  );

  const importTxs = useCallback(
    async (items: CreateTransactionInput[]) => {
      const count = await bulkImportTransactions(items);
      await refreshData();
      scheduleAutoSync();
      return count;
    },
    [refreshData, scheduleAutoSync],
  );

  const saveCategory = useCallback(
    async (cat: Omit<Category, 'updatedAt' | 'deletedAt'>) => {
      await upsertCategory(cat);
      await refreshData();
      scheduleAutoSync();
    },
    [refreshData, scheduleAutoSync],
  );

  const deleteCategory = useCallback(
    async (id: string) => {
      await softDeleteCategory(id);
      await refreshData();
      scheduleAutoSync();
    },
    [refreshData, scheduleAutoSync],
  );

  const saveBudget = useCallback(
    async (month: string, categoryId: string | null, amountCents: number) => {
      await upsertBudget(month, categoryId, amountCents);
      await refreshData();
      scheduleAutoSync();
    },
    [refreshData, scheduleAutoSync],
  );

  const deleteBudget = useCallback(
    async (id: string) => {
      await softDeleteBudget(id);
      await refreshData();
      scheduleAutoSync();
    },
    [refreshData, scheduleAutoSync],
  );

  const updateSettings = useCallback(
    async (patch: Partial<AppSettings>) => {
      const next = { ...settings, ...patch };
      setSettings(next);
      await saveSettings(next);
    },
    [settings],
  );

  const disconnectSync = useCallback(async () => {
    const next: AppSettings = {
      ...settings,
      githubToken: '',
      githubOwner: '',
      githubRepo: '',
    };
    setSettings(next);
    await saveSettings(next);
    setSyncStatus({
      state: 'idle',
      lastSyncAt: null,
      lastError: null,
      accountLabel: null,
    });
  }, [settings]);

  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const value: LedgerContextValue = {
    ready,
    transactions,
    categories,
    budgets,
    settings,
    syncStatus,
    categoryMap,
    refreshData,
    addTx,
    editTx,
    deleteTx,
    importTxs,
    saveCategory,
    deleteCategory,
    saveBudget,
    deleteBudget,
    updateSettings,
    triggerSync,
    disconnectSync,
  };

  return <LedgerContext.Provider value={value}>{children}</LedgerContext.Provider>;
}
