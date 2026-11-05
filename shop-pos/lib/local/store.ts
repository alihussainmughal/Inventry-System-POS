// Server-only: no import from client components. Node 24 supplies SQLite on Windows.
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { randomBytes, scryptSync, timingSafeEqual, createHash } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { DEFAULT_SHOP, type CollectionName, type EntityMap } from '@/lib/types';
import {
  decodeLocal,
  encodeLocal,
  LocalConflict,
  type Constraint,
  type LocalTransport,
  type ShopUser,
  type Write,
} from './protocol';

const collections = new Set([
  'settings',
  'categories',
  'products',
  'customers',
  'invoices',
  'ledgerEntries',
  'stockMovements',
  'expenses',
  'purchases',
  'auditLogs',
]);
const fields = new Set([
  'date',
  'at',
  'createdAt',
  'updatedAt',
  'nameLower',
  'customerId',
  'entityId',
  'invoiceNo',
  'productIds',
  'returnPeriods',
  'addToInventory',
]);
const dateFields = new Set(['date', 'at', 'createdAt', 'updatedAt']);
const hash = (value: string) => createHash('sha256').update(value).digest('hex');
function checkKind(kind: string): asserts kind is CollectionName {
  if (!collections.has(kind)) throw new Error('Unknown record collection.');
}
function checkId(id: string) {
  if (typeof id !== 'string' || !id || id.length > 200 || /[\x00-\x1f/\\]/.test(id))
    throw new Error('Invalid record ID.');
}
function parse<T>(body: unknown): T {
  return decodeLocal(JSON.parse(String(body))) as T;
}
type OwnerRow = { id: string; email: string; salt: string; password: string };

