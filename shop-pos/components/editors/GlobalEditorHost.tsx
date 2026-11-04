'use client';
import { t } from '@/lib/i18n';
import { useEditor, closeEditor, type EditorRequest } from '@/lib/editor-registry';
import { useRecord } from '@/lib/hooks/use-records';
import { Modal, Skeleton } from '@/components/ui';
import { ProductEditor } from './ProductEditor';
import { InvoiceEditor } from './InvoiceEditor';
import { LedgerEntryEditor } from './LedgerEntryEditor';
import { ExpenseEditor } from './ExpenseEditor';
import { PurchaseEditor } from './PurchaseEditor';
import { CustomerEditor } from './CustomerEditor';
import type { Product, Invoice, Customer, LedgerEntry, Expense, Purchase } from '@/lib/types';
const collections = {
  product: 'products',
  invoice: 'invoices',
  customer: 'customers',
  ledger: 'ledgerEntries',
  expense: 'expenses',
  purchase: 'purchases',
} as const;
function Content({ request }: { request: EditorRequest }) {
  const { record, loading, error } = useRecord(collections[request.type], request.id);
  if (request.id && loading) return <Skeleton />;
  if (error) return <p className="error-banner">{error}</p>;
  if (request.id && !record)
    return <p className="editor-body">{t.copy.this_record_no_longer_exists}</p>;
  switch (request.type) {
    case 'product':
      return <ProductEditor record={(record as Product) || undefined} />;
    case 'invoice':
      return <InvoiceEditor record={(record as Invoice) || undefined} />;
    case 'customer':
      return <CustomerEditor record={(record as Customer) || undefined} />;
    case 'ledger':
      return (
        <LedgerEntryEditor
          record={(record as LedgerEntry) || undefined}
          customerId={request.customerId}
        />
      );
    case 'expense':
      return <ExpenseEditor record={(record as Expense) || undefined} />;
    case 'purchase':
      return <PurchaseEditor record={(record as Purchase) || undefined} />;
    default:
      throw new Error('Unsupported editor type.');
  }
}
export function GlobalEditorHost() {
  const request = useEditor();
  return (
    <Modal
      open={Boolean(request)}
      onOpenChange={(open) => !open && closeEditor()}
      title={
        request
          ? `${request.id ? 'Edit' : 'New'} ${request.type === 'ledger' ? 'ledger entry' : request.type}`
          : 'Editor'
      }
      drawer
    >
      {request && (
        <Content
          key={`${request.type}-${request.id || 'new'}-${request.customerId || ''}`}
          request={request}
        />
      )}
    </Modal>
  );
}
