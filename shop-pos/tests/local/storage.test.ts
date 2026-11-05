import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { LocalStore } from '@/lib/local/store';
import { LocalConflict, orderBy, where } from '@/lib/local/protocol';
import { saveProduct } from '@/lib/services/products';
import type { ServiceContext } from '@/lib/services/core';

const directories: string[] = [],
  stores: LocalStore[] = [];
function open() {
  const directory = mkdtempSync(join(tmpdir(), 'shop-local-test-'));
  directories.push(directory);
  const store = new LocalStore(join(directory, 'shop.sqlite'));
  stores.push(store);
  return {
    directory,
    store,
    ctx: {
      db: null,
      local: store.transport(),
      actorId: 'owner',
      actorEmail: 'owner@example.test',
    } as ServiceContext,
  };
}
afterEach(() => {
  for (const store of stores.splice(0)) {
    try {
      store.close();
    } catch {}
  }
  for (const directory of directories.splice(0))
    rmSync(directory, { recursive: true, force: true });
});
const product = {
  name: 'Filter',
  sku: 'F-1',
  category: 'Parts',
  purchasePrice: 50000,
  salePrice: 80000,
  stockQty: 5,
  lowStockThreshold: 1,
  unit: 'pcs',
  isActive: true,
};
describe('local durable storage', () => {
  it('persists committed shop records across reopening and creates a complete live database backup', async () => {
    const { store, ctx, directory } = open();
    store.setup('owner@example.test', 'Strong-pass-123');
    const p = await saveProduct(product, undefined, ctx);
    const backup = store.backup(join(directory, 'backups'));
    const restored = new LocalStore(backup);
    stores.push(restored);
    expect(restored.get('products', p.id)?.stockQty).toBe(5);
    expect(restored.owner()?.email).toBe('owner@example.test');
    expect(restored.db.prepare('PRAGMA integrity_check').get()?.integrity_check).toBe('ok');
    store.close();
    stores.splice(stores.indexOf(store), 1);
    const reopened = new LocalStore(join(directory, 'shop.sqlite'));
    stores.push(reopened);
    expect(reopened.get('products', p.id)?.createdAt).toEqual(p.createdAt);
    expect(reopened.list('stockMovements')).toHaveLength(1);
    expect(reopened.list('auditLogs')).toHaveLength(1);
  });
  it('rejects stale transactions and rolls back all writes when any record is invalid', async () => {
    const { store, ctx } = open();
    const p = await saveProduct(product, undefined, ctx);
    const generation = store.generation();
    await saveProduct({ ...product, stockQty: 7 }, p.id, ctx);
    expect(() => store.commit(generation, [{ kind: 'products', id: p.id, value: p }])).toThrow(
      LocalConflict,
    );
    const current = store.generation();
    expect(() =>
      store.commit(current, [
        { kind: 'products', id: p.id, value: Object.assign({}, p, { stockQty: 999 }) },
        { kind: 'products', id: 'invalid', value: p },
      ]),
    ).toThrow('Invalid record');
    expect(store.generation()).toBe(current);
    expect(store.get('products', p.id)?.stockQty).toBe(7);
  });
  it('uses salted owner credentials, validates sessions, and prevents setup overwrites', () => {
    const { store } = open();
    const token = store.setup('Owner@example.test', 'Strong-pass-123');
    expect(store.session(token)?.email).toBe('owner@example.test');
    expect(store.session('invalid')).toBeNull();
    expect(() => store.setup('other@example.test', 'Strong-pass-123')).toThrow(
      'already configured',
    );
    expect(() => store.login('owner@example.test', 'incorrect')).toThrow('incorrect');
    expect(JSON.stringify(store.db.prepare('SELECT * FROM owner').get())).not.toContain(
      'Strong-pass-123',
    );
    expect(JSON.stringify(store.db.prepare('SELECT * FROM sessions').get())).not.toContain(token);
    store.logout(token);
    expect(store.session(token)).toBeNull();
    const newToken = store.login('OWNER@example.test', 'Strong-pass-123');
    store.db.exec('UPDATE sessions SET expires=0');
    expect(store.session(newToken)).toBeNull();
  });
  it('filters dates and product names without interpreting user text as SQL', async () => {
    const { store, ctx } = open();
    await saveProduct(product, undefined, ctx);
    await saveProduct({ ...product, name: "' OR 1=1 --", sku: 'SQL' }, undefined, ctx);
    expect(store.list('products', [where('nameLower', '==', "' or 1=1 --")])).toHaveLength(1);
    expect(
      store.list('stockMovements', [
        where('date', '>=', new Date(0)),
        where('date', '<', new Date('2000-01-01')),
      ]),
    ).toHaveLength(0);
    expect(store.list('products', [orderBy('nameLower')])).toHaveLength(2);
  });
});
