// Makes dist/, the page as it is published: no import map, nothing inline, all data in a handful of archives, pictures and sounds as files of their own.
// node tools/pack.js [dist]     Try it: ROOT=dist STRICT=1 PORT=5180 node tools/serve.js
// src/assets.js reads the archives. Files that the page never asks for stay out; the list is printed.
import { readFileSync, writeFileSync, mkdirSync, rmSync, readdirSync, statSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, relative, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { rolldown } from 'rolldown';

const root = fileURLToPath(new URL('..', import.meta.url)), out = join(root, process.argv[2] ?? 'dist'), MOST = 23.5e6, LIMIT = { files: 400, file: 24e6 }, MEDIA = /\.(jpg|png|webp|mp3)$/; // the host takes 256 files in one upload, so send dist in several
const list = (dir) => readdirSync(join(root, dir), { withFileTypes: true }).flatMap((e) => (e.name.startsWith('.') ? [] : e.isDirectory() ? list(`${dir}/${e.name}`) : [`${dir}/${e.name}`])).sort(), put = (name, data) => { mkdirSync(dirname(join(out, name)), { recursive: true }); writeFileSync(join(out, name), data); }, text = (f) => readFileSync(join(root, f), 'utf8'), fail = (m) => { console.error('pack:', m); process.exit(1); };
if (existsSync(out)) { if (!existsSync(join(out, 'assets/index.json')) && readdirSync(out).length) fail(`${out} is not a folder made by this tool`); rmSync(out, { recursive: true }); }

// ---- code
const html = text('index.html'), map = JSON.parse(html.match(/<script type="importmap">(.*?)<\/script>/s)[1]).imports, code = [...list('src'), ...list('vendor')].filter((f) => /\.(js|css)$/.test(f));
for (const f of code) {
  const s = text(f); if (f.startsWith('src/') && f !== 'src/assets.js') { const bad = s.replace(/^\s*\/\/.*$/gm, '').match(/(?<![\w.$])fetch\(|(?:THREE\.|new )(?:TextureLoader|FileLoader|ImageLoader|ImageBitmapLoader)|createObjectURL|new Worker\(|new Audio\(/); if (bad) fail(`${f} uses ${bad[0]} — read files through src/assets.js (getFile, loadPicture, PictureLoader)`); }
  if (f.endsWith('.css')) put(f, s);
}
// All modules go into a few files: `first` is what the loading screen needs and comes at once, `game` is everything else. A module still runs only when it is first asked for.
// main.js loads the parts of src/features.js by a name in a variable: here each name gets its own import, or they would be missing.
const at = (from, to) => (/^\./.test(to) ? join(dirname(from), to) : map[to] ? join(root, map[to]) : fail(`${relative(root, from)}: no path for ${to}`)), first = new Set(), START = join(root, 'src/ui/loading.js'), MAIN = join(root, 'src/main.js'), PATHS = [...text('src/features.js').matchAll(/, '(\.\/[^']+\.js)', '/g)].map((m) => m[1]); if (!PATHS.length) fail('no parts in src/features.js');
(function reach(f) { if (first.has(f)) return; first.add(f); for (const m of readFileSync(f, 'utf8').matchAll(/^\s*(?:import\s*|(?:import|export)\s[^'"\n;=(]*?\bfrom\s*)['"]([^'"\n]+)['"]/gm)) reach(at(f, m[1])); })(START);
const bundle = await rolldown({ input: { loading: START, main: MAIN }, logLevel: 'warn', onLog: (l, log) => { if (l === 'warn' && !/INEFFECTIVE_DYNAMIC|INVALID_OPTION/.test(log.code)) console.warn('pack:', log.message.split('\n')[0]); }, plugins: [{ name: 'colosseum',
  resolveId: (to, from) => (from ? at(from, to) : null),
  transform: (s, id) => { if (id !== MAIN) return null; const a = 'await import(path)'; if (s.split(a).length !== 2) fail('src/main.js: the line that loads the parts has changed'); return { code: `${s.replace(a, 'await PARTS_OF_PAGE[path]()')}\nconst PARTS_OF_PAGE = { ${PATHS.map((f) => `'${f}': () => import('${f}')`).join(', ')} };`, map: null }; } }] });
const { output } = await bundle.generate({ dir: join(out, 'src'), format: 'es', minify: { mangle: false, compress: false, codegen: { removeWhitespace: true } }, strictExecutionOrder: true, entryFileNames: '[name].js', chunkFileNames: '[name].js', codeSplitting: { includeDependenciesRecursively: false, groups: [{ name: 'first', test: (id) => first.has(id), priority: 2 }, { name: 'game', test: () => true, priority: 1 }] } });
for (const c of output) { if (c.type !== 'chunk') fail(`unexpected ${c.fileName}`); put(`src/${c.fileName}`, c.code); console.log(`src/${c.fileName}  ${c.moduleIds.length} modules  ${(c.code.length / 1e6).toFixed(2)} MB`); }
const page = html.replace('./src/ui/loading.js', './src/loading.js').replace('<link rel="icon" href="data:,">\n', '').replace(/<link rel="modulepreload"[^>]*>\n?/g, '').replace(/<script type="importmap">.*?<\/script>\n?/s, '').replace('<html lang="en">', '<html lang="en" data-packed>'); if (!page.includes('data-packed')) fail('index.html: the html tag has changed'); if (/<style|<script(?![^>]*src=)| style="/.test(page)) fail('index.html has code or style inside'); put('index.html', page);
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;'); put('credits.html', `<!DOCTYPE html><meta charset="utf-8"><title>Credits</title><pre>${[text('CREDITS.md'), ...list('vendor').filter((f) => /LICENSE/.test(f)).map(text)].map(esc).join('\n\n')}</pre>`);

// ---- files
const all = list('assets'), hero = (f) => f.match(/people\/(\w+?)_hero[_.]/)?.[1], src = code.filter((f) => f.startsWith('src/')).map(text).join('\n');
const unused = all.filter((f) => { const h = hero(f); if (h) return true; // the older close figures: only with ?oldpeople on a developer's machine
  if (/^assets\/hero\/gait\./.test(f)) return true; // the recorded walk: only with ?newwalk on a developer's machine
  const m = f.match(/^assets\/([\w]+?)(_n)?\.jpg$/); return m ? !new RegExp(`['"\`]${m[1]}(\\.jpg)?['"\`]|\\b${m[1]}\\b`).test(src) : false; });
const group = (f) => (/hero\/(kit_)?(hoplomachus|provocator)/.test(f) ? 'later' : /^assets\/people\//.test(f) ? 'people' : /^assets\/voice\//.test(f) ? 'sound' : f.match(/^assets\/(city|statues|sound|hero)\//)?.[1] ?? 'stone'), ORDER = ['stone', 'statues', 'city', 'people', 'hero', 'later', 'sound'], FIRST = 5; // the first five are fetched at once
const groups = Object.fromEntries(ORDER.map((g) => [g, []])); for (const f of all) if (!unused.includes(f)) groups[group(f)].push(f);
const index = { '': { total: 0, first: [] } }; let bytes = 0;
{ const files = ['CREDITS.md', ...list('vendor').filter((f) => /LICENSE/.test(f))], data = files.map((f) => readFileSync(join(root, f))); let at = 0; files.forEach((f, i) => { index[f] = ['credits.txt', at, data[i].length]; at += data[i].length; }); put('credits.txt', Buffer.concat(data)); } // the texts that src/ui/title.js shows under Credits, in one file
ORDER.forEach((g, k) => {
  // Pictures and sounds stay files of their own under their own names: the host wants to see them as what they are.
  for (const f of groups[g].filter((f) => MEDIA.test(f))) { const b = readFileSync(join(root, f)); index[f] = [f, 0, b.length]; put(f, b); bytes += b.length; if (k < FIRST) { index[''].first.push(f); index[''].total += b.length; } }
  groups[g] = groups[g].filter((f) => !MEDIA.test(f)); if (!groups[g].length) return;
  const parts = [[]]; let n = 0; for (const f of groups[g]) { const s = statSync(join(root, f)).size; if (s > MOST) fail(`${f} is too large`); if (n + s > MOST) { parts.push([]); n = 0; } parts.at(-1).push(f); n += s; }
  parts.forEach((files, i) => { const data = files.map((f) => readFileSync(join(root, f))), b = Buffer.concat(data), name = `assets/${g}${i || ''}-${createHash('sha256').update(b).digest('hex').slice(0, 8)}.bin`; let at = 0; files.forEach((f, j) => { index[f] = [name, at, data[j].length]; at += data[j].length; }); put(name, b); bytes += b.length; if (k < FIRST) { index[''].first.push(name); index[''].total += b.length; } console.log(`${name}  ${files.length} files  ${(b.length / 1e6).toFixed(1)} MB`); });
});
put('assets/index.json', JSON.stringify(index));

// ---- check
const made = (function walk(d) { return readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)])); })(out), sum = made.reduce((n, f) => n + statSync(f).size, 0), big = made.filter((f) => statSync(f).size > LIMIT.file);
console.log(`left out: ${unused.length} files, ${(unused.reduce((n, f) => n + statSync(join(root, f)).size, 0) / 1e6).toFixed(1)} MB: ${[...new Set(unused.map((f) => f.replace(/_hero.*/, '_hero*').replace('assets/', '')))].join(' ')}`);
console.log(`${relative(root, out)}: ${made.length} files, ${(sum / 1e6).toFixed(1)} MB, of which ${(index[''].total / 1e6).toFixed(1)} MB before the visitor can start`); if (made.length > LIMIT.files) fail('too many files'); if (big.length) fail(`too large: ${big}`);
