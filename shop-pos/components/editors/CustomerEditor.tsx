'use client';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { Field, Input } from '@/components/ui';
import { MoneyInput } from '@/components/shared/record-utils';
import { EditorFrame } from './EditorFrame';
import { customerSchema, type CustomerForm } from '@/lib/validators';
import { saveCustomer, deleteCustomer } from '@/lib/services/customers';
import { closeEditor } from '@/lib/editor-registry';
import { message } from '@/lib/utils';
import { t } from '@/lib/i18n';
import { useRecords } from '@/lib/hooks/use-records';
import type { Customer } from '@/lib/types';
export function CustomerEditor({ record }: { record?: Customer }) {
  const [initialVersion] = useState(record?.updatedAt);
  const invoices = useRecords('invoices', {
    customerId: record?.id,
    limit: record ? undefined : 1,
  });
  const ledger = useRecords('ledgerEntries', {
    customerId: record?.id,
    limit: record ? undefined : 1,
  });
  const {
    register,
    control,
    setValue,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<CustomerForm>({
    resolver: zodResolver(customerSchema),
    defaultValues: record || { name: '', phone: '', address: '', notes: '', openingBalance: 0 },
  });
  const opening = useWatch({ control, name: 'openingBalance' });
  return (
    <EditorFrame
      title={t.copy.customer_contact_details_and_opening_balance}
      id={record?.id}
      busy={isSubmitting}
      onDelete={record ? () => deleteCustomer(record.id) : undefined}
      deleteText={`Deleting this customer also deletes their ${invoices.records.length} invoices and ${ledger.records.length} ledger entries. All associated sale stock will be restored and reports adjusted. This cannot be undone from the customer screen; audit snapshots are retained.`}
    >
      <form
        id="entity-form"
        className="form-stack"
        onSubmit={handleSubmit(async (values) => {
          try {
            await saveCustomer(values, record?.id, undefined, initialVersion);
            toast.success(t.saved);
            closeEditor();
          } catch (error) {
            setError('root', { message: message(error) });
          }
        })}
      >
        <Field label={t.copy.customer_name} error={errors.name?.message}>
          <Input autoFocus {...register('name')} />
        </Field>
        <Field label={t.copy.phone} error={errors.phone?.message}>
          <Input type="tel" {...register('phone')} />
        </Field>
        <Field label={t.copy.address} error={errors.address?.message}>
          <Input {...register('address')} />
        </Field>
        <Field
          label={t.copy.opening_balance_positive_means_customer_owes_the_shop}
          error={errors.openingBalance?.message}
        >
          <MoneyInput value={opening} onChange={(v) => setValue('openingBalance', v)} />
        </Field>
        <Field label={t.copy.notes}>
          <textarea className="input" {...register('notes')} />
        </Field>
        {errors.root && <p className="error-banner">{errors.root.message}</p>}
      </form>
    </EditorFrame>
  );
}
