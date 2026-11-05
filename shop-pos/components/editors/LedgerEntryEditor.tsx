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
  const [withDiscount, setWithDiscount] = useState(Boolean(record?.discountAmount));
  const { records } = useCustomers();
  const defaults: LedgerForm = record
    ? {
        ...record,
        type: record.type === 'invoice' || record.type === 'return' ? 'adjustment' : record.type,
      }
    : {
        customerId: customerId || '',
        date: new Date(),
        type: 'payment',
        debit: 0,
        credit: 0,
        discountAmount: 0,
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
  const selectedCustomer = records.find((c) => c.id === value.customerId);
  const cashReceived = value.credit - (value.discountAmount || 0);
  const availableBalance =
    (selectedCustomer?.balance || 0) +
    (record?.customerId === value.customerId ? record.credit - record.debit : 0);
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
          <Select {...register('customerId')} value={value.customerId}>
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
          <Select
            value={value.type}
            onChange={(e) => {
              setValue('type', e.target.value as LedgerForm['type']);
              setValue('debit', 0);
              setValue('credit', 0);
              setValue('discountAmount', 0);
              setWithDiscount(false);
            }}
          >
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
        {value.type === 'payment' ? (
          <>
            <div className="span-2 payment-balance">
              Customer balance: <strong>{formatPKR(availableBalance)}</strong>
            </div>
            <Field label="Amount received" error={errors.credit?.message}>
              <MoneyInput
                label="Amount received"
                value={cashReceived}
                onChange={(v) => {
                  if (withDiscount) setValue('discountAmount', value.credit - v);
                  else {
                    setValue('credit', v);
                    setValue('discountAmount', 0);
                  }
                }}
              />
            </Field>
            <label className="check-label">
              <input
                type="checkbox"
                checked={withDiscount}
                onChange={(e) => {
                  setWithDiscount(e.target.checked);
                  if (e.target.checked) {
                    const settled = Math.max(availableBalance, value.credit);
                    setValue('credit', settled);
                    setValue('discountAmount', settled - cashReceived);
                  } else {
                    setValue('credit', cashReceived);
                    setValue('discountAmount', 0);
                  }
                }}
              />
              Settle the difference as discount
            </label>
            {withDiscount && (
              <>
                <Field label="Amount settled">
                  <MoneyInput
                    label="Amount settled"
                    value={value.credit}
                    onChange={(v) => {
                      setValue('credit', v);
                      setValue('discountAmount', v - cashReceived);
                    }}
                  />
                </Field>
                <div className="payment-discount">
                  <span>Discount given</span>
                  <strong>{formatPKR(value.discountAmount || 0)}</strong>
                  <small>Settled amount − received amount</small>
                </div>
              </>
            )}
            <p className="span-2 muted">
              Remaining balance: {formatPKR(availableBalance - value.credit)}. Receipts and
              discounts settle the oldest unpaid bills first.
            </p>
            {errors.discountAmount && (
              <p role="alert" className="error-banner span-2">
                {errors.discountAmount.message}
              </p>
            )}
          </>
        ) : (
          <>
            <Field label={t.copy.debit_increases_amount_owed} error={errors.debit?.message}>
              <MoneyInput value={value.debit} onChange={(v) => setValue('debit', v)} />
            </Field>
            <Field label={t.copy.credit_reduces_amount_owed} error={errors.credit?.message}>
              <MoneyInput value={value.credit} onChange={(v) => setValue('credit', v)} />
            </Field>
          </>
        )}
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
