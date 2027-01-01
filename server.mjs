// Tiny zero-dependency static server for the replica.
import http from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));
const port = Number(process.env.PORT || 8182);
const shotsDir = join(root, 'screenshots');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.md': 'text/plain; charset=utf-8',
};

const server = http.createServer(async (req, res) => {
  try {
    let path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (path === '/') path = '/index.html';
    if (req.method === 'POST' && path.startsWith('/save/')) {
      const name = path.slice('/save/'.length).replace(/[^a-zA-Z0-9_-]/g, '');
      let body = '';
      for await (const chunk of req) body += chunk;
      const b64 = body.replace(/^data:image\/png;base64,/, '');
      await writeFile(join(shotsDir, `${name}.png`), Buffer.from(b64, 'base64'));
      res.writeHead(200, { 'content-type': 'text/plain' });
      res.end(`saved ${name}`);
      return;
    }
    const file = normalize(join(root, path));
    if (!file.startsWith(root)) {
      res.writeHead(403);
      res.end('forbidden');
      return;
    }
    const body = await readFile(file);
    res.writeHead(200, {
      'content-type': MIME[extname(file)] || 'application/octet-stream',
      'cache-control': 'no-store',
    });
    res.end(body);
  } catch {
    res.writeHead(404);
    res.end('not found');
  }
});

await mkdir(shotsDir, { recursive: true });

server.listen(port, '127.0.0.1', () => {
  console.log(`Flight Simulator 1982 replica → http://127.0.0.1:${port}`);
});
