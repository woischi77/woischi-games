// Statische PWA ohne Bundler. Nur öffentliche App-Dateien in einen neuen Ordner kopieren.
import { cpSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const root = fileURLToPath(new URL('../', import.meta.url));
const worker = readFileSync(join(root, 'sw.js'), 'utf8');
const files = ['index.html', 'manifest.webmanifest', 'sw.js'];
for (const dir of ['js', 'css', 'games', 'icons']) {
  for (const entry of readdirSync(join(root, dir), { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || entry.name.startsWith('.')) continue;
    const name = join(entry.parentPath, entry.name).slice(root.length);
    if (!/\.(css|js|svg|png|webp)$/.test(name)) throw Error('Dateityp prüfen: ' + name);
    files.push(name);
  }
}
for (const file of files) {
  if (file !== 'sw.js' && !worker.includes("'" + file + "'")) {
    throw Error('Fehlt im Offline-Speicher: ' + file);
  }
  if (file.endsWith('.js')) execFileSync(process.execPath, ['--check', join(root, file)]);
}
const target = mkdtempSync(join(tmpdir(), 'woischi-games-'));
for (const file of files) cpSync(join(root, file), join(target, file));
console.log(target);
