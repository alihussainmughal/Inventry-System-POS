import { where } from '@/lib/local/protocol';
import { settingsSchema, type SettingsForm } from '@/lib/validators';
import { serviceContext, guarded, listRecords, stamped, type ServiceContext } from './core';
import type { Shop } from '@/lib/types';
export async function saveSettings(input: SettingsForm, context?: ServiceContext) {
  const parsed = settingsSchema.parse(input),
    ctx = serviceContext(context);
  return guarded(
    ctx,
    () =>
      listRecords(ctx, 'invoices', [
        where('invoiceNo', '>=', `${parsed.invoicePrefix}-`),
        where('invoiceNo', '<=', `${parsed.invoicePrefix}-\uf8ff`),
      ]),
    async (u, old, invoices) => {
      const used = invoices
        .map((i) => Number(i.invoiceNo.slice(parsed.invoicePrefix.length + 1)))
        .filter(Number.isFinite);
      if (used.length && parsed.nextInvoiceNo <= Math.max(...used))
        throw new Error(
          `Next invoice number must be greater than ${Math.max(...used)} for this prefix.`,
        );
      const next = stamped<Shop>({ ...parsed, revision: old.revision + 1 }, 'shop', u.now, old);
      u.put('settings', 'shop', next);
      u.audit('settings', 'shop', old, next, 'Updated shop details and preferences');
      return next;
    },
  );
}
