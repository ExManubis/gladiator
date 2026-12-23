// Small local web server. Run: npm start, then open http://localhost:5173
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL(process.env.ROOT ? `../${process.env.ROOT}/` : '..', import.meta.url)), port = process.env.PORT ?? 5173;
const type = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.bin': 'application/octet-stream' };
// STRICT=1 adds the content policy of a strict host, to try dist: PORT=5180 ROOT=dist STRICT=1 node tools/serve.js
const extra = process.env.STRICT ? { 'content-security-policy': "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; media-src 'self'; sandbox allow-scripts allow-pointer-lock", 'access-control-allow-origin': '*' } : {};
createServer(async (q, r) => {
  const p = normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (p.split(/[\\/]/).some((s) => s.startsWith('.'))) { r.writeHead(404).end(); return; }
  try { const b = await readFile(join(root, p.endsWith('/') ? p + 'index.html' : p)); r.writeHead(200, { 'content-type': type[extname(p)] ?? (p.endsWith('/') ? 'text/html' : 'text/plain'), 'cache-control': 'no-cache', ...extra }).end(b); } catch { r.writeHead(404).end('not found'); }
}).listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}`));
