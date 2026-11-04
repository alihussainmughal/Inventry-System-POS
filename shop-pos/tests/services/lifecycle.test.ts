import { beforeAll,afterAll,beforeEach,describe,it,expect } from 'vitest';
import { initializeTestEnvironment,type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { readFileSync } from 'node:fs';
import type { Firestore } from 'firebase/firestore';
import { saveProduct,hideProduct } from '@/lib/services/products';
import { listRecords,type ServiceContext } from '@/lib/services/core';
let env:RulesTestEnvironment,ctx:ServiceContext;
beforeAll(async()=>{env=await initializeTestEnvironment({projectId:'demo-shop-pos-services',firestore:{host:'127.0.0.1',port:8080,rules:readFileSync('firestore.rules','utf8')}});ctx={db:env.authenticatedContext('test-owner',{admin:true}).firestore() as unknown as Firestore,actorId:'test-owner',actorEmail:'owner@test.local'};});
beforeEach(async()=>{await env.clearFirestore();});
afterAll(async()=>{await env.cleanup();});
const product={name:'Oil filter',sku:'FLT-1',category:'Filters',purchasePrice:50000,salePrice:80000,stockQty:20,lowStockThreshold:5,unit:'pcs',isActive:true};
describe('atomic inventory services',()=>{
 it('keeps stock movements equal to stock and audits every correction',async()=>{const p=await saveProduct(product,undefined,ctx);await saveProduct({...p,stockQty:12,salePrice:90000},p.id,ctx);const movements=await listRecords(ctx,'stockMovements');expect(movements.reduce((n,m)=>n+m.qtyChange,0)).toBe(12);expect((await listRecords(ctx,'auditLogs')).length).toBe(2);await hideProduct(p.id,ctx);expect((await listRecords(ctx,'products'))[0].isActive).toBe(false);expect((await listRecords(ctx,'products'))[0].stockQty).toBe(12);});
});

import { saveCustomer } from '@/lib/services/customers';
import { saveInvoice,deleteInvoice } from '@/lib/services/invoices';
import { aggregateReport } from '@/lib/calc/reports';
import type { InvoiceForm } from '@/lib/validators';
const customer=(name:string)=>({name,phone:'03001234567',address:'Lahore',notes:'',openingBalance:0});
describe('invoice consistency engine',()=>{
 it('edits a past paid invoice across quantity, customer, payment and date, then fully reverses deletion',async()=>{
 const p=await saveProduct(product,undefined,ctx),a=await saveCustomer(customer('Ali'),undefined,ctx),b=await saveCustomer(customer('Bilal'),undefined,ctx);
 const input:InvoiceForm={date:new Date('2026-10-01T07:00:00Z'),customerId:a.id,customerName:a.name,lines:[{productId:p.id,name:p.name,sku:p.sku,qty:2,unitPrice:80000,costPrice:50000,discountType:'amount',discountValue:0,lineTotal:0}],paymentMode:'cash',amountPaid:200000,raastRef:'',note:''};
 const invoice=await saveInvoice(input,undefined,ctx);expect(invoice.change).toBe(40000);expect((await listRecords(ctx,'products'))[0].stockQty).toBe(18);expect((await listRecords(ctx,'customers')).find(c=>c.id===a.id)?.balance).toBe(0);expect((await listRecords(ctx,'ledgerEntries')).filter(e=>e.refInvoiceId===invoice.id).reduce((n,e)=>n+e.debit-e.credit,0)).toBe(0);
 const edited=await saveInvoice({...input,customerId:b.id,date:new Date('2026-11-04T07:00:00Z'),paymentMode:'credit',amountPaid:50000,lines:[{...input.lines[0],qty:3,costPrice:55000}]},invoice.id,ctx);
 expect(edited.invoiceNo).toBe(invoice.invoiceNo);expect(edited.balanceDue).toBe(190000);expect((await listRecords(ctx,'products'))[0].stockQty).toBe(17);const customers=await listRecords(ctx,'customers');expect(customers.find(c=>c.id===a.id)?.balance).toBe(0);expect(customers.find(c=>c.id===b.id)?.balance).toBe(190000);const entries=await listRecords(ctx,'ledgerEntries');expect(entries.every(e=>e.customerId===b.id)).toBe(true);expect(entries.every(e=>e.date.toISOString()==='2026-11-04T07:00:00.000Z')).toBe(true);expect(aggregateReport([edited],[],[],customers,entries).netProfit).toBe(75000);
 await deleteInvoice(invoice.id,ctx);expect((await listRecords(ctx,'products'))[0].stockQty).toBe(20);expect((await listRecords(ctx,'customers')).every(c=>c.balance===0)).toBe(true);expect(await listRecords(ctx,'ledgerEntries')).toHaveLength(0);expect(await listRecords(ctx,'invoices')).toHaveLength(0);const logs=(await listRecords(ctx,'auditLogs')).filter(a=>a.entityType==='invoice');expect(logs).toHaveLength(3);expect(logs.some(a=>a.action==='delete'&&a.before?.invoiceNo===invoice.invoiceNo)).toBe(true);
 });
 it('assigns unique invoice numbers for concurrent sales and retains cost snapshots',async()=>{const p=await saveProduct(product,undefined,ctx);const input:InvoiceForm={date:new Date(),customerId:null,customerName:'Walk-in',lines:[{productId:p.id,name:p.name,sku:p.sku,qty:1,unitPrice:p.salePrice,costPrice:p.purchasePrice,discountType:'amount',discountValue:0,lineTotal:0}],paymentMode:'cash',amountPaid:p.salePrice,raastRef:'',note:''};const invoices=await Promise.all([saveInvoice(input,undefined,ctx),saveInvoice(input,undefined,ctx)]);expect(new Set(invoices.map(i=>i.invoiceNo)).size).toBe(2);await saveProduct({...p,stockQty:18,purchasePrice:60000},p.id,ctx);expect((await listRecords(ctx,'invoices')).every(i=>i.lines[0].costPrice===50000)).toBe(true);});
});

import { saveLedger,deleteLedger } from '@/lib/services/ledger';
import { deleteCustomer } from '@/lib/services/customers';
describe('customer and ledger lifecycle',()=>{
 it('edits and deletes payments and opening balances without losing running balance',async()=>{const c=await saveCustomer({...customer('Ali'),openingBalance:100000},undefined,ctx);const payment=await saveLedger({customerId:c.id,date:new Date(),type:'payment',debit:0,credit:30000,mode:'cash',note:'Received'},undefined,ctx);expect((await listRecords(ctx,'customers'))[0].balance).toBe(70000);await saveLedger({...payment,type:'payment',credit:45000,mode:'raast'},payment.id,ctx);expect((await listRecords(ctx,'customers'))[0].balance).toBe(55000);await deleteLedger(payment.id,ctx);expect((await listRecords(ctx,'customers'))[0].balance).toBe(100000);const opening=(await listRecords(ctx,'ledgerEntries'))[0];await saveLedger({...opening,type:'opening',debit:120000},opening.id,ctx);expect((await listRecords(ctx,'customers'))[0].openingBalance).toBe(120000);await deleteLedger(opening.id,ctx);expect((await listRecords(ctx,'customers'))[0].balance).toBe(0);expect((await listRecords(ctx,'customers'))[0].openingBalance).toBe(0);});
 it('moves an adjustment between customers and reverses customer cascade stock',async()=>{const a=await saveCustomer(customer('Ali'),undefined,ctx),b=await saveCustomer(customer('Bilal'),undefined,ctx);const entry=await saveLedger({customerId:a.id,date:new Date(),type:'adjustment',debit:2000,credit:0,mode:null,note:'Adjustment'},undefined,ctx);await saveLedger({...entry,type:'adjustment',customerId:b.id,debit:4000},entry.id,ctx);expect((await listRecords(ctx,'customers')).find(c=>c.id===a.id)?.balance).toBe(0);expect((await listRecords(ctx,'customers')).find(c=>c.id===b.id)?.balance).toBe(4000);const p=await saveProduct(product,undefined,ctx);await saveInvoice({date:new Date(),customerId:b.id,customerName:b.name,lines:[{productId:p.id,name:p.name,sku:p.sku,qty:2,unitPrice:p.salePrice,costPrice:p.purchasePrice,discountType:'amount',discountValue:0,lineTotal:0}],paymentMode:'credit',amountPaid:0,raastRef:'',note:''},undefined,ctx);await deleteCustomer(b.id,ctx);expect((await listRecords(ctx,'products'))[0].stockQty).toBe(20);expect(await listRecords(ctx,'invoices')).toHaveLength(0);expect(await listRecords(ctx,'ledgerEntries')).toHaveLength(0);expect(await listRecords(ctx,'customers')).toHaveLength(1);});
});
