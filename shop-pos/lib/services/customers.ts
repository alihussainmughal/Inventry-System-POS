import { assertCurrent } from './core';
import { customerSchema, type CustomerForm } from '@/lib/validators';
import { atomic, serviceContext, newId, stamped, type ServiceContext } from './core';
import type { Customer } from '@/lib/types';
export async function saveCustomer(
  input: CustomerForm,
  id?: string,
  context?: ServiceContext,
  expectedUpdatedAt?: Date,
) {
  const parsed = customerSchema.parse(input),
    ctx = serviceContext(context),
    recordId = id || newId(ctx.db, 'customers');
  return atomic(ctx, async (u) => {
    const old = await u.get('customers', recordId);
    assertCurrent(old, id, expectedUpdatedAt);
    const next = stamped<Customer>(
      {
        ...parsed,
        nameLower: parsed.name.toLowerCase(),
        balance: (old?.balance || 0) + parsed.openingBalance - (old?.openingBalance || 0),
      },
      recordId,
      u.now,
      old,
    );
    const entryId = `opening_${recordId}`;
    const oldEntry = await u.get('ledgerEntries', entryId);
    u.put('customers', recordId, next);
    if (parsed.openingBalance || oldEntry)
      u.put(
        'ledgerEntries',
        entryId,
        stamped(
          {
            customerId: recordId,
            date: oldEntry?.date || u.now,
            type: 'opening',
            refInvoiceId: null,
            debit: Math.max(parsed.openingBalance, 0),
            credit: Math.max(-parsed.openingBalance, 0),
            mode: null,
            note: oldEntry?.note || 'Opening balance',
          },
          entryId,
          u.now,
          oldEntry,
        ),
      );
    u.audit('customer', recordId, old, next, `${old ? 'Updated' : 'Created'} ${next.name}`);
    return next;
  });
}

import { where } from '@/lib/local/protocol';
import { guarded, listRecords } from './core';
import { reconcileInvoice } from './invoices';
export async function deleteCustomer(id: string, context?: ServiceContext) {
  const ctx = serviceContext(context);
  return guarded(
    ctx,
    async () => ({
      invoices: await listRecords(ctx, 'invoices', [where('customerId', '==', id)]),
      ledger: await listRecords(ctx, 'ledgerEntries', [where('customerId', '==', id)]),
    }),
    async (u, shop, snapshot) => {
      const old = await u.get('customers', id);
      if (!old) throw new Error('Customer no longer exists.');
      for (const invoice of snapshot.invoices) await reconcileInvoice(u, shop, invoice.id, null);
      for (const entry of snapshot.ledger) {
        const current = await u.get('ledgerEntries', entry.id);
        if (current) {
          u.remove('ledgerEntries', entry.id);
          u.audit('ledger', entry.id, current, null, 'Removed with customer');
        }
      }
      u.remove('customers', id);
      u.audit(
        'customer',
        id,
        old,
        null,
        `Deleted ${old.name}, ${snapshot.invoices.length} invoices and ${snapshot.ledger.length} ledger entries; stock restored`,
      );
    },
  );
}
