import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('../dist/', import.meta.url));
const TYPE = { '.mp4':'video/mp4', '.jpg':'image/jpeg', '.js': 'text/javascript', '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp':'image/webp', '.svg':'image/svg+xml', '.webmanifest':'application/manifest+json' };
export async function serve(port = 0, prefix = '/') {
  const s = http.createServer(async (q, r) => {
    try {
      let p = posix.normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname));
      if (!p.startsWith(prefix)) throw Error('buiten project');
      p = '/' + p.slice(prefix.length);
      if (p.endsWith('/')) p += 'index.html';
      const b = await readFile(join(ROOT, p));
      r.setHeader('content-type', TYPE[extname(p)] ?? 'application/octet-stream');
      r.end(b);
    } catch {
      r.statusCode = 404;
      r.end();
    }
  }).listen(port, '127.0.0.1');
  await new Promise((ok) => s.once('listening', ok));
  return { url: `http://127.0.0.1:${s.address().port}${prefix}`, close: () => s.close() };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) console.log((await serve(+process.argv[2] || 8080)).url);