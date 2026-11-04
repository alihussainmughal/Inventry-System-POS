'use client';
import { useForm,useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { Field,Input } from '@/components/ui';
import { MoneyInput } from '@/components/shared/record-utils';
import { EditorFrame } from './EditorFrame';
import { customerSchema,type CustomerForm } from '@/lib/validators';
import { saveCustomer } from '@/lib/services/customers';
import { closeEditor } from '@/lib/editor-registry';
import { message } from '@/lib/utils';
import { t } from '@/lib/i18n';
import type { Customer } from '@/lib/types';
export function CustomerEditor({record}:{record?:Customer}){const {register,control,setValue,handleSubmit,setError,formState:{errors,isSubmitting}}=useForm<CustomerForm>({resolver:zodResolver(customerSchema),defaultValues:record||{name:'',phone:'',address:'',notes:'',openingBalance:0}});const opening=useWatch({control,name:'openingBalance'});return <EditorFrame title="Customer contact details and opening balance." id={record?.id} busy={isSubmitting}><form id="entity-form" className="form-stack" onSubmit={handleSubmit(async values=>{try{await saveCustomer(values,record?.id);toast.success(t.saved);closeEditor();}catch(error){setError('root',{message:message(error)});}})}><Field label="Customer name" error={errors.name?.message}><Input autoFocus {...register('name')}/></Field><Field label="Phone" error={errors.phone?.message}><Input type="tel" {...register('phone')}/></Field><Field label="Address" error={errors.address?.message}><Input {...register('address')}/></Field><Field label="Opening balance · positive means customer owes the shop" error={errors.openingBalance?.message}><MoneyInput value={opening} onChange={v=>setValue('openingBalance',v)}/></Field><Field label="Notes"><textarea className="input" {...register('notes')}/></Field>{errors.root&&<p className="error-banner">{errors.root.message}</p>}</form></EditorFrame>;}
