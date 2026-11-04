import { z } from 'zod';
import {
  productSchema,
  customerSchema,
  invoiceSchema,
  expenseSchema,
  purchaseSchema,
  settingsSchema,
  money,
  quantity,
} from '@/lib/validators';
import { invoiceTotals } from '@/lib/calc/invoices';
import { purchaseTotals } from '@/lib/calc/purchases';
import { ledgerEffect } from '@/lib/calc/balances';
import { serviceContext, atomic, newId, type ServiceContext, RevisionChanged } from './core';
import {
  readConsistent,
  canonical,
  COLLECTIONS,
  type ShopSnapshot,
  type Change,
} from './maintenance';
import type { CollectionName, EntityMap, Base } from '@/lib/types';
const base = {
  id: z
    .string()
    .min(1)
    .max(200)
    .regex(/^[^/]+$/),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
};
const date = z.coerce.date();
const schemas = {
  settings: settingsSchema.extend({ ...base, revision: z.number().int().nonnegative() }),
  categories: z.object({ ...base, name: z.string().min(1) }),
  products: productSchema.extend({ ...base, nameLower: z.string(), basePurchasePrice: money }),
  customers: customerSchema.extend({
    ...base,
    nameLower: z.string(),
    balance: z.number().int().safe(),
  }),
  invoices: invoiceSchema.extend({
    ...base,
    date,
    invoiceNo: z.string().min(1),
    subtotal: money,
    discountTotal: money,
    total: money,
    change: money,
    balanceDue: money,
  }),
  ledgerEntries: z.object({
    ...base,
    date,
    customerId: z.string().min(1),
    type: z.enum(['opening', 'invoice', 'payment', 'adjustment']),
    refInvoiceId: z.string().nullable(),
    debit: money,
    credit: money,
    mode: z.enum(['cash', 'raast']).nullable(),
    note: z.string(),
  }),
  stockMovements: z.object({
    ...base,
    date,
    productId: z.string().min(1),
    qtyChange: quantity,
    reason: z.enum(['sale', 'purchase', 'manual', 'edit']),
    refType: z.string(),
    refId: z.string(),
    note: z.string(),
  }),
  expenses: expenseSchema.extend({ ...base, date }),
  purchases: purchaseSchema.extend({
    ...base,
    date,
    productIds: z.array(z.string()),
    total: money,
  }),
  auditLogs: z.object({
    ...base,
    at: date,
    actorId: z.string(),
    actorEmail: z.string(),
    action: z.enum(['create', 'update', 'delete']),
    entityType: z.string(),
    entityId: z.string(),
    summary: z.string(),
    before: z.record(z.string(), z.unknown()).nullable(),
    after: z.record(z.string(), z.unknown()).nullable(),
  }),
};
export interface Backup {
  version: 1;
  exportedAt: string;
  timezone: 'Asia/Karachi';
  currency: 'PKR';
  records: ShopSnapshot;
}
export interface ImportPlan {
  revision: number;
  backup: Backup;
  changes: Change[];
  historicalAuditCount: number;
}
export async function exportBackup(context?: ServiceContext): Promise<Backup> {
  const snapshot = await readConsistent(context);
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    timezone: 'Asia/Karachi',
    currency: 'PKR',
    records: snapshot.records,
  };
}
export function parseBackup(raw: unknown): Backup {
  const root = z
    .object({
      version: z.literal(1),
      exportedAt: z.string(),
      timezone: z.literal('Asia/Karachi'),
      currency: z.literal('PKR'),
      records: z.record(z.string(), z.array(z.unknown())),
    })
    .parse(raw);
  const records = {} as ShopSnapshot;
  for (const kind of COLLECTIONS) {
    if (!root.records[kind]) throw new Error(`Backup is missing ${kind}.`);
    const rows = root.records[kind].map((row) => schemas[kind].parse(row));
    if (new Set(rows.map((r) => r.id)).size !== rows.length)
      throw new Error(`Duplicate IDs in ${kind}.`);
    Object.assign(records, { [kind]: rows });
  }
  if (records.settings.length !== 1 || records.settings[0].id !== 'shop')
    throw new Error('Backup must contain settings/shop.');
  const products = new Set(records.products.map((p) => p.id)),
    customers = new Set(records.customers.map((c) => c.id)),
    invoices = new Set(records.invoices.map((i) => i.id));
  if (new Set(records.invoices.map((i) => i.invoiceNo)).size !== records.invoices.length)
    throw new Error('Duplicate invoice numbers in backup.');
  for (const i of records.invoices) {
    if (i.customerId && !customers.has(i.customerId))
      throw new Error(`Missing customer for ${i.invoiceNo}.`);
    if (i.lines.some((l) => !products.has(l.productId)))
      throw new Error(`Missing product for ${i.invoiceNo}.`);
    const computed = invoiceTotals(i.lines, i.amountPaid, i.paymentMode, i.customerId);
    if (
      computed.total !== i.total ||
      computed.balanceDue !== i.balanceDue ||
      computed.change !== i.change ||
      computed.subtotal !== i.subtotal ||
      computed.discountTotal !== i.discountTotal ||
      canonical(computed.lines) !== canonical(i.lines)
    )
      throw new Error(`Inconsistent invoice ${i.invoiceNo}. Recalculate totals before exporting.`);
    const related = records.ledgerEntries.filter((l) => l.refInvoiceId === i.id);
    if (i.customerId) {
      const debit = related.find((l) => l.id === `invoice_${i.id}_debit`),
        paid = related.find((l) => l.id === `invoice_${i.id}_payment`);
      if (
        !debit ||
        debit.debit !== i.total ||
        debit.credit !== 0 ||
        debit.customerId !== i.customerId ||
        related.some((l) => l.customerId !== i.customerId) ||
        related.reduce((n, l) => n + ledgerEffect(l), 0) !== i.balanceDue ||
        (Math.min(i.amountPaid, i.total) > 0 &&
          (!paid || paid.credit !== Math.min(i.amountPaid, i.total)))
      )
        throw new Error(`Inconsistent ledger for ${i.invoiceNo}. Recalculate totals first.`);
    } else if (related.length)
      throw new Error(`Walk-in invoice ${i.invoiceNo} has customer ledger entries.`);
  }
  for (const customer of records.customers) {
    const opening = records.ledgerEntries.filter(
      (l) => l.customerId === customer.id && l.type === 'opening',
    );
    if (opening.length > 1 || opening.some((l) => l.id !== `opening_${customer.id}`))
      throw new Error('Opening balances must use a single canonical entry per customer.');
  }
  for (const invoice of records.invoices) {
    const entries = records.ledgerEntries.filter((l) => l.refInvoiceId === invoice.id);
    const expectedIds = invoice.customerId
      ? [
          `invoice_${invoice.id}_debit`,
          ...(Math.min(invoice.amountPaid, invoice.total) > 0
            ? [`invoice_${invoice.id}_payment`]
            : []),
        ]
      : [];
    if (entries.length !== expectedIds.length || entries.some((l) => !expectedIds.includes(l.id)))
      throw new Error(
        `Non-canonical ledger entries for ${invoice.invoiceNo}. Recalculate totals before export.`,
      );
  }
  for (const l of records.ledgerEntries)
    if (!customers.has(l.customerId) || (l.refInvoiceId && !invoices.has(l.refInvoiceId)))
      throw new Error('Orphaned ledger entry in backup.');
  for (const m of records.stockMovements)
    if (!products.has(m.productId)) throw new Error('Orphaned stock movement in backup.');
  for (const p of records.products) {
    const qty =
      Math.round(
        records.stockMovements
          .filter((m) => m.productId === p.id)
          .reduce((n, m) => n + m.qtyChange, 0) * 1000,
      ) / 1000;
    if (qty !== p.stockQty)
      throw new Error(`Stock mismatch for ${p.name}. Rebuild stock before exporting.`);
  }
  for (const c of records.customers) {
    const entries = records.ledgerEntries.filter((l) => l.customerId === c.id);
    if (
      entries.reduce((n, l) => n + ledgerEffect(l), 0) !== c.balance ||
      entries.filter((l) => l.type === 'opening').reduce((n, l) => n + ledgerEffect(l), 0) !==
        c.openingBalance
    )
      throw new Error(`Balance mismatch for ${c.name}. Rebuild balances before exporting.`);
  }
  for (const p of records.purchases) {
    if (p.lines.some((l) => l.productId && !products.has(l.productId)))
      throw new Error('Purchase references a missing product.');
    const computed = purchaseTotals(p.lines, p.paidAmount);
    if (computed.total !== p.total || canonical(computed.lines) !== canonical(p.lines))
      throw new Error('Purchase totals are inconsistent.');
    const ids = [...new Set(p.lines.map((l) => l.productId).filter(Boolean))].sort();
    if (canonical(ids) !== canonical([...p.productIds].sort()))
      throw new Error('Purchase product index is inconsistent.');
  }
  const shop = records.settings[0];
  const numbers = records.invoices
    .filter((i) => i.invoiceNo.startsWith(`${shop.invoicePrefix}-`))
    .map((i) => Number(i.invoiceNo.slice(shop.invoicePrefix.length + 1)))
    .filter(Number.isFinite);
  if (numbers.some((n) => n >= shop.nextInvoiceNo))
    throw new Error('Next invoice number would duplicate an existing invoice.');
  return { ...root, records };
}
function importChanges(before: ShopSnapshot, after: ShopSnapshot) {
  const changes: Change[] = [];
  for (const kind of COLLECTIONS.filter((k) => k !== 'auditLogs')) {
    const previous = new Map(before[kind].map((r) => [r.id, r]));
    const next = new Map(after[kind].map((r) => [r.id, r]));
    for (const id of new Set([...previous.keys(), ...next.keys()])) {
      const old = previous.get(id) || null,
        value = next.get(id) || null;
      const oldCompare = old
        ? { ...old, updatedAt: 0, ...(kind === 'settings' ? { revision: 0 } : {}) }
        : null;
      const nextCompare = value
        ? { ...value, updatedAt: 0, ...(kind === 'settings' ? { revision: 0 } : {}) }
        : null;
      if (canonical(oldCompare) !== canonical(nextCompare))
        changes.push({
          collection: kind,
          id,
          label: `${kind}/${id} · ${!old ? 'create' : !value ? 'delete' : 'replace'}`,
          before: old,
          after: value,
        });
    }
  }
  return changes;
}
export async function previewImport(raw: unknown, context?: ServiceContext): Promise<ImportPlan> {
  const backup = parseBackup(raw),
    snapshot = await readConsistent(context);
  const existing = new Set(snapshot.records.auditLogs.map((l) => l.id));
  return {
    revision: snapshot.revision,
    backup,
    changes: importChanges(snapshot.records, backup.records),
    historicalAuditCount: backup.records.auditLogs.filter(
      (l) => !existing.has(l.id) && !existing.has(`restored_${l.id}`),
    ).length,
  };
}
export async function applyImport(plan: ImportPlan, context?: ServiceContext) {
  const ctx = serviceContext(context);
  const backup = parseBackup(plan.backup),
    snapshot = await readConsistent(ctx);
  if (snapshot.revision !== plan.revision)
    throw new RevisionChanged('The shop changed since the import preview. Preview the file again.');
  const changes = importChanges(snapshot.records, backup.records);
  const existing = new Set(snapshot.records.auditLogs.map((l) => l.id));
  const history = backup.records.auditLogs.filter(
    (l) => !existing.has(l.id) && !existing.has(`restored_${l.id}`),
  );
  if (!changes.length && !history.length) return 0;
  return atomic(
    ctx,
    async (u) => {
      for (const c of changes) {
        const before = await u.get(c.collection, c.id);
        const after = c.after ? { ...c.after, updatedAt: u.now } : null;
        if (after) u.put(c.collection, c.id, after as EntityMap[CollectionName]);
        else u.remove(c.collection, c.id);
        u.audit(c.collection, c.id, before, after, `Backup restore: ${c.label}`);
      }
      for (const log of history) {
        const id = `restored_${log.id}`;
        u.put('auditLogs', id, {
          id,
          createdAt: u.now,
          updatedAt: u.now,
          at: u.now,
          actorId: ctx.actorId,
          actorEmail: ctx.actorEmail,
          action: 'create',
          entityType: 'auditImport',
          entityId: log.entityId,
          summary: `Imported historical audit: ${log.summary}`,
          before: null,
          after: { originalAudit: log },
        });
      }
      const id = newId(ctx.db, 'auditLogs');
      u.audit(
        'backup',
        id,
        null,
        { id, createdAt: u.now, updatedAt: u.now } as Base,
        `Restored ${changes.length} business records and ${history.length} historical audit entries`,
      );
      return changes.length;
    },
    plan.revision,
  );
}
