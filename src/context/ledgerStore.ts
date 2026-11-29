import { createContext, useContext } from 'react';
import type { CreateTransactionInput } from '../db/repository';
import type { AppSettings, Budget, Category, SyncStatus, Transaction } from '../types/ledger';

export interface LedgerContextValue {
  ready: boolean;
  transactions: Transaction[];
  categories: Category[];
  budgets: Budget[];
  settings: AppSettings;
  syncStatus: SyncStatus;
  categoryMap: Map<string, Category>;
  refreshData: () => Promise<void>;
  addTx: (input: CreateTransactionInput) => Promise<Transaction>;
  editTx: (id: string, patch: Partial<Omit<Transaction, 'id' | 'createdAt'>>) => Promise<void>;
  deleteTx: (id: string) => Promise<void>;
  importTxs: (items: CreateTransactionInput[]) => Promise<number>;
  saveCategory: (cat: Omit<Category, 'updatedAt' | 'deletedAt'>) => Promise<void>;
  deleteCategory: (id: string) => Promise<void>;
  saveBudget: (month: string, categoryId: string | null, amountCents: number) => Promise<void>;
  deleteBudget: (id: string) => Promise<void>;
  updateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  triggerSync: (overrideSettings?: AppSettings) => Promise<boolean>;
  disconnectSync: () => Promise<void>;
}

export const LedgerContext = createContext<LedgerContextValue | null>(null);

export function useLedger(): LedgerContextValue {
  const ctx = useContext(LedgerContext);
  if (!ctx) throw new Error('useLedger must be used within LedgerProvider');
  return ctx;
}
