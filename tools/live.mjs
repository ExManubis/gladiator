import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {extname,join} from 'node:path';
import {fileURLToPath} from 'node:url';

const home = fileURLToPath(new URL('../.playtest/',import.meta.url));
const port = Number(process.env.PORT ?? 5210);
const media = {'.js':'text/javascript','.css':'text/css','.json':'application/json','.html':'text/html','.jpg':'image/jpeg','.webp':'image/webp','.mp3':'audio/mpeg','.png':'image/png','.woff2':'font/woff2'};
createServer(async (req,res)=>{
  try {
    const path = decodeURIComponent(new URL(req.url,'http://localhost').pathname);
    if (path === '/' || path === '/index.html') {
      const {id} = JSON.parse(await readFile(join(home,'current.json')));
      const html = await readFile(join(home,id,'index.html'),'utf8');
      res.writeHead(200,{'content-type':'text/html; charset=utf-8','cache-control':'no-store','x-playtest':id});
      return res.end(html.replace('<head>', '<head><base href="/'+id+'/">'));
    }
    if (!/^\/[a-f0-9]{20}\//.test(path) || path.includes('\\') || path.split('/').some(s=>s.startsWith('.'))) {
      return res.writeHead(404).end();
    }
    const data = await readFile(join(home,path));
    res.writeHead(200,{'content-type':media[extname(path)] ?? 'application/octet-stream',
      'cache-control':'private, max-age=31536000, immutable'}).end(data);
  } catch { res.writeHead(404).end(); }
}).listen(port,'127.0.0.1',()=>console.log('Playtest http://127.0.0.1:'+port+'/'));
