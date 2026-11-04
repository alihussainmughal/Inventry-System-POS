'use client';
import { Input, Badge } from '@/components/ui';
import { toPaisa } from '@/lib/money';
import { displayDate } from '@/lib/dates';
import type { Base } from '@/lib/types';
export function MoneyInput({value,onChange,label,disabled=false}:{value:number;onChange:(v:number)=>void;label?:string;disabled?:boolean}){return <div className="money-input"><span>Rs.</span><Input type="number" step="0.01" aria-label={label} disabled={disabled} value={Number.isFinite(value)?value/100:0} onChange={e=>{try{onChange(toPaisa(e.target.value||'0'));}catch{e.target.setCustomValidity('Use at most 2 decimal places.');return;}e.target.setCustomValidity('');}}/></div>;}
export function Edited({record}:{record:Base}){return record.updatedAt.getTime()-record.createdAt.getTime()>1000?<span title={`Edited ${displayDate(record.updatedAt,'dd MMM yyyy, HH:mm')}`}><Badge>Edited</Badge></span>:null;}
export function LoadError({error}:{error:string}){return error?<div className="error-banner" role="alert">{error}</div>:null;}
