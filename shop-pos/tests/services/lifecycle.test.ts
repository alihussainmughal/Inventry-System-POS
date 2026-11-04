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
