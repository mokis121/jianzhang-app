export type TransactionType = 'expense' | 'income';

export type TransactionSource = 'manual' | 'wechat' | 'alipay';

export type ThemeMode = 'system' | 'light' | 'dark';

export interface Transaction {
  id: string;
  type: TransactionType;
  amountCents: number;
  categoryId: string;
  date: string; // YYYY-MM-DD
  time?: string; // HH:mm
  note: string;
  tags: string[];
  source: TransactionSource;
  externalId?: string;
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
}

export interface Category {
  id: string;
  name: string;
  type: TransactionType;
  icon: string;
  color: string;
  sortOrder: number;
  isDefault?: boolean;
  updatedAt: number;
  deletedAt: number | null;
}

export interface Budget {
  id: string;
  month: string; // 'default' or 'YYYY-MM'
  categoryId: string | null;
  amountCents: number;
  updatedAt: number;
  deletedAt: number | null;
}

export interface SyncPayload {
  version: 1;
  exportedAt: number;
  deviceId: string;
  transactions: Transaction[];
  categories: Category[];
  budgets: Budget[];
}

export interface SyncStatus {
  state: 'idle' | 'syncing' | 'synced' | 'error' | 'offline';
  lastSyncAt: number | null;
  lastError: string | null;
  accountLabel: string | null;
}

export interface GitHubSyncConfig {
  token: string;
  owner: string;
  repo: string;
  branch: string;
  filePath: string;
}

export interface AppSettings {
  theme: ThemeMode;
  githubToken: string;
  githubOwner: string;
  githubRepo: string;
  githubBranch: string;
  githubFilePath: string;
  autoSync: boolean;
  defaultCurrencySymbol: string;
  deviceId: string;
}
