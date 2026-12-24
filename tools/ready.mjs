// Validate the exact files that will be served. Each tab keeps its own URL base.
import {readFileSync as read, writeFileSync, mkdirSync, readdirSync, linkSync, renameSync, rmSync, mkdtempSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {rolldown} from 'rolldown';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));
const args = process.argv.slice(2);
if (args.length && (args.length !== 1 || args[0] !== '--publish')) {
  throw Error('Run named checks with npm run test:focus -- <name>');
}
const publish = args.length === 1;
const home = resolve('.playtest');
mkdirSync(home, {recursive:true});
const dir = mkdtempSync(join(home,'.stage-'));
const digest = data => createHash('sha256').update(data).digest('hex');
const hashes = {};
let previous;
try { previous = JSON.parse(read(join(home,'current.json'))); }
catch (e) { if (e.code !== 'ENOENT') throw e; }

function snapshot(folder) {
  mkdirSync(join(dir,folder), {recursive:true});
  for (const entry of readdirSync(folder || '.', {withFileTypes:true})) {
    if (entry.name.startsWith('.')) continue;
    const path = join(folder,entry.name);
    if (!folder && !['assets','src','vendor','index.html','CREDITS.md','linen.png'].includes(path)) continue;
    if (entry.isDirectory()) { snapshot(path); continue; }
    if (!entry.isFile()) throw Error('Unsupported file ' + path);
    const data = read(path);
    hashes[path] = digest(data);
    if (previous?.hashes[path] === hashes[path]) linkSync(join(home,previous.id,path),join(dir,path));
    else writeFileSync(join(dir,path),data);
  }
}

try {
  snapshot('');
  const html = read(join(dir,'index.html'),'utf8');
  const imports = JSON.parse(html.match(/<script type="importmap">(.*?)<\/script>/s)[1]).imports;
  for (const [,file] of html.matchAll(/(?:src|href)="(?:\.\/)?((?:assets|src|vendor)\/[^"]+)"/g)) {
    if (!hashes[file]) throw Error('Missing ' + file);
  }
  // main.js imports these modules by variable, outside static import analysis.
  const features = read(join(dir,'src/features.js'),'utf8');
  const paths = [...features.matchAll(/,\s*['"](\.\/[^'"]+\.js)['"]/g)];
  if (!paths.length) throw Error('Missing game features');
  for (const [,file] of paths) {
    if (!hashes[join('src',file)]) throw Error('Missing game feature ' + file);
  }
  const voices = JSON.parse(read(join(dir,'assets/voice/voice.json'),'utf8'));
  for (const file of voices.files) {
    if (!hashes['assets/voice/'+file]) throw Error('Missing voice bank ' + file);
  }
  const input = Object.keys(hashes).filter(f => f.startsWith('src/') && f.endsWith('.js')).map(f => join(dir,f));
  if (!input.length) throw Error('Missing game modules');
  const bundle = await rolldown({input, plugins:[{name:'game-imports',
    resolveId(id) { if (Object.hasOwn(imports,id)) return join(dir,imports[id]); }
  }], onLog(level, log, next) {
    if (log.code === 'UNRESOLVED_IMPORT') throw Error(log.message);
    if (level === 'error') next(level,log);
  }});
  try { await bundle.generate({format:'es'}); } finally { await bundle.close(); }
  const id = digest(JSON.stringify(hashes)).slice(0,20);
  if (publish && previous?.id !== id) {
    const temp = dir+'.json';
    writeFileSync(temp, JSON.stringify({id,hashes}));
    try { renameSync(dir,join(home,id)); }
    catch (e) { if (!['EEXIST','ENOTEMPTY'].includes(e.code)) throw e; }
    renameSync(temp,join(home,'current.json'));
  }
  console.log(publish ? 'Ready to refresh' : 'Checked',id, input.length,'modules');
} finally { rmSync(dir,{recursive:true,force:true}); }
