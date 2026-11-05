import { where, limit } from '@/lib/local/protocol';
import { listRecords, serviceContext } from './core';
export async function searchInvoiceNumber(term: string, prefix: string) {
  if (!term.trim()) return [];
  const value = term.toLowerCase().startsWith(prefix.toLowerCase())
    ? prefix + term.slice(prefix.length)
    : term;
  return listRecords(serviceContext(), 'invoices', [
    where('invoiceNo', '>=', value),
    where('invoiceNo', '<=', `${value}\uf8ff`),
    limit(30),
  ]);
}
