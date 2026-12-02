import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';

const args = process.argv.slice(2);
const option = (name, fallback = '') => args.includes(name) ? args[args.indexOf(name) + 1] : fallback;
const root = resolve(option('--root', process.cwd()));
const mode = option('--mode', process.env.HME_FINGERPRINT_MODE || 'frontend');
const config = option('--config', existsSync(join(root, 'vite.config.ts')) ? 'vite.config.ts' : 'vite.config.js');
const entries = mode === 'backend-node'
  ? ['package.json', 'package-lock.json', ...readdirSync(root).filter(name => name.endsWith('.mjs'))]
  : ['src', 'public', 'index.html', 'package.json', 'package-lock.json', config, ...(config.endsWith('.ts') ? ['tsconfig.json'] : [])];
const files = [];
function collect(entry) {
  const file = join(root, entry);
  if (!existsSync(file) || entry === 'public/estudios-demo' || entry.startsWith('public/estudios-demo/')) return;
  if (statSync(file).isDirectory()) {
    for (const child of readdirSync(file)) collect(`${entry}/${child}`);
  } else files.push(relative(root, file).split(sep).join('/'));
}
for (const entry of entries) collect(entry);
const hash = createHash('sha256');
for (const file of [...new Set(files)].sort()) {
  hash.update(file + '\0');
  hash.update(readFileSync(join(root, file)));
  hash.update('\0');
}
const result = { schema: 1, sourceSha256: hash.digest('hex'), files: new Set(files).size };
const manifest = option('--manifest');
if (manifest) {
  mkdirSync(dirname(manifest), { recursive: true });
  writeFileSync(manifest, JSON.stringify(result) + '\n');
}
console.log(JSON.stringify(result));
