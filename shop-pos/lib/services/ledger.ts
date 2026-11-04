import { assertCurrent } from './core';
import { ledgerSchema, type LedgerForm } from '@/lib/validators';
import { ledgerEffect } from '@/lib/calc/balances';
import { atomic, serviceContext, newId, stamped, type ServiceContext } from './core';
import type { LedgerEntry } from '@/lib/types';
export async function saveLedger(
  input: LedgerForm,
  id?: string,
  context?: ServiceContext,
  expectedUpdatedAt?: Date,
) {
  const parsed = ledgerSchema.parse(input),
    ctx = serviceContext(context);
  return atomic(ctx, async (u) => {
    const old = id ? await u.get('ledgerEntries', id) : null;
    assertCurrent(old, id, expectedUpdatedAt);
    if (old?.refInvoiceId)
      throw new Error('Edit this entry through its invoice to keep stock and payments consistent.');
    const nextId =
      parsed.type === 'opening'
        ? `opening_${parsed.customerId}`
        : old?.type === 'opening' || !id
          ? newId(ctx.db, 'ledgerEntries')
          : id;
    if (nextId !== id && parsed.type === 'opening' && (await u.get('ledgerEntries', nextId)))
      throw new Error(
        'This customer already has an opening balance. Edit their existing opening entry.',
      );
    const next = stamped<LedgerEntry>({ ...parsed, refInvoiceId: null }, nextId, u.now, old);
    const ids = [
      ...new Set([old?.customerId, next.customerId].filter((v): v is string => Boolean(v))),
    ];
    for (const cid of ids) {
      const customer = await u.get('customers', cid);
      if (!customer) throw new Error('Customer no longer exists.');
      const previous = old?.customerId === cid ? old : null,
        current = next.customerId === cid ? next : null;
      u.put('customers', cid, {
        ...customer,
        balance: customer.balance + ledgerEffect(current) - ledgerEffect(previous),
        openingBalance:
          customer.openingBalance +
          (current?.type === 'opening' ? ledgerEffect(current) : 0) -
          (previous?.type === 'opening' ? ledgerEffect(previous) : 0),
        updatedAt: u.now,
      });
    }
    if (old && old.id !== nextId) {
      u.remove('ledgerEntries', old.id);
      u.audit('ledger', old.id, old, null, 'Moved opening entry to a different ledger identity');
    }
    u.put('ledgerEntries', nextId, next);
    u.audit(
      'ledger',
      nextId,
      old?.id === nextId ? old : null,
      next,
      `${old ? 'Updated' : 'Created'} ${parsed.type} ledger entry`,
    );
    return next;
  });
}
export async function deleteLedger(id: string, context?: ServiceContext) {
  const ctx = serviceContext(context);
  return atomic(ctx, async (u) => {
    const old = await u.get('ledgerEntries', id);
    if (!old) throw new Error('Ledger entry no longer exists.');
    if (old.refInvoiceId) throw new Error('Edit this entry through its invoice.');
    const customer = await u.get('customers', old.customerId);
    if (!customer) throw new Error('Customer no longer exists.');
    u.put('customers', customer.id, {
      ...customer,
      balance: customer.balance - ledgerEffect(old),
      openingBalance: customer.openingBalance - (old.type === 'opening' ? ledgerEffect(old) : 0),
      updatedAt: u.now,
    });
    u.remove('ledgerEntries', id);
    u.audit('ledger', id, old, null, `Deleted ${old.type}; customer balance corrected`);
  });
}
