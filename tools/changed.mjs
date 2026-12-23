// What must be sent to the host for an update: compares dist/ with a list of the files that are live.
//   node tools/changed.mjs live.json        live.json: [{ "path": "...", "sha256": "..." }, ...]
// Prints the files to send, large ones first and the code last, and those to take away.
import { createHash } from 'node:crypto'; import { readFileSync, readdirSync, statSync } from 'node:fs'; import { join, relative } from 'node:path';
const live = new Map(JSON.parse(readFileSync(process.argv[2])).map((f) => [f.path, f.sha256]));
const files = readdirSync('dist', { recursive: true }).map((f) => join('dist', f)).filter((f) => statSync(f).isFile()).map((f) => ({ path: relative('dist', f), size: statSync(f).size, sha256: createHash('sha256').update(readFileSync(f)).digest('hex') }));
const last = (f) => (/^(src|vendor)|^index\.html$|^credits\.html$|^assets\/index\.json$/.test(f.path) ? 1 : 0), send = files.filter((f) => live.get(f.path) !== f.sha256).sort((a, b) => last(a) - last(b) || b.size - a.size), here = new Set(files.map((f) => f.path));
console.log(`send ${send.length} files, ${(send.reduce((n, f) => n + f.size, 0) / 1e6).toFixed(1)} MB`); for (const f of send) console.log('  ', f.path); console.log('take away', [...live.keys()].filter((p) => !here.has(p)).join(' ') || 'nothing');
