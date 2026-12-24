// Publish a snapshot for manual play. Each tab keeps its own URL base.
import {readFileSync as read, writeFileSync, mkdirSync, readdirSync, linkSync, renameSync, rmSync, mkdtempSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';


process.chdir(fileURLToPath(new URL('..', import.meta.url)));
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
  const id = digest(JSON.stringify(hashes)).slice(0,20);
  if (previous?.id !== id) {
    const temp = dir+'.json';
    writeFileSync(temp, JSON.stringify({id,hashes}));
    try { renameSync(dir,join(home,id)); }
    catch (e) { if (!['EEXIST','ENOTEMPTY'].includes(e.code)) throw e; }
    renameSync(temp,join(home,'current.json'));
  }
  console.log('Ready to refresh', id);
} finally { rmSync(dir,{recursive:true,force:true}); }
