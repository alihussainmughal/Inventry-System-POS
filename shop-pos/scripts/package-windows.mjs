// Run on the Linux build machine with Node 24+, npm dependencies, Python 3 and tar.
// The resulting Windows package needs none of those tools installed.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  cpSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  rmSync,
  readdirSync,
  existsSync,
  statSync,
} from 'node:fs';
import { join, dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const release = join(root, 'release');
const name = 'AutoZone-POS-Windows-x64';
const target = join(release, name),
  cache = join(root, '.windows-cache');
const runtimeVersion = '24.22.1';
const runtimeSha256 = 'd2046d28c2c3dcd211ac5145c0bf30e2047ef9dfb306693c8c6e2eccd8b95fa5';
function run(command, args, env = {}) {
  const result = spawnSync(command, args, {
    cwd: root,
    stdio: 'inherit',
    env: { ...process.env, ...env },
  });
  if (result.error || result.status !== 0)
    throw result.error || new Error(`${command} failed (${result.status}).`);
}
async function download(url, filename) {
  if (existsSync(filename)) return;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Download failed: ${url} (${response.status})`);
  writeFileSync(filename, Buffer.from(await response.arrayBuffer()));
}
function walk(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? walk(join(directory, entry.name)) : [join(directory, entry.name)],
  );
}
mkdirSync(cache, { recursive: true });
mkdirSync(release, { recursive: true });
if (process.env.SHOP_SKIP_BUILD !== 'true')
  run(process.execPath, ['node_modules/next/dist/bin/next', 'build'], {
    SHOP_LOCAL_BUILD: 'true',
    NEXT_PUBLIC_LOCAL_MODE: 'true',
    NEXT_TELEMETRY_DISABLED: '1',
  });
const config = JSON.parse(readFileSync(join(root, '.next', 'required-server-files.json'), 'utf8'));
if (config.config.output !== 'standalone') throw new Error('Build the local standalone app first.');
rmSync(target, { recursive: true, force: true });
mkdirSync(target, { recursive: true });
cpSync(join(root, '.next', 'standalone'), join(target, 'app'), {
  recursive: true,
  dereference: true,
});
cpSync(join(root, '.next', 'static'), join(target, 'app', '.next', 'static'), { recursive: true });
if (existsSync(join(root, 'public')))
  cpSync(join(root, 'public'), join(target, 'app', 'public'), { recursive: true });
// Never distribute builder environment files, cached data or Linux native modules.
for (const file of walk(join(target, 'app'))) {
  const base = file.split('/').at(-1);
  if (base.startsWith('.env') || file.endsWith('.tsbuildinfo')) rmSync(file);
}
for (const scope of ['@img', '@next']) {
  const folder = join(target, 'app', 'node_modules', scope);
  if (existsSync(folder))
    for (const entry of readdirSync(folder)) {
      if (/linux|darwin|freebsd|swc-/.test(entry))
        rmSync(join(folder, entry), { recursive: true, force: true });
    }
}
// Next uses sharp for image handling. Include the actual Windows addon and its DLLs.
const sharpVersion = JSON.parse(readFileSync(join(root, 'node_modules', 'sharp', 'package.json')))
  .optionalDependencies['@img/sharp-win32-x64'];
const metadataResponse = await fetch(
  `https://registry.npmjs.org/@img%2fsharp-win32-x64/${sharpVersion}`,
);
if (!metadataResponse.ok) throw new Error('Could not resolve the Windows image runtime.');
const metadata = await metadataResponse.json();
const sharpArchive = join(cache, `sharp-win32-x64-${sharpVersion}.tgz`);
await download(metadata.dist.tarball, sharpArchive);
const [algorithm, expected] = metadata.dist.integrity.split('-');
if (createHash(algorithm).update(readFileSync(sharpArchive)).digest('base64') !== expected)
  throw new Error('Windows sharp checksum mismatch.');
const sharpTarget = join(target, 'app', 'node_modules', '@img', 'sharp-win32-x64');
mkdirSync(sharpTarget, { recursive: true });
run('tar', ['-xzf', sharpArchive, '--strip-components=1', '-C', sharpTarget]);
const archive = join(cache, `node-v${runtimeVersion}-win-x64.zip`);
await download(
  `https://nodejs.org/dist/v${runtimeVersion}/node-v${runtimeVersion}-win-x64.zip`,
  archive,
);
if (createHash('sha256').update(readFileSync(archive)).digest('hex') !== runtimeSha256)
  throw new Error('Node runtime checksum mismatch.');
mkdirSync(join(target, 'runtime'), { recursive: true });
run('python3', [
  '-c',
  'import zipfile,sys,pathlib; z=zipfile.ZipFile(sys.argv[1]); dest=pathlib.Path(sys.argv[2]); prefix=sys.argv[3]; [(dest/name).write_bytes(z.read(prefix+name)) for name in ["node.exe","LICENSE"]]',
  archive,
  join(target, 'runtime'),
  `node-v${runtimeVersion}-win-x64/`,
]);
cpSync(join(root, 'scripts', 'windows', 'launcher.mjs'), join(target, 'launcher.mjs'));
cpSync(join(root, 'scripts', 'windows', 'README.txt'), join(target, 'READ ME FIRST.txt'));
for (const [filename, action] of [
  ['Start Shop', 'start'],
  ['Stop Shop', 'stop'],
  ['Backup Shop', 'backup'],
  ['Restore Backup', 'restore'],
]) {
  const lines = [
    '@echo off',
    'setlocal',
    'cd /d "%~dp0"',
    `"%~dp0runtime\\node.exe" "%~dp0launcher.mjs" ${action} %*`,
  ];
  if (action === 'start') lines.push('if errorlevel 1 pause');
  else lines.push('pause');
  writeFileSync(join(target, `${filename}.cmd`), `${lines.join('\r\n')}\r\n`);
}
writeFileSync(
  join(target, 'Open Data Folder.cmd'),
  '@echo off\r\nif not exist "%LOCALAPPDATA%\\MotorCoShopPOS" mkdir "%LOCALAPPDATA%\\MotorCoShopPOS"\r\nstart "" "%LOCALAPPDATA%\\MotorCoShopPOS"\r\n',
);
const licenses = join(target, 'licenses');
mkdirSync(licenses);
const packages = [];
for (const file of walk(join(target, 'app', 'node_modules'))) {
  if (!file.endsWith('/package.json')) continue;
  const pkg = JSON.parse(readFileSync(file, 'utf8'));
  if (!pkg.name || !pkg.version) continue;
  packages.push(
    `${pkg.name}@${pkg.version} — ${typeof pkg.license === 'string' ? pkg.license : 'see package notices'}`,
  );
  const source = join(root, 'node_modules', pkg.name),
    packageDir = dirname(file);
  for (const dir of [source, packageDir]) {
    if (!existsSync(dir)) continue;
    for (const notice of readdirSync(dir).filter((n) =>
      /^(licen[cs]e|copying|notice|third.?party)/i.test(n),
    )) {
      if (statSync(join(dir, notice)).isFile())
        cpSync(join(dir, notice), join(licenses, `${pkg.name.replaceAll('/', '__')}--${notice}`));
    }
  }
}
writeFileSync(
  join(licenses, 'THIRD-PARTY-PACKAGES.txt'),
  [...new Set(packages)].sort().join('\n') + '\n',
);
writeFileSync(
  join(target, 'BUILD-INFO.json'),
  JSON.stringify(
    {
      app: 'Auto Zone POS',
      version: '1.1.0',
      platform: 'Windows x64',
      builtAt: new Date().toISOString(),
      node: runtimeVersion,
      nodeSha256: runtimeSha256,
      sharp: sharpVersion,
      storage: 'SQLite (node:sqlite)',
      dataLocation: '%LOCALAPPDATA%\\MotorCoShopPOS\\data',
      internetRequired: false,
    },
    null,
    2,
  ),
);
const entries = walk(target)
  .sort()
  .map(
    (file) =>
      `${createHash('sha256').update(readFileSync(file)).digest('hex')}  ${relative(target, file).replaceAll('\\', '/')}`,
  );
writeFileSync(join(target, 'SHA256SUMS.txt'), entries.join('\n') + '\n');
const zipFile = join(release, `${name}.zip`);
run('python3', [
  '-c',
  'import zipfile,pathlib,sys; root=pathlib.Path(sys.argv[1]); z=zipfile.ZipFile(sys.argv[2],"w",zipfile.ZIP_DEFLATED,compresslevel=6); [z.write(p,p.relative_to(root.parent)) for p in sorted(root.rglob("*")) if p.is_file()]; z.close()',
  target,
  zipFile,
]);
const checksum = createHash('sha256').update(readFileSync(zipFile)).digest('hex');
writeFileSync(`${zipFile}.sha256`, `${checksum}  ${name}.zip\n`);
console.log(
  `\nWindows package: ${zipFile}\nSize: ${(statSync(zipFile).size / 1024 / 1024).toFixed(1)} MiB\nSHA256: ${checksum}`,
);
