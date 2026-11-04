'use client';
import { useForm,useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { Field,Input,Select } from '@/components/ui';
import { MoneyInput } from '@/components/shared/record-utils';
import { EditorFrame } from './EditorFrame';
import { expenseSchema,type ExpenseForm } from '@/lib/validators';
import { saveExpense,deleteExpense } from '@/lib/services/expenses';
import { closeEditor } from '@/lib/editor-registry';
import { dateKey,shopDate } from '@/lib/dates';
import { formatPKR } from '@/lib/money';
import { message } from '@/lib/utils';
import { t } from '@/lib/i18n';
import type { Expense } from '@/lib/types';
export function ExpenseEditor({record}:{record?:Expense}){const {control,register,setValue,handleSubmit,setError,formState:{errors,isSubmitting}}=useForm<ExpenseForm>({resolver:zodResolver(expenseSchema),defaultValues:record||{date:new Date(),category:'misc',description:'',amount:0,supplierName:'',paymentMode:'cash'}});const value=useWatch({control}) as ExpenseForm;return <EditorFrame title="Operating costs only. Record stock purchases in the Purchases tab." id={record?.id} busy={isSubmitting} onDelete={record?()=>deleteExpense(record.id):undefined} deleteText={`This expense will be removed. Operating expenses decrease and net profit increases by ${formatPKR(record?.amount||0)} in its reporting period.`}><form id="entity-form" className="form-grid" onSubmit={handleSubmit(async values=>{try{await saveExpense(values,record?.id);toast.success(t.saved);closeEditor();}catch(error){setError('root',{message:message(error)});}})}><Field label="Date"><Input type="date" value={dateKey(value.date)} onChange={e=>e.target.value&&setValue('date',shopDate(e.target.value))}/></Field><Field label="Category" error={errors.category?.message}><Input list="expense-categories" {...register('category')}/><datalist id="expense-categories">{['rent','utilities','transport','salary','misc'].map(c=><option key={c}>{c}</option>)}</datalist></Field><div className="span-2"><Field label="Description" error={errors.description?.message}><Input {...register('description')}/></Field></div><Field label="Paid amount" error={errors.amount?.message}><MoneyInput value={value.amount} onChange={v=>setValue('amount',v)}/></Field><Field label="Payment mode"><Select {...register('paymentMode')}><option value="cash">Cash</option><option value="raast">Raast / Online</option></Select></Field><div className="span-2"><Field label="Supplier / payee (optional)"><Input {...register('supplierName')}/></Field></div>{errors.root&&<p className="error-banner span-2">{errors.root.message}</p>}</form></EditorFrame>;}
