'use client';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { Field, Input, Select, Button } from '@/components/ui';
import { MoneyInput } from '@/components/shared/record-utils';
import { EditorFrame } from './EditorFrame';
import { ledgerSchema, type LedgerForm } from '@/lib/validators';
import { saveLedger, deleteLedger } from '@/lib/services/ledger';
import { closeEditor, openEditor } from '@/lib/editor-registry';
import { useCustomers } from '@/lib/hooks/use-records';
import { dateKey, shopDate } from '@/lib/dates';
import { formatPKR } from '@/lib/money';
import { message } from '@/lib/utils';
import { t } from '@/lib/i18n';
import type { LedgerEntry } from '@/lib/types';
export function LedgerEntryEditor({
  record,
  customerId,
}: {
  record?: LedgerEntry;
  customerId?: string;
}) {
  const [initialVersion] = useState(record?.updatedAt);
  const { records } = useCustomers();
  const defaults: LedgerForm = record
    ? { ...record, type: record.type === 'invoice' ? 'adjustment' : record.type }
    : {
        customerId: customerId || '',
        date: new Date(),
        type: 'payment',
        debit: 0,
        credit: 0,
        mode: 'cash',
        note: '',
      };
  const {
    control,
    register,
    setValue,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<LedgerForm>({ resolver: zodResolver(ledgerSchema), defaultValues: defaults });
  const value = useWatch({ control }) as LedgerForm;
  if (record?.refInvoiceId)
    return (
      <div className="editor-body">
        <div className="warning-banner">
          {t.copy.this_entry_belongs_to_an_invoice_edit_the_invoice_s_total_custome}
        </div>
        <Button className="mt-4" onClick={() => openEditor('invoice', record.refInvoiceId!)}>
          {t.copy.open_invoice_editor}
        </Button>
      </div>
    );
  return (
    <EditorFrame
      title={t.copy.positive_customer_balances_are_amounts_owed_to_your_shop}
      id={record?.id}
      busy={isSubmitting}
      onDelete={record ? () => deleteLedger(record.id) : undefined}
      deleteText={`This entry will be removed. The customer’s balance will ${record && record.credit > record.debit ? 'increase' : 'decrease'} by ${formatPKR(Math.abs((record?.debit || 0) - (record?.credit || 0)))}.`}
    >
      <form
        id="entity-form"
        className="form-grid"
        onSubmit={handleSubmit(async (values) => {
          try {
            await saveLedger(values, record?.id, undefined, initialVersion);
            toast.success(t.saved);
            closeEditor();
          } catch (error) {
            setError('root', { message: message(error) });
          }
        })}
      >
        <Field label={t.copy.customer} error={errors.customerId?.message}>
          <Select {...register('customerId')}>
            <option value="">{t.copy.choose_customer}</option>
            {records.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t.copy.date}>
          <Input
            type="date"
            value={dateKey(value.date)}
            onChange={(e) => e.target.value && setValue('date', shopDate(e.target.value))}
          />
        </Field>
        <Field label={t.copy.entry_type}>
          <Select {...register('type')}>
            <option value="payment">{t.copy.payment_received}</option>
            <option value="adjustment">{t.copy.manual_adjustment}</option>
            <option value="opening">{t.copy.opening_balance}</option>
          </Select>
        </Field>
        <Field label={t.copy.payment_mode}>
          <Select
            value={value.mode || ''}
            onChange={(e) => setValue('mode', (e.target.value as 'cash' | 'raast') || null)}
          >
            <option value="">{t.copy.no_cash_movement}</option>
            <option value="cash">{t.copy.cash}</option>
            <option value="raast">{t.copy.raast_online}</option>
          </Select>
        </Field>
        <Field label={t.copy.debit_increases_amount_owed} error={errors.debit?.message}>
          <MoneyInput value={value.debit} onChange={(v) => setValue('debit', v)} />
        </Field>
        <Field label={t.copy.credit_reduces_amount_owed} error={errors.credit?.message}>
          <MoneyInput value={value.credit} onChange={(v) => setValue('credit', v)} />
        </Field>
        <div className="span-2">
          <Field label={t.copy.description_note}>
            <textarea className="input" {...register('note')} />
          </Field>
        </div>
        {errors.root && <p className="error-banner span-2">{errors.root.message}</p>}
      </form>
    </EditorFrame>
  );
}
