import { DEFAULT_CATEGORIES } from '../data/defaultCategories';
import type {
  AppSettings,
  Budget,
  Category,
  SyncPayload,
  Transaction,
  TransactionSource,
  TransactionType,
} from '../types/ledger';
import { formatAmountCompact, generateId, getTodayDateStr } from '../utils/format';
import { db } from './ledgerDb';

const SETTINGS_KEY = 'app_settings_v1';
const SEEDED_KEY = 'categories_seeded_v1';
const LAST_SYNC_KEY = 'last_sync_at';
const SYNC_ACCOUNT_KEY = 'last_sync_account';

export async function ensureInitialized(): Promise<void> {
  const seeded = await db.meta.get(SEEDED_KEY);
  if (!seeded) {
    const existingCount = await db.categories.count();
    if (existingCount === 0) {
      await db.categories.bulkPut(DEFAULT_CATEGORIES);
    }
    await db.meta.put({ key: SEEDED_KEY, value: '1' });
  }
}

export async function getSettings(): Promise<AppSettings> {
  const row = await db.meta.get(SETTINGS_KEY);
  if (row) {
    try {
      const parsed = JSON.parse(row.value) as Partial<AppSettings>;
      return {
        theme: parsed.theme ?? 'system',
        githubToken: parsed.githubToken ?? '',
        githubOwner: parsed.githubOwner ?? '',
        githubRepo: parsed.githubRepo ?? '',
        githubBranch: parsed.githubBranch ?? 'main',
        githubFilePath: parsed.githubFilePath ?? 'ledger-sync-v1.json',
        autoSync: parsed.autoSync ?? true,
        defaultCurrencySymbol: parsed.defaultCurrencySymbol ?? '¥',
        deviceId: parsed.deviceId ?? generateId(),
      };
    } catch {
      // fall through
    }
  }
  const initial: AppSettings = {
    theme: 'system',
    githubToken: '',
    githubOwner: '',
    githubRepo: '',
    githubBranch: 'main',
    githubFilePath: 'ledger-sync-v1.json',
    autoSync: true,
    defaultCurrencySymbol: '¥',
    deviceId: generateId(),
  };
  await db.meta.put({ key: SETTINGS_KEY, value: JSON.stringify(initial) });
  return initial;
}

export async function saveSettings(next: AppSettings): Promise<void> {
  await db.meta.put({ key: SETTINGS_KEY, value: JSON.stringify(next) });
}

export async function getMetaValue(key: string): Promise<string | null> {
  const row = await db.meta.get(key);
  return row ? row.value : null;
}

export async function setMetaValue(key: string, value: string): Promise<void> {
  await db.meta.put({ key, value });
}

export async function getLastSyncInfo(): Promise<{ lastSyncAt: number | null; accountLabel: string | null }> {
  const [ts, accountLabel] = await Promise.all([
    getMetaValue(LAST_SYNC_KEY),
    getMetaValue(SYNC_ACCOUNT_KEY),
  ]);
  return {
    lastSyncAt: ts ? Number(ts) : null,
    accountLabel,
  };
}

export async function setLastSyncInfo(lastSyncAt: number, accountLabel: string | null): Promise<void> {
  await setMetaValue(LAST_SYNC_KEY, String(lastSyncAt));
  if (accountLabel !== null) {
    await setMetaValue(SYNC_ACCOUNT_KEY, accountLabel);
  }
}

// --- Transactions ---

export async function listActiveTransactions(): Promise<Transaction[]> {
  const all = await db.transactions.toArray();
  return all
    .filter((t) => !t.deletedAt)
    .sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      const timeA = a.time ?? '00:00';
      const timeB = b.time ?? '00:00';
      if (timeA !== timeB) return timeB.localeCompare(timeA);
      return b.createdAt - a.createdAt;
    });
}

export interface CreateTransactionInput {
  type: TransactionType;
  amountCents: number;
  categoryId: string;
  date?: string;
  time?: string;
  note?: string;
  tags?: string[];
  source?: TransactionSource;
  externalId?: string;
}

export async function createTransaction(input: CreateTransactionInput): Promise<Transaction> {
  const now = Date.now();
  const tx: Transaction = {
    id: generateId(),
    type: input.type,
    amountCents: input.amountCents,
    categoryId: input.categoryId,
    date: input.date ?? getTodayDateStr(),
    time: input.time,
    note: (input.note ?? '').trim(),
    tags: input.tags ?? [],
    source: input.source ?? 'manual',
    externalId: input.externalId,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  };
  await db.transactions.put(tx);
  return tx;
}

