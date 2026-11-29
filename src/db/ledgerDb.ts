import Dexie, { type EntityTable } from 'dexie';
import type { Budget, Category, Transaction } from '../types/ledger';

export interface MetaRecord {
  key: string;
  value: string;
}

class LedgerDatabase extends Dexie {
  transactions!: EntityTable<Transaction, 'id'>;
  categories!: EntityTable<Category, 'id'>;
  budgets!: EntityTable<Budget, 'id'>;
  meta!: EntityTable<MetaRecord, 'key'>;

  constructor() {
    super('jianzhang_ledger_db');
    this.version(1).stores({
      transactions: 'id, date, categoryId, type, externalId, updatedAt, deletedAt',
      categories: 'id, type, sortOrder, updatedAt, deletedAt',
      budgets: 'id, month, categoryId, updatedAt, deletedAt',
      meta: 'key',
    });
  }
}

export const db = new LedgerDatabase();
