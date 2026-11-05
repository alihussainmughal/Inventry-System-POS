import {
  decodeLocal,
  encodeLocal,
  LocalConflict,
  type Constraint,
  type LocalTransport,
  type ShopUser,
  type Write,
} from './protocol';
import type { CollectionName, EntityMap } from '@/lib/types';

let identity: ShopUser | null = null;
export function localIdentity() {
  if (!identity) throw new Error('Sign in to save changes.');
  return identity;
}
export async function localRequest<T>(path: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api/local/${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      cache: 'no-store',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-Shop-Local': '1' },
      ...(body === undefined ? {} : { body: JSON.stringify(encodeLocal(body)) }),
    });
  } catch {
    throw new Error('The local shop is stopped. Open Start Shop and try again.');
  }
  const result = decodeLocal(await response.json()) as T & { error?: string };
  if (response.status === 409) throw new LocalConflict(result.error);
  if (!response.ok) throw new Error(result.error || 'Local request failed.');
  return result;
}
export async function refreshLocalSession() {
  const result = await localRequest<{ user: ShopUser | null; setupRequired: boolean }>('session');
  identity = result.user;
  return result;
}
export function authChanged() {
  window.dispatchEvent(new Event('shop-local-auth'));
}
export async function localLogout() {
  await localRequest('logout', {});
  identity = null;
  authChanged();
}
type Snapshot<K extends CollectionName> = { generation: number; record: EntityMap[K] | null };
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | undefined;
let lastGeneration = -1,
  polling = false;
export function invalidateLocal() {
  listeners.forEach((fn) => fn());
}
export function subscribeLocal(listener: () => void) {
  listeners.add(listener);
  if (!timer)
    timer = setInterval(async () => {
      if (polling) return;
      polling = true;
      try {
        const { generation } = await localRequest<{ generation: number }>('revision');
        if (generation !== lastGeneration) {
          lastGeneration = generation;
          invalidateLocal();
        }
      } catch {
        invalidateLocal();
      } finally {
        polling = false;
      }
    }, 2000);
  listener();
  return () => {
    listeners.delete(listener);
    if (!listeners.size) {
      clearInterval(timer);
      timer = undefined;
    }
  };
}
export function createLocalTransport(request: typeof localRequest = localRequest): LocalTransport {
  async function snapshot<K extends CollectionName>(kind: K, id: string) {
    return request<Snapshot<K>>(`record/${kind}/${encodeURIComponent(id)}`);
  }
  return {
    async get<K extends CollectionName>(kind: K, id: string) {
      return (await snapshot(kind, id)).record;
    },
    async list<K extends CollectionName>(kind: K, constraints: Constraint[] = []) {
      return (await request<{ records: EntityMap[K][] }>(`list/${kind}`, { constraints })).records;
    },
    async transaction<T>(work: Parameters<LocalTransport['transaction']>[0]): Promise<T> {
      for (let attempt = 0; attempt < 5; attempt++) {
        const { generation } = await request<{ generation: number }>('revision');
        try {
          return (await work({
            async get(kind, id) {
              const result = await snapshot(kind, id);
              if (result.generation !== generation) throw new LocalConflict();
              return result.record;
            },
            async commit(writes: Write[]) {
              await request('commit', { generation, writes });
              invalidateLocal();
            },
          })) as T;
        } catch (error) {
          if (!(error instanceof LocalConflict)) throw error;
        }
      }
      throw new Error('The shop changed repeatedly. Please try again.');
    },
  };
}
export const localTransport = createLocalTransport();
