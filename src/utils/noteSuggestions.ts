import type { Transaction, TransactionType } from '../types/ledger';

interface NoteCandidate {
  note: string;
  count: number;
  lastUsedAt: number;
  matchesCategory: boolean;
}

/**
 * Extracts ranked historical note suggestions for quick entry & autocomplete.
 * - When `query` is empty: returns top frequent/recent notes for the selected `categoryId`.
 * - When `query` is non-empty: returns matching notes across the selected `type`,
 *   prioritizing current `categoryId`, prefix matches, frequency, and recency.
 */
export function getNoteSuggestions(
  transactions: Transaction[],
  categoryId: string,
  type: TransactionType,
  query: string,
  limit = 8,
): string[] {
  const q = query.trim().toLowerCase();
  const map = new Map<string, NoteCandidate>();

  for (const tx of transactions) {
    if (tx.deletedAt || tx.type !== type) continue;
    const trimmed = tx.note.trim();
    if (!trimmed) continue;

    const matchesCategory = tx.categoryId === categoryId;
    if (!q && !matchesCategory) continue;
    if (q && !trimmed.toLowerCase().includes(q)) continue;

    const existing = map.get(trimmed);
    if (existing) {
      existing.count += 1;
      existing.lastUsedAt = Math.max(existing.lastUsedAt, tx.createdAt);
      if (matchesCategory) existing.matchesCategory = true;
    } else {
      map.set(trimmed, {
        note: trimmed,
        count: 1,
        lastUsedAt: tx.createdAt,
        matchesCategory,
      });
    }
  }

  return Array.from(map.values())
    .sort((a, b) => {
      if (a.matchesCategory !== b.matchesCategory) {
        return a.matchesCategory ? -1 : 1;
      }
      if (q) {
        const aPrefix = a.note.toLowerCase().startsWith(q);
        const bPrefix = b.note.toLowerCase().startsWith(q);
        if (aPrefix !== bPrefix) return aPrefix ? -1 : 1;
      }
      if (a.count !== b.count) return b.count - a.count;
      return b.lastUsedAt - a.lastUsedAt;
    })
    .slice(0, limit)
    .map((c) => c.note);
}
