import {
  atomic,
  listRecords,
  revision,
  serviceContext,
  RevisionChanged,
  type ServiceContext,
} from './core';
import type { Base, CollectionName, EntityMap, Invoice, LedgerEntry } from '@/lib/types';
import { invoiceTotals, appliedPayment } from '@/lib/calc/invoices';
import { ledgerEffect } from '@/lib/calc/balances';
export const COLLECTIONS: CollectionName[] = [
  'settings',
  'categories',
  'products',
  'customers',
  'invoices',
  'ledgerEntries',
  'stockMovements',
  'expenses',
  'purchases',
  'auditLogs',
];
export type ShopSnapshot = { [K in CollectionName]: EntityMap[K][] };
export interface ConsistentSnapshot {
  revision: number;
  records: ShopSnapshot;
}
export function canonical(value: unknown): string {
  function stable(v: unknown): unknown {
    if (v instanceof Date) return v.toISOString();
    if (Array.isArray(v)) return v.map(stable);
    if (v && typeof v === 'object')
      return Object.fromEntries(
        Object.entries(v)
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([k, x]) => [k, stable(x)]),
      );
    return v;
  }
  return JSON.stringify(stable(value));
}
export async function readConsistent(context?: ServiceContext): Promise<ConsistentSnapshot> {
  const ctx = serviceContext(context);
  for (let attempt = 0; attempt < 5; attempt++) {
    const before = await revision(ctx);
    const entries = await Promise.all(
      COLLECTIONS.map(async (kind) => [kind, await listRecords(ctx, kind)] as const),
    );
    if (before === (await revision(ctx)))
      return { revision: before, records: Object.fromEntries(entries) as ShopSnapshot };
  }
  throw new Error('The shop changed while reading. Please retry.');
}
export interface Change {
  collection: CollectionName;
  id: string;
  label: string;
  before: Base | null;
  after: Base | null;
}
export interface MaintenancePlan {
  kind: 'stock' | 'balances' | 'totals';
  revision: number;
  changes: Change[];
}
function changed(before: Base, after: Base) {
  return canonical(before) !== canonical(after);
}
export function maintenanceChanges(kind: MaintenancePlan['kind'], records: ShopSnapshot): Change[] {
  const changes: Change[] = [];
  if (kind === 'stock') {
    for (const product of records.products) {
      const stockQty =
        Math.round(
          records.stockMovements
            .filter((m) => m.productId === product.id)
            .reduce((n, m) => n + m.qtyChange, 0) * 1000,
        ) / 1000;
      const after = { ...product, stockQty };
      if (changed(product, after))
        changes.push({
          collection: 'products',
          id: product.id,
          label: `${product.name} · stock ${product.stockQty} → ${stockQty}`,
          before: product,
          after,
        });
    }
  }
  if (kind === 'balances' || kind === 'totals') {
    let ledger = [...records.ledgerEntries];
    if (kind === 'totals') {
      for (const invoice of records.invoices) {
        const after: Invoice = {
          ...invoice,
          ...invoiceTotals(
            invoice.lines,
            invoice.amountPaid,
            invoice.paymentMode,
            invoice.customerId,
          ),
        };
        if (changed(invoice, after))
          changes.push({
            collection: 'invoices',
            id: invoice.id,
            label: `${invoice.invoiceNo} · recalculate totals`,
            before: invoice,
            after,
          });
        const debitId = `invoice_${invoice.id}_debit`,
          paymentId = `invoice_${invoice.id}_payment`;
        const existing = ledger.filter((l) => l.refInvoiceId === invoice.id);
        ledger = ledger.filter((l) => l.refInvoiceId !== invoice.id);
        const desired: LedgerEntry[] = [];
        if (after.customerId) {
          const base = {
            createdAt: invoice.createdAt,
            updatedAt: invoice.updatedAt,
            customerId: after.customerId,
            date: after.date,
            refInvoiceId: after.id,
          };
          desired.push({
            ...base,
            id: debitId,
            type: 'invoice',
            debit: after.total,
            credit: 0,
            mode: null,
            note: after.invoiceNo,
          });
          if (appliedPayment(after) > 0)
            desired.push({
              ...base,
              id: paymentId,
              type: 'payment',
              debit: 0,
              credit: appliedPayment(after),
              mode: after.paymentMode === 'raast' ? 'raast' : 'cash',
              note: `Payment · ${after.invoiceNo}`,
            });
        }
        for (const old of existing) {
          if (!desired.some((l) => l.id === old.id))
            changes.push({
              collection: 'ledgerEntries',
              id: old.id,
              label: `Remove obsolete entry · ${invoice.invoiceNo}`,
              before: old,
              after: null,
            });
        }
        for (const entry of desired) {
          const old = existing.find((l) => l.id === entry.id);
          const normalized = old
            ? { ...entry, createdAt: old.createdAt, updatedAt: old.updatedAt }
            : entry;
          if (!old || changed(old, normalized))
            changes.push({
              collection: 'ledgerEntries',
              id: entry.id,
              label: `Reconcile ledger · ${invoice.invoiceNo}`,
              before: old || null,
              after: normalized,
            });
          ledger.push(normalized);
        }
      }
    }
    for (const customer of records.customers) {
      const entries = ledger.filter((l) => l.customerId === customer.id);
      const balance = entries.reduce((n, l) => n + ledgerEffect(l), 0),
        openingBalance = entries
          .filter((l) => l.type === 'opening')
          .reduce((n, l) => n + ledgerEffect(l), 0);
      const after = { ...customer, balance, openingBalance };
      if (changed(customer, after))
        changes.push({
          collection: 'customers',
          id: customer.id,
          label: `${customer.name} · balance ${customer.balance / 100} → ${balance / 100} Rs.`,
          before: customer,
          after,
        });
    }
  }
  return changes;
}
export async function previewMaintenance(
  kind: MaintenancePlan['kind'],
  context?: ServiceContext,
): Promise<MaintenancePlan> {
  const snapshot = await readConsistent(context);
  return { kind, revision: snapshot.revision, changes: maintenanceChanges(kind, snapshot.records) };
}
export async function applyMaintenance(plan: MaintenancePlan, context?: ServiceContext) {
  const ctx = serviceContext(context),
    snapshot = await readConsistent(ctx);
  if (snapshot.revision !== plan.revision)
    throw new RevisionChanged('The shop changed since this preview. Generate a fresh preview.');
  const changes = maintenanceChanges(plan.kind, snapshot.records);
  if (!changes.length) return 0;
  return atomic(
    ctx,
    async (u) => {
      for (const change of changes) {
        const before = await u.get(change.collection, change.id);
        const after = change.after ? { ...change.after, updatedAt: u.now } : null;
        if (after) u.put(change.collection, change.id, after as EntityMap[CollectionName]);
        else u.remove(change.collection, change.id);
        u.audit(change.collection, change.id, before, after, `Maintenance: ${change.label}`);
      }
      return changes.length;
    },
    plan.revision,
  );
}
