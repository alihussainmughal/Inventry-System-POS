import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  openSync,
  closeSync,
  renameSync,
  readdirSync,
  rmSync,
  copyFileSync,
  statSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { homedir } from 'node:os';
import { createInterface } from 'node:readline/promises';

const bundle = dirname(fileURLToPath(import.meta.url));
const home =
  process.env.SHOP_HOME ||
  join(process.env.LOCALAPPDATA || join(homedir(), '.local', 'share'), 'MotorCoShopPOS');
const data = join(home, 'data'),
  backups = join(home, 'backups'),
  logs = join(home, 'logs');
const stateFile = join(home, 'running.json'),
  database = join(data, 'shop.sqlite');
const port = Number(process.env.SHOP_PORT || 3178),
  controlPort = port + 1;
if (!Number.isInteger(port) || port < 1024 || port > 65534)
  throw new Error('SHOP_PORT must be between 1024 and 65534.');
const url = `http://127.0.0.1:${port}`;
for (const directory of [home, data, backups, logs]) mkdirSync(directory, { recursive: true });
const pause = (ms) => new Promise((done) => setTimeout(done, ms));
function state() {
  try {
    return JSON.parse(readFileSync(stateFile, 'utf8'));
  } catch {
    return null;
  }
}
async function control(action) {
  const current = state();
  if (!current) return null;
  try {
    const result = await fetch(`http://127.0.0.1:${current.controlPort}/${action}`, {
      method: 'POST',
      headers: { 'x-shop-control': current.token },
      signal: AbortSignal.timeout(3000),
    });
    if (!result.ok) return null;
    return await result.json();
  } catch {
    return null;
  }
}
function openBrowser(address) {
  if (process.env.SHOP_NO_BROWSER === 'true') return;
  const child =
    process.platform === 'win32'
      ? spawn('rundll32.exe', ['url.dll,FileProtocolHandler', address], {
          detached: true,
          stdio: 'ignore',
          windowsHide: true,
        })
      : spawn('xdg-open', [address], { detached: true, stdio: 'ignore' });
  child.on('error', () => console.log(`Open ${address} in your browser.`));
  child.unref();
}
function backup(automatic = false) {
  if (!existsSync(database)) return null;
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const target = join(
    backups,
    `${automatic ? 'auto' : 'shop'}-${stamp}-${randomBytes(3).toString('hex')}.sqlite`,
  );
  const db = new DatabaseSync(database, { timeout: 10000 });
  try {
    db.prepare('VACUUM INTO ?').run(target);
  } finally {
    db.close();
  }
  if (automatic) {
    const old = readdirSync(backups)
      .filter((name) => /^auto-.*\.sqlite$/.test(name))
      .sort()
      .reverse()
      .slice(31);
    for (const name of old) rmSync(join(backups, name));
  }
  return target;
}
async function serve() {
  const token = randomBytes(32).toString('hex');
  let child,
    closing = false,
    ready = false,
    dailyTimer;
  async function shutdown() {
    if (closing) return;
    closing = true;
    clearInterval(dailyTimer);
    try {
      backup(true);
    } catch (error) {
      console.error('Backup error:', error.message);
    }
    if (child && child.exitCode === null) {
      child.kill('SIGTERM');
      for (let i = 0; i < 50 && child.exitCode === null; i++) await pause(100);
      if (child.exitCode === null) child.kill('SIGKILL');
    }
    if (state()?.token === token) rmSync(stateFile, { force: true });
    server.close();
    process.exit(0);
  }
  const server = createServer((request, response) => {
    const supplied = request.headers['x-shop-control'];
    if (
      request.method !== 'POST' ||
      typeof supplied !== 'string' ||
      supplied.length !== token.length ||
      !timingSafeEqual(Buffer.from(supplied), Buffer.from(token))
    ) {
      response.writeHead(403);
      response.end();
      return;
    }
    response.setHeader('Content-Type', 'application/json');
    if (request.url === '/status')
      response.end(JSON.stringify({ app: 'motorco-local-pos', ready, url }));
    else if (request.url === '/stop') {
      response.end(JSON.stringify({ stopping: true }));
      void shutdown();
    } else {
      response.writeHead(404);
      response.end('{}');
    }
  });
  await new Promise((done, reject) => {
    server.once('error', reject);
    server.listen(controlPort, '127.0.0.1', done);
  });
  writeFileSync(stateFile, JSON.stringify({ token, controlPort, pid: process.pid, url }), {
    mode: 0o600,
  });
  // Refuse to attach to an unrelated application occupying the shop port.
  const probe = createServer();
  await new Promise((done, reject) => {
    probe.once('error', reject);
    probe.listen(port, '127.0.0.1', () => probe.close(done));
  });
  child = spawn(process.execPath, [join(bundle, 'app', 'server.js')], {
    cwd: join(bundle, 'app'),
    stdio: ['ignore', 'inherit', 'inherit'],
    windowsHide: true,
    env: {
      ...process.env,
      NODE_ENV: 'production',
      HOSTNAME: '127.0.0.1',
      PORT: String(port),
      SHOP_LOCAL_MODE: 'true',
      SHOP_DATA_DIR: data,
      NEXT_TELEMETRY_DISABLED: '1',
    },
  });
  child.once('error', (error) => {
    console.error(error);
    void shutdown();
  });
  child.once('exit', (code) => {
    if (!closing) {
      console.error(`Shop server exited (${code}).`);
      void shutdown();
    }
  });
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
  for (let i = 0; i < 90 && !closing; i++) {
    try {
      const result = await fetch(`${url}/api/local/health`, { signal: AbortSignal.timeout(1500) });
      if (result.ok && (await result.json()).app === 'motorco-local-pos') {
        ready = true;
        break;
      }
    } catch {}
    await pause(500);
  }
  if (!ready) {
    console.error('Shop did not start within 45 seconds.');
    await shutdown();
    return;
  }
  console.log(`Shop ready at ${url}. Data: ${data}`);
  let backupDay = '';
  function dailyBackup() {
    const day = new Date().toISOString().slice(0, 10);
    if (backupDay === day || !existsSync(database)) return;
    try {
      backup(true);
      backupDay = day;
    } catch (error) {
      console.error('Automatic backup failed:', error.message);
    }
  }
  dailyBackup();
  dailyTimer = setInterval(dailyBackup, 60 * 60 * 1000);
}
async function stop() {
  if (!(await control('stop'))) {
    console.log('Shop is already stopped.');
    return;
  }
  for (let i = 0; i < 100; i++) {
    await pause(100);
    if (!(await control('status'))) {
      console.log('Shop stopped. Saved records are kept.');
      return;
    }
  }
  throw new Error('Shop is still stopping. Check logs before restoring data.');
}
async function start() {
  const running = await control('status');
  if (running?.ready) {
    console.log(`Shop is running: ${running.url}`);
    openBrowser(running.url);
    return;
  }
  if (!running) {
    const logFile = join(logs, 'shop.log');
    if (existsSync(logFile) && statSync(logFile).size > 5 * 1024 * 1024) {
      rmSync(`${logFile}.previous`, { force: true });
      renameSync(logFile, `${logFile}.previous`);
    }
    const output = openSync(logFile, 'a');
    const manager = spawn(process.execPath, [fileURLToPath(import.meta.url), 'serve'], {
      detached: true,
      stdio: ['ignore', output, output],
      windowsHide: true,
      env: process.env,
    });
    manager.on('error', (error) => console.error(error.message));
    manager.unref();
    closeSync(output);
  }
  console.log('Starting your local shop...');
  for (let i = 0; i < 100; i++) {
    const current = await control('status');
    if (current?.ready) {
      console.log(`Ready: ${current.url}\nData: ${data}`);
      openBrowser(current.url);
      return;
    }
    await pause(500);
  }
  throw new Error(
    `Could not start. Check ${join(logs, 'shop.log')}. Another application may be using port ${port} or ${controlPort}.`,
  );
}
async function restore() {
  let source = process.argv[3];
  if (!source) {
    const prompt = createInterface({ input: process.stdin, output: process.stdout });
    source = await prompt.question(
      'Paste the full path to a shop .sqlite backup, then press Enter: ',
    );
    prompt.close();
  }
  source = resolve(source.trim().replace(/^"|"$/g, ''));
  if (!existsSync(source) || source === resolve(database))
    throw new Error('Choose an existing backup file, not the active database.');
  const check = new DatabaseSync(source, { readOnly: true });
  try {
    if (
      check.prepare('PRAGMA integrity_check').get().integrity_check !== 'ok' ||
      !check
        .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='documents'")
        .get() ||
      !check.prepare('SELECT id FROM owner').get()
    )
      throw new Error('This is not a complete Shop POS backup.');
  } finally {
    check.close();
  }
  const prompt = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await prompt.question(
    'Restore this backup and replace the current shop? Type RESTORE to continue: ',
  );
  prompt.close();
  if (answer !== 'RESTORE') {
    console.log('Restore cancelled.');
    return;
  }
  await stop();
  const previous = backup();
  if (previous) console.log(`Current shop backed up to ${previous}`);
  const temporary = `${database}.restore`;
  copyFileSync(source, temporary);
  rmSync(`${database}-wal`, { force: true });
  rmSync(`${database}-shm`, { force: true });
  // Windows rename cannot replace an existing destination; preserve it until the new file is in place.
  const old = `${database}.previous`;
  rmSync(old, { force: true });
  if (existsSync(database)) renameSync(database, old);
  try {
    renameSync(temporary, database);
  } catch (error) {
    if (existsSync(old)) renameSync(old, database);
    throw error;
  }
  const db = new DatabaseSync(database);
  try {
    db.exec('DELETE FROM sessions');
  } finally {
    db.close();
  }
  console.log(
    'Backup restored. Run Start Shop and sign in with the owner account from that backup.',
  );
}
try {
  const action = process.argv[2] || 'start';
  if (action === 'start') await start();
  else if (action === 'serve') await serve();
  else if (action === 'stop') await stop();
  else if (action === 'backup') {
    const saved = backup();
    console.log(
      saved
        ? `Backup saved: ${saved}\nCopy it to a USB drive or another disk.`
        : 'No shop database yet. Start Shop and create your owner account first.',
    );
  } else if (action === 'restore') await restore();
  else throw new Error('Unknown launcher command.');
} catch (error) {
  console.error(`Shop POS: ${error.message}`);
  process.exitCode = 1;
  if (process.argv[2] === 'serve') process.exit(1);
}