export async function updateTransaction(
  id: string,
  patch: Partial<Omit<Transaction, 'id' | 'createdAt'>>,
): Promise<Transaction | null> {
  const existing = await db.transactions.get(id);
  if (!existing) return null;
  const updated: Transaction = {
    ...existing,
    ...patch,
    updatedAt: Date.now(),
  };
  await db.transactions.put(updated);
  return updated;
}

export async function softDeleteTransaction(id: string): Promise<void> {
  const existing = await db.transactions.get(id);
  if (!existing) return;
  const now = Date.now();
  await db.transactions.put({
    ...existing,
    deletedAt: now,
    updatedAt: now,
  });
}

export async function getExistingExternalIds(): Promise<Set<string>> {
  const all = await db.transactions.toArray();
  const ids = new Set<string>();
  for (const t of all) {
    if (!t.deletedAt && t.externalId) {
      ids.add(t.externalId);
    }
  }
  return ids;
}

export async function bulkImportTransactions(items: CreateTransactionInput[]): Promise<number> {
  if (items.length === 0) return 0;
  const now = Date.now();
  const rows: Transaction[] = items.map((input, idx) => ({
    id: generateId(),
    type: input.type,
    amountCents: input.amountCents,
    categoryId: input.categoryId,
    date: input.date ?? getTodayDateStr(),
    time: input.time,
    note: (input.note ?? '').trim(),
    tags: input.tags ?? [],
    source: input.source ?? 'manual',
    externalId: input.externalId,
    createdAt: now + idx,
    updatedAt: now + idx,
    deletedAt: null,
  }));
  await db.transactions.bulkPut(rows);
  return rows.length;
}

// --- Categories ---

export async function listActiveCategories(): Promise<Category[]> {
  const all = await db.categories.toArray();
  return all.filter((c) => !c.deletedAt).sort((a, b) => a.sortOrder - b.sortOrder);
}

export async function upsertCategory(
  input: Omit<Category, 'updatedAt' | 'deletedAt'>,
): Promise<Category> {
  const cat: Category = {
    ...input,
    updatedAt: Date.now(),
    deletedAt: null,
  };
  await db.categories.put(cat);
  return cat;
}

export async function softDeleteCategory(id: string): Promise<void> {
  const existing = await db.categories.get(id);
  if (!existing) return;
  const now = Date.now();
  await db.categories.put({
    ...existing,
    deletedAt: now,
    updatedAt: now,
  });
}

// --- Budgets ---

export async function listActiveBudgets(): Promise<Budget[]> {
  const all = await db.budgets.toArray();
  return all.filter((b) => !b.deletedAt);
}

export function buildBudgetId(month: string, categoryId: string | null): string {
  return categoryId ? `${month}:cat:${categoryId}` : `${month}:total`;
}

export async function upsertBudget(
  month: string,
  categoryId: string | null,
  amountCents: number,
): Promise<Budget> {
  const id = buildBudgetId(month, categoryId);
  const budget: Budget = {
    id,
    month,
    categoryId,
    amountCents,
    updatedAt: Date.now(),
    deletedAt: null,
  };
  await db.budgets.put(budget);
  return budget;
}

export async function softDeleteBudget(id: string): Promise<void> {
  const existing = await db.budgets.get(id);
  if (!existing) return;
  const now = Date.now();
  await db.budgets.put({
    ...existing,
    deletedAt: now,
    updatedAt: now,
  });
}

// --- Backup & Export ---

export async function buildSyncPayload(deviceId: string): Promise<SyncPayload> {
  const [transactions, categories, budgets] = await Promise.all([
    db.transactions.toArray(),
    db.categories.toArray(),
    db.budgets.toArray(),
  ]);
  return {
    version: 1,
    exportedAt: Date.now(),
    deviceId,
    transactions,
    categories,
    budgets,
  };
}

export async function exportTransactionsCsv(
  transactions: Transaction[],
  categoryMap: Map<string, Category>,
): Promise<string> {
  const headers = ['日期', '时间', '类型', '分类', '金额(元)', '备注', '标签', '来源'];
  const escape = (val: string) => {
    const str = String(val ?? '');
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const sourceLabel: Record<TransactionSource, string> = {
    manual: '手动记账',
    wechat: '微信账单',
    alipay: '支付宝账单',
  };

  const rows = transactions.map((t) => {
    const cat = categoryMap.get(t.categoryId);
    return [
      t.date,
      t.time ?? '',
      t.type === 'expense' ? '支出' : '收入',
      cat?.name ?? '未分类',
      formatAmountCompact(t.amountCents),
      t.note,
      t.tags.join('|'),
      sourceLabel[t.source],
    ]
      .map(escape)
      .join(',');
  });

  // Add UTF-8 BOM so Excel on Windows opens Chinese cleanly
  return '\uFEFF' + [headers.join(','), ...rows].join('\n');
}
