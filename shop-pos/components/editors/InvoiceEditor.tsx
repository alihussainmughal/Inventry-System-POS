'use client';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { EditorFrame } from './EditorFrame';
import { ReturnFields } from '@/components/pos/sale-adjustments';
import { invoiceBalanceEffect } from '@/lib/calc/returns';
import { InvoiceFields } from '@/components/pos/invoice-fields';
import { invoiceSchema, type InvoiceForm } from '@/lib/validators';
import { saveInvoice, deleteInvoice } from '@/lib/services/invoices';
import { closeEditor } from '@/lib/editor-registry';
import { message } from '@/lib/utils';
import { t } from '@/lib/i18n';
import { formatPKR } from '@/lib/money';
import type { Invoice } from '@/lib/types';
export function InvoiceEditor({ record }: { record?: Invoice }) {
  const [initialVersion] = useState(record?.updatedAt);
  const defaults: InvoiceForm = record || {
    date: new Date(),
    customerId: null,
    customerName: 'Walk-in customer',
    lines: [],
    paymentMode: 'cash',
    amountPaid: 0,
    raastRef: '',
    note: '',
  };
  const {
    control,
    setValue,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<InvoiceForm>({ resolver: zodResolver(invoiceSchema), defaultValues: defaults });
  const values = useWatch({ control }) as InvoiceForm;
  return (
    <EditorFrame
      title={
        record
          ? `${record.invoiceNo} · All fields are editable, including past paid invoices.`
          : 'Create a new invoice.'
      }
      id={record?.id}
      busy={isSubmitting}
      onDelete={record ? () => deleteInvoice(record.id) : undefined}
      deleteText={`Stock for ${new Set(record?.lines.map((l) => l.productId)).size} products will be restored.${record?.customerId ? ` ${record.customerName}’s balance will decrease by ${formatPKR(invoiceBalanceEffect(record))}.` : ''} This invoice will be removed from revenue and profit reports.`}
    >
      <form
        id="entity-form"
        onSubmit={handleSubmit(async (values) => {
          try {
            await saveInvoice(values, record?.id, undefined, initialVersion);
            toast.success(t.saved);
            closeEditor();
          } catch (error) {
            setError('root', { message: message(error) });
          }
        })}
      >
        <InvoiceFields
          value={values}
          onChange={(patch) => {
            for (const key of Object.keys(patch) as (keyof InvoiceForm)[])
              setValue(key, patch[key] as never, { shouldValidate: false });
          }}
        />
        {record && (
          <ReturnFields value={values} onChange={(patch) => setValue('returns', patch.returns)} />
        )}
        {Object.keys(errors).length > 0 && (
          <div className="error-banner">
            {errors.root?.message ||
              errors.lines?.message ||
              'Check the invoice: add items, positive quantities, valid amounts and a date.'}
          </div>
        )}
      </form>
    </EditorFrame>
  );
}
