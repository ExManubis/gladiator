// Confirm a packed game matches its source data, and optionally the loopback preview.
// node tools/studio/verify.mjs dist [port]
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../..',import.meta.url));
const dir=resolve(root,process.argv[2]||'dist');
const port=process.argv[3];
const files=await readdir(dir,{recursive:true,withFileTypes:true});
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const index=JSON.parse(await readFile(join(dir,'assets/index.json'),'utf8'));
const records=Object.entries(index).filter(([name])=>name);
const chunks=new Map(),hashes=[];
for(const [name,[archive,offset,size]] of records){
  if(!chunks.has(archive))chunks.set(archive,[]);
  chunks.get(archive).push({name,offset,size});
}
const paths=new Set();
for(const f of files.filter(f=>f.isFile())){
  const path=join(f.parentPath,f.name);
  const local=path.slice(dir.length+1).replaceAll('\\','/');
  paths.add(local);
  const bytes=await readFile(path);
  const hash=sha(bytes);
  if(port){
    const res=await fetch('http://127.0.0.1:'+Number(port)+'/'+(local==='index.html'?'':local),{redirect:'error'});
    assert.equal(res.status,200,local);
    assert.equal(sha(new Uint8Array(await res.arrayBuffer())),hash,local);
  }
  hashes.push(local+' '+hash);
  if(chunks.has(local)){
    if(local.endsWith('.bin'))assert.ok(local.endsWith('-'+hash.slice(0,8)+'.bin'),local);
    let at=0;
    for(const {name,offset,size} of chunks.get(local).sort((a,b)=>a.offset-b.offset)){
      assert.equal(offset,at,name);
      const source=await readFile(join(root,name));
      assert.equal(source.length,size,name);
      assert.ok(source.equals(bytes.subarray(offset,offset+size)),name);
      at+=size;
    }
    assert.equal(at,bytes.length,local);
  }
}
for(const name of [...chunks.keys(),...index[''].first,'index.html','src/game.js','src/loading.js']){
  assert.ok(paths.has(name)||Object.hasOwn(index,name),'Missing '+name);
}
console.log(paths.size+' packed files verified'+(port?' against port '+port:'')+', '+records.length+' archive entries compared with source');
console.log('Build SHA-256 '+sha(hashes.sort().join('\n')));
