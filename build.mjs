import { cp, readFile } from 'node:fs/promises';

const source = new URL('./dist/', import.meta.url);
const output = new URL('./build/', import.meta.url);
const index = await readFile(new URL('index.html', source), 'utf8');
if (!index.trim()) throw new Error('dist/index.html is empty');

for (const [, file] of index.matchAll(/\b(?:src|href)=["'](?:\.\/|\/)?([\w-]+\.(?:js|css|webp))["']/g)) {
  await readFile(new URL(file, source));
}

await cp(source, output, { recursive: true });
