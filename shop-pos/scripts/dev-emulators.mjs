import { spawn } from 'node:child_process';
import { existsSync, copyFileSync } from 'node:fs';
if (!existsSync('.env.local')) copyFileSync('.env.example', '.env.local');
const children = [];
const env = {
  ...process.env,
  NEXT_PUBLIC_USE_EMULATORS: 'true',
  NEXT_PUBLIC_FIREBASE_API_KEY: 'demo-key',
  NEXT_PUBLIC_FIREBASE_PROJECT_ID: 'demo-shop-pos',
  FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:9099',
  FIRESTORE_EMULATOR_HOST: '127.0.0.1:8080',
  GCLOUD_PROJECT: 'demo-shop-pos',
};
function run(command, args) {
  const p = spawn(command, args, {
    stdio: 'inherit',
    env,
    shell: process.platform === 'win32',
    detached: process.platform !== 'win32',
  });
  children.push(p);
  return p;
}
function stop() {
  children.forEach((p) => {
    try {
      if (process.platform === 'win32') p.kill('SIGTERM');
      else process.kill(-p.pid, 'SIGTERM');
    } catch {}
  });
}
process.on('SIGINT', () => {
  stop();
  process.exit(0);
});
process.on('SIGTERM', () => {
  stop();
  process.exit(0);
});
process.on('exit', stop);
const emulator = run(process.execPath, [
  'node_modules/firebase-tools/lib/bin/firebase.js',
  'emulators:start',
  '--project',
  'demo-shop-pos',
  '--only',
  'auth,firestore',
]);
emulator.on('exit', (code) => {
  stop();
  process.exit(code || 0);
});
let ready = false;
for (let i = 0; i < 120; i++) {
  try {
    const response = await fetch('http://127.0.0.1:4400/emulators');
    const status = await response.json();
    if (status.firestore && status.auth) {
      ready = true;
      break;
    }
  } catch {}
  await new Promise((resolve) => setTimeout(resolve, 1000));
}
if (!ready) {
  stop();
  throw new Error('Emulators did not start. Check Java 21+ and free ports.');
}
const seed = run(process.execPath, ['node_modules/tsx/dist/cli.mjs', 'scripts/seed.ts']);
await new Promise((resolve, reject) =>
  seed.on('exit', (code) => (code === 0 ? resolve() : reject(new Error('Seed failed')))),
);
const app = run(process.execPath, [
  'node_modules/next/dist/bin/next',
  'dev',
  '--hostname',
  '0.0.0.0',
]);
app.on('exit', stop);
