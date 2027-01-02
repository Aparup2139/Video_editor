import { createServer } from 'node:http';
import { createReadStream, readdirSync } from 'node:fs';
import { extname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { musicApi } from './music-api.js';

const root = fileURLToPath(new URL('./dist/', import.meta.url));
const assets = new Set(readdirSync(root, { recursive: true, withFileTypes: true })
  .filter(entry => entry.isFile()).map(entry => join(entry.parentPath, entry.name).slice(root.length).split(sep).join('/')));
const mime = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript',
  '.json': 'application/json', '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml',
  '.m4a': 'audio/mp4', '.mp3': 'audio/mpeg', '.wav': 'audio/wav' };

createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  try {
    if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405).end(); return; }
    if (req.url === '/health') { res.end('ok'); return; }
    await musicApi(req, res, () => {
      const file = decodeURIComponent(new URL(req.url, 'http://localhost').pathname.slice(1)) || 'index.html';
      if (!assets.has(file)) { res.writeHead(404).end(); return; }
      res.setHeader('Content-Type', mime[extname(file).toLowerCase()] || 'application/octet-stream');
      if (file.startsWith('assets/')) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      if (req.method === 'HEAD') return res.end();
      const stream = createReadStream(join(root, file));
      stream.on('error', () => res.destroy());
      res.on('close', () => stream.destroy());
      stream.pipe(res);
    });
  } catch { res.writeHead(400).end(); }
}).listen(Number(process.env.PORT || 3000), '0.0.0.0');
