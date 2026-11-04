import type { LedgerEntry } from '@/lib/types';
export function ledgerEffect(entry: Pick<LedgerEntry, 'debit' | 'credit'> | null) {
  return entry ? entry.debit - entry.credit : 0;
}
export function balanceDelta(
  before: Pick<LedgerEntry, 'debit' | 'credit'> | null,
  after: Pick<LedgerEntry, 'debit' | 'credit'> | null,
) {
  return ledgerEffect(after) - ledgerEffect(before);
}
export function statement(entries: LedgerEntry[], opening = 0) {
  let balance = opening;
  return [...entries]
    .sort(
      (a, b) =>
        a.date.getTime() - b.date.getTime() ||
        a.createdAt.getTime() - b.createdAt.getTime() ||
        a.id.localeCompare(b.id),
    )
    .map((entry) => ({ ...entry, runningBalance: (balance += ledgerEffect(entry)) }));
}