export class LocalStore {
  readonly db: DatabaseSync;
  private loginFailures = 0;
  private loginWindow = 0;
  constructor(readonly filename: string) {
    mkdirSync(dirname(filename), { recursive: true });
    this.db = new DatabaseSync(filename, { timeout: 5000 });
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = FULL;
      CREATE TABLE IF NOT EXISTS meta (id INTEGER PRIMARY KEY CHECK(id=1), generation INTEGER NOT NULL);
      INSERT OR IGNORE INTO meta VALUES (1, 0);
      CREATE TABLE IF NOT EXISTS documents (collection TEXT NOT NULL, id TEXT NOT NULL, body TEXT NOT NULL CHECK(json_valid(body)), PRIMARY KEY(collection,id));
      CREATE INDEX IF NOT EXISTS documents_date ON documents(collection, json_extract(body, '$.date.$shopDate'));
      CREATE INDEX IF NOT EXISTS documents_name ON documents(collection, json_extract(body, '$.nameLower'));
      CREATE INDEX IF NOT EXISTS documents_customer ON documents(collection, json_extract(body, '$.customerId'));
      CREATE TABLE IF NOT EXISTS owner (id TEXT PRIMARY KEY CHECK(id='owner'), email TEXT NOT NULL, salt TEXT NOT NULL, password TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, expires INTEGER NOT NULL);
      PRAGMA user_version = 1;
    `);
  }
  close() {
    this.db.close();
  }
  generation() {
    return Number(this.db.prepare('SELECT generation FROM meta WHERE id=1').get()!.generation);
  }
  get<K extends CollectionName>(kind: K, id: string): EntityMap[K] | null {
    checkKind(kind);
    checkId(id);
    const row = this.db
      .prepare('SELECT body FROM documents WHERE collection=? AND id=?')
      .get(kind, id);
    return row ? parse<EntityMap[K]>(row.body) : null;
  }
  list<K extends CollectionName>(kind: K, constraints: Constraint[] = []): EntityMap[K][] {
    checkKind(kind);
    if (!Array.isArray(constraints) || constraints.length > 20) throw new Error('Invalid filters.');
    const conditions = ['collection=?'],
      args: SQLInputValue[] = [kind],
      orders: string[] = [];
    let max: number | undefined;
    for (const c of constraints) {
      if (c.type === 'limit') {
        if (!Number.isSafeInteger(c.count) || c.count < 1) throw new Error('Invalid limit.');
        max = c.count;
        continue;
      }
      if (!fields.has(c.field)) throw new Error('Invalid filter field.');
      const path = `$.${c.field}${dateFields.has(c.field) ? '.$shopDate' : ''}`;
      const expression = `json_extract(body, '${path}')`;
      if (c.type === 'order') {
        if (!['asc', 'desc'].includes(c.direction)) throw new Error('Invalid sort.');
        conditions.push(`${expression} IS NOT NULL`);
        orders.push(`${expression} ${c.direction}`);
      } else if (c.type === 'where') {
        const value =
          c.value instanceof Date
            ? c.value.toISOString()
            : typeof c.value === 'boolean'
              ? Number(c.value)
              : c.value;
        if (value !== null && typeof value !== 'string' && typeof value !== 'number')
          throw new Error('Invalid filter value.');
        if (c.op === 'array-contains')
          conditions.push(`EXISTS (SELECT 1 FROM json_each(body, '${path}') WHERE value=?)`);
        else {
          const op = (
            { '==': '=', '>=': '>=', '<=': '<=', '>': '>', '<': '<' } as Record<string, string>
          )[c.op];
          if (!op) throw new Error('Invalid filter operator.');
          conditions.push(`${expression} ${value === null && op === '=' ? 'IS' : op} ?`);
        }
        args.push(value as SQLInputValue);
      } else throw new Error('Invalid filter.');
    }
    orders.push('id ASC');
    if (max !== undefined) args.push(max);
    return this.db
      .prepare(
        `SELECT body FROM documents WHERE ${conditions.join(' AND ')} ORDER BY ${orders.join(', ')}${max === undefined ? '' : ' LIMIT ?'}`,
      )
      .all(...args)
      .map((row) => parse<EntityMap[K]>(row.body));
  }
  commit(generation: number, writes: Write[], actor?: ShopUser) {
    if (!Number.isSafeInteger(generation) || !Array.isArray(writes) || writes.length > 10000)
      throw new Error('Invalid transaction.');
    this.db.exec('BEGIN IMMEDIATE');
    try {
      if (this.generation() !== generation)
        throw new LocalConflict('Data changed. Retry the operation.');
      const put = this.db.prepare(
        'INSERT INTO documents VALUES (?, ?, ?) ON CONFLICT(collection,id) DO UPDATE SET body=excluded.body',
      );
      const remove = this.db.prepare('DELETE FROM documents WHERE collection=? AND id=?');
      for (const { kind, id, value } of writes) {
        checkKind(kind);
        checkId(id);
        if (kind === 'auditLogs' && (!value || this.get(kind, id)))
          throw new Error('Activity records cannot be changed or deleted.');
        if (value) {
          if (
            value.id !== id ||
            !(value.createdAt instanceof Date) ||
            !(value.updatedAt instanceof Date)
          )
            throw new Error('Invalid record.');
          const record =
            kind === 'auditLogs' && actor
              ? { ...value, actorId: actor.uid, actorEmail: actor.email }
              : value;
          put.run(kind, id, JSON.stringify(encodeLocal(record)));
        } else remove.run(kind, id);
      }
      this.db.exec('UPDATE meta SET generation=generation+1 WHERE id=1; COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }
  owner(): ShopUser | null {
    const row = this.db.prepare('SELECT id,email FROM owner').get();
    return row ? { uid: String(row.id), email: String(row.email) } : null;
  }
  setup(email: string, password: string) {
    if (this.owner()) throw new Error('The owner account is already configured. Sign in.');
    if (
      typeof email !== 'string' ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      email.length > 254
    )
      throw new Error('Enter a valid email.');
    if (typeof password !== 'string' || password.length < 10 || password.length > 256)
      throw new Error('Use a password between 10 and 256 characters.');
    const salt = randomBytes(32).toString('hex');
    const passwordHash = scryptSync(password, salt, 64).toString('hex');
    const now = new Date();
    this.db.exec('BEGIN IMMEDIATE');
    try {
      this.db
        .prepare('INSERT INTO owner VALUES (?, ?, ?, ?)')
        .run('owner', email.trim().toLowerCase(), salt, passwordHash);
      const shop = { ...DEFAULT_SHOP, address: '', phone: '', createdAt: now, updatedAt: now };
      this.db
        .prepare('INSERT OR IGNORE INTO documents VALUES (?, ?, ?)')
        .run('settings', 'shop', JSON.stringify(encodeLocal(shop)));
      this.db.exec('UPDATE meta SET generation=generation+1 WHERE id=1; COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
    return this.login(email, password);
  }
  login(email: string, password: string) {
    if (Date.now() - this.loginWindow > 60000) {
      this.loginFailures = 0;
      this.loginWindow = Date.now();
    }
    if (this.loginFailures >= 10)
      throw new Error('Too many attempts. Wait one minute and try again.');
    const owner = this.db.prepare('SELECT * FROM owner').get() as OwnerRow | undefined;
    if (typeof password !== 'string' || password.length > 256 || typeof email !== 'string')
      throw new Error('Invalid sign-in details.');
    const candidate = scryptSync(password, owner?.salt || 'no-owner-yet', 64);
    if (
      !owner ||
      owner.email !== email.trim().toLowerCase() ||
      !timingSafeEqual(candidate, Buffer.from(owner.password, 'hex'))
    ) {
      this.loginFailures++;
      throw new Error('Email or password is incorrect.');
    }
    this.loginFailures = 0;
    this.db.prepare('DELETE FROM sessions WHERE expires < ?').run(Date.now());
    const token = randomBytes(32).toString('hex');
    this.db
      .prepare('INSERT INTO sessions VALUES (?, ?)')
      .run(hash(token), Date.now() + 12 * 60 * 60 * 1000);
    return token;
  }
  session(token: string): ShopUser | null {
    return this.db
      .prepare('SELECT token FROM sessions WHERE token=? AND expires>?')
      .get(hash(token), Date.now())
      ? this.owner()
      : null;
  }
  logout(token: string) {
    this.db.prepare('DELETE FROM sessions WHERE token=?').run(hash(token));
  }
  backup(directory: string) {
    mkdirSync(directory, { recursive: true });
    const filename = join(
      directory,
      `shop-${new Date().toISOString().replace(/[:.]/g, '-')}-${randomBytes(3).toString('hex')}.sqlite`,
    );
    // VACUUM INTO creates a consistent standalone copy, including committed WAL records.
    this.db.prepare('VACUUM INTO ?').run(filename);
    return filename;
  }
  transport(): LocalTransport {
    return {
      get: async (kind, id) => this.get(kind, id),
      list: async (kind, constraints) => this.list(kind, constraints),
      transaction: async <T>(work: Parameters<LocalTransport['transaction']>[0]): Promise<T> => {
        for (let attempt = 0; attempt < 5; attempt++) {
          const generation = this.generation();
          try {
            return (await work({
              get: async (kind, id) => {
                if (generation !== this.generation()) throw new LocalConflict();
                return this.get(kind, id);
              },
              commit: async (writes) => {
                this.commit(generation, writes);
              },
            })) as T;
          } catch (error) {
            if (!(error instanceof LocalConflict)) throw error;
          }
        }
        throw new Error('Concurrent transactions could not be completed.');
      },
    };
  }
}
