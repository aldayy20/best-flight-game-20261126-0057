// A small static file server for game/ (Node 22, standard library
// only), so the entry can be played locally with no build step:
//
//   node serve.ts            serves game/ on http://localhost:8080
//   node serve.ts --port 8901 serves it on port 8901 instead
//
// It answers with the content types a browser game needs, refuses every
// path that escapes game/, and marks everything no-store. It is a
// development convenience, not a server for the internet.

import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

// The game folder sits beside this file; the port comes from --port.
const gameRoot = resolve(fileURLToPath(new URL('./game', import.meta.url)));
const given = process.argv.slice(2);
const at = given.indexOf('--port');
const wanted = at === -1 ? 8080 : Number(given[at + 1]);
const port = Number.isInteger(wanted) && wanted > 0 && wanted < 65536 ? wanted : 8080;

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.txt': 'text/plain; charset=utf-8',
};

function typeFor(file) {
  return TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream';
}

createServer((request, response) => {
  const address = new URL(request.url ?? '/', 'http://localhost');
  let wantedPath;
  try {
    wantedPath = decodeURIComponent(address.pathname);
  } catch {
    response.writeHead(400).end('bad request');
    return;
  }
  if (wantedPath.endsWith('/')) wantedPath += 'index.html';
  const file = resolve(join(gameRoot, normalize(wantedPath)));
  if (file !== gameRoot && !file.startsWith(gameRoot + sep)) {
    response.writeHead(403).end('forbidden');
    return;
  }
  let bytes;
  try {
    const info = statSync(file);
    if (!info.isFile()) throw new Error('not a file');
    bytes = info.size;
  } catch {
    response.writeHead(404).end('not found');
    return;
  }
  response.writeHead(200, {
    'content-type': typeFor(file),
    'content-length': bytes,
    'cache-control': 'no-store',
  });
  createReadStream(file).pipe(response);
}).listen(port, '127.0.0.1', () => {
  console.log(`game/ is on http://localhost:${port}`);
});
