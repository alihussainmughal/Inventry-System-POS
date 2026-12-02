import { join } from 'node:path';
import { LocalStore } from '@/lib/local/store';
import {
  decodeLocal,
  encodeLocal,
  LocalConflict,
  type Constraint,
  type Write,
} from '@/lib/local/protocol';
import type { CollectionName } from '@/lib/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
let store: LocalStore | undefined;
function getStore() {
  const directory = process.env.SHOP_DATA_DIR;
  if (!directory) throw new Error('Start the shop with the supplied launcher.');
  return (store ||= new LocalStore(join(directory, 'shop.sqlite')));
}
function json(value: unknown, status = 200, headers: Record<string, string> = {}) {
  return Response.json(encodeLocal(value), {
    status,
    headers: { 'Cache-Control': 'no-store', ...headers },
  });
}
const cookie = (token: string, age = 43200) =>
  `shop_local_session=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${age}`;
async function handle(request: Request, context: { params: Promise<{ path: string[] }> }) {
  if (process.env.SHOP_LOCAL_MODE !== 'true') return json({ error: 'Not found.' }, 404);
  try {
    const host = request.headers.get('host') || '';
    if (!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host))
      return json({ error: 'Local access only.' }, 403);
    const origin = request.headers.get('origin');
    if (
      (origin && origin !== `http://${host}`) ||
      request.headers.get('sec-fetch-site') === 'cross-site'
    )
      return json({ error: 'Request origin rejected.' }, 403);
    if (
      request.method === 'POST' &&
      (request.headers.get('x-shop-local') !== '1' ||
        !request.headers.get('content-type')?.startsWith('application/json'))
    )
      return json({ error: 'Invalid local request.' }, 403);
    const { path } = await context.params;
    if (path[0] === 'health' && request.method === 'GET')
      return json({ app: 'motorco-local-pos', version: '1.1.0' });
    const db = getStore();
    const token =
      request.headers
        .get('cookie')
        ?.split(';')
        .map((c) => c.trim())
        .find((c) => c.startsWith('shop_local_session='))
        ?.slice('shop_local_session='.length) || '';
    const user = db.session(token);
    if (path[0] === 'session' && request.method === 'GET')
      return json({ user, setupRequired: !db.owner() });
    const publicAuth = ['login', 'setup'].includes(path[0]);
    if (!publicAuth && !user) return json({ error: 'Sign in to continue.' }, 401);
    let body: Record<string, unknown> = {};
    if (request.method === 'POST') {
      // Bound streamed input before parsing, including requests without Content-Length.
      const reader = request.body?.getReader();
      const chunks: Uint8Array[] = [];
      let size = 0;
      if (reader)
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          size += value.byteLength;
          if (size > 8 * 1024 * 1024) {
            await reader.cancel();
            return json({ error: 'Request is too large.' }, 413);
          }
          chunks.push(value);
        }
      body = decodeLocal(JSON.parse(Buffer.concat(chunks).toString('utf8'))) as Record<
        string,
        unknown
      >;
      if (!body || typeof body !== 'object' || Array.isArray(body))
        throw new Error('Invalid request.');
      if (publicAuth) {
        const session =
          path[0] === 'setup'
            ? db.setup(body.email as string, body.password as string)
            : db.login(body.email as string, body.password as string);
        return json({ user: db.owner() }, 200, { 'Set-Cookie': cookie(session) });
      }
      if (path[0] === 'logout') {
        db.logout(token);
        return json({ ok: true }, 200, { 'Set-Cookie': cookie('', 0) });
      }
      if (path[0] === 'commit') {
        db.commit(body.generation as number, body.writes as Write[], user!);
        return json({ generation: db.generation() });
      }
      if (path[0] === 'list' && path.length === 2)
        return json({
          records: db.list(path[1] as CollectionName, body.constraints as Constraint[]),
        });
      if (path[0] === 'backup')
        return json({ filename: db.backup(join(process.env.SHOP_DATA_DIR!, '..', 'backups')) });
    } else if (request.method === 'GET') {
      if (path[0] === 'revision') return json({ generation: db.generation() });
      if (path[0] === 'record' && path.length === 3)
        return json({
          generation: db.generation(),
          record: db.get(path[1] as CollectionName, path[2]),
        });
    }
    return json({ error: 'Not found.' }, 404);
  } catch (error) {
    if (error instanceof LocalConflict) return json({ error: error.message }, 409);
    console.error('[local shop]', error instanceof Error ? error.message : 'Request failed');
    return json({ error: error instanceof Error ? error.message : 'Local request failed.' }, 400);
  }
}
export const GET = handle;
export const POST = handle;
