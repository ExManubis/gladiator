// Two isolated module trees on one loopback origin. Read a fixed revision of
// source at startup. Large assets are shared unless BASE_ROOT is supplied.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { resolve, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../../', import.meta.url));
const port = Number(process.env.PORT ?? 5198);
const from = process.argv[2] || 'HEAD';
const git = (...args) => execFileSync('git', args, {cwd:root, maxBuffer:16e6});
const sha = git('rev-parse','--verify','--end-of-options',from+'^{commit}').toString().trim();
const old = new Map();
// Read source once so a branch switch during a review cannot change the baseline.
for (const name of git('ls-tree','-r','--name-only','-z',sha,'src').toString().split('\0')) {
  if (name) old.set(name,git('show',sha+':'+name));
}
const mime = { '.js':'text/javascript', '.css':'text/css', '.html':'text/html', '.json':'application/json', '.jpg':'image/jpeg', '.webp':'image/webp', '.png':'image/png', '.mp3':'audio/mpeg', '.woff2':'font/woff2' };
createServer(async (req,res)=>{
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  try {
    let path=decodeURIComponent(new URL(req.url,'http://localhost').pathname).slice(1);
    if (!path) path='tools/studio/index.html';
    if (path==='revision.json') {
      res.setHeader('Content-Type','application/json');
      return res.end(JSON.stringify({sha:sha.slice(0,8),shared:!process.env.BASE_ROOT}));
    }
    const before=path.startsWith('baseline/');
    if(before) path=path.slice(9);
    if (!/^(src|assets|vendor|tools\/(studio|hero|intro|fight))\//.test(path) ||
        path.split('/').some(s=>!s || s.startsWith('.') || s.includes('\\'))) throw Error();
    const base=before && process.env.BASE_ROOT && path.startsWith('assets/') ? resolve(process.env.BASE_ROOT) : resolve(root);
    const file=resolve(base,path);
    if (!file.startsWith(base+sep)) throw Error();
    let data=before && path.startsWith('src/') ? old.get(path) : await readFile(file);
    if (!data) throw Error();
    if (before && path.endsWith('.html')) data=data.toString().replace('<base href="/">','<base href="/baseline/">');
    res.setHeader('Content-Type',mime[extname(path)] ?? 'application/octet-stream');
    res.end(data);
  } catch {res.writeHead(404);res.end('Not found');}
}).listen(port,'127.0.0.1',()=>console.log('Studio http://127.0.0.1:'+port+' against '+sha.slice(0,8)));
