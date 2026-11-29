import type { Budget, Category, SyncPayload, Transaction } from '../types/ledger';

interface VersionedRecord {
  id: string;
  updatedAt: number;
  deletedAt: number | null;
}

function mergeCollection<T extends VersionedRecord>(
  localItems: T[],
  remoteItems: T[],
): { merged: T[]; changedLocal: boolean; changedRemote: boolean } {
  const localMap = new Map<string, T>(localItems.map((item) => [item.id, item]));
  const remoteMap = new Map<string, T>(remoteItems.map((item) => [item.id, item]));
  const allIds = new Set<string>([...localMap.keys(), ...remoteMap.keys()]);

  const merged: T[] = [];
  let changedLocal = false;
  let changedRemote = false;

  for (const id of allIds) {
    const l = localMap.get(id);
    const r = remoteMap.get(id);

    if (l && !r) {
      merged.push(l);
      changedRemote = true;
    } else if (!l && r) {
      merged.push(r);
      changedLocal = true;
    } else if (l && r) {
      if (l.updatedAt > r.updatedAt) {
        merged.push(l);
        changedRemote = true;
      } else if (r.updatedAt > l.updatedAt) {
        merged.push(r);
        changedLocal = true;
      } else {
        // Tie-breaker: if one is deleted at exact same timestamp, preserve deletion
        if (r.deletedAt && !l.deletedAt) {
          merged.push(r);
          changedLocal = true;
        } else {
          merged.push(l);
        }
      }
    }
  }

  return { merged, changedLocal, changedRemote };
}

export interface MergeResult {
  merged: SyncPayload;
  changedLocal: boolean;
  changedRemote: boolean;
}

export function mergeSyncPayloads(
  local: SyncPayload,
  remote: SyncPayload,
  deviceId: string,
): MergeResult {
  const txRes = mergeCollection<Transaction>(local.transactions ?? [], remote.transactions ?? []);
  const catRes = mergeCollection<Category>(local.categories ?? [], remote.categories ?? []);
  const budgetRes = mergeCollection<Budget>(local.budgets ?? [], remote.budgets ?? []);

  return {
    merged: {
      version: 1,
      exportedAt: Date.now(),
      deviceId,
      transactions: txRes.merged,
      categories: catRes.merged,
      budgets: budgetRes.merged,
    },
    changedLocal: txRes.changedLocal || catRes.changedLocal || budgetRes.changedLocal,
    changedRemote: txRes.changedRemote || catRes.changedRemote || budgetRes.changedRemote,
  };
}
