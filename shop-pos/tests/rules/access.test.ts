import { beforeAll, afterAll, describe, it } from 'vitest';
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { readFileSync } from 'node:fs';
import { doc, getDoc, setDoc, Timestamp } from 'firebase/firestore';
let env: RulesTestEnvironment;
beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-shop-pos-rules',
    firestore: { host: '127.0.0.1', port: 8080, rules: readFileSync('firestore.rules', 'utf8') },
  });
  await env.clearFirestore();
});
afterAll(async () => {
  await env.cleanup();
});
const product = {
  name: 'Test filter',
  purchasePrice: 100,
  salePrice: 200,
  stockQty: 5,
  isActive: true,
  createdAt: Timestamp.now(),
  updatedAt: Timestamp.now(),
};
describe('admin-only Firestore rules', () => {
  it('denies unauthenticated reads and writes', async () => {
    const db = env.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(db, 'products', 'unauth')));
    await assertFails(setDoc(doc(db, 'products', 'unauth'), product));
  });
  it('denies non-admin reads and writes', async () => {
    const db = env.authenticatedContext('regular', { admin: false }).firestore();
    await assertFails(getDoc(doc(db, 'products', 'regular')));
    await assertFails(setDoc(doc(db, 'products', 'regular'), product));
  });
  it('allows admin records and rejects invalid money types', async () => {
    const db = env.authenticatedContext('owner', { admin: true }).firestore();
    await assertSucceeds(setDoc(doc(db, 'products', 'valid'), product));
    await assertSucceeds(getDoc(doc(db, 'products', 'valid')));
    await assertFails(setDoc(doc(db, 'products', 'negative'), { ...product, salePrice: -1 }));
    await assertFails(setDoc(doc(db, 'products', 'decimal'), { ...product, salePrice: 12.5 }));
  });
  it('denies unknown collections even for admins', async () => {
    const db = env.authenticatedContext('owner', { admin: true }).firestore();
    await assertFails(setDoc(doc(db, 'unknown', 'test'), product));
  });
  it('requires audit attribution and preserves evidence', async () => {
    const db = env.authenticatedContext('owner', { admin: true }).firestore();
    const audit = { ...product, at: Timestamp.now(), actorId: 'owner' };
    await assertSucceeds(setDoc(doc(db, 'auditLogs', 'rules-audit'), audit));
    await assertFails(setDoc(doc(db, 'auditLogs', 'rules-audit'), audit));
    await assertFails(
      setDoc(doc(db, 'auditLogs', 'forged'), { ...audit, actorId: 'another-owner' }),
    );
  });
});
