# Hardened node:http skeleton

A small CommonJS server that follows guardrail-node-javascript: settings come in as a parameter, every response carries the security headers and a `Content-Type`, static files stay inside their root, only `HttpError` sets a status, and state-changing requests are same-origin JSON. Tune the numbers to the project's quality attributes. In ESM use `import.meta.dirname` and `import.meta.main` instead of `__dirname` and `require.main`.

```js
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

class HttpError extends Error {
  constructor(status, publicMessage) { super(publicMessage); this.status = status; this.publicMessage = publicMessage; }
}

const HEADERS = {
  'Cache-Control': 'no-store',
  'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
};
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.ico': 'image/x-icon' };

function send(res, status, body, headers = {}) {
  res.writeHead(status, { ...HEADERS, 'Content-Type': 'text/plain; charset=utf-8', ...headers });
  res.end(body);
}

function checkJsonRequest(req, limit) {
  if (Number(req.headers['content-length']) > limit) throw new HttpError(413, 'Body too large');
  const type = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
  if (type !== 'application/json') throw new HttpError(415, 'Use application/json');
}

// Read a JSON body of at most `limit` bytes; the caller's error handler answers.
function readJson(req, limit) {
  return new Promise((resolve, reject) => {
    checkJsonRequest(req, limit);
    let size = 0;
    const chunks = [];
    const onData = c => {
      size += c.length;
      if (size <= limit) return chunks.push(c);
      req.off('data', onData);
      req.resume(); // drain, so the 413 reaches the client instead of a reset
      return reject(new HttpError(413, 'Body too large'));
    };
    req.on('data', onData);
    req.on('error', reject);
    req.on('end', () => {
      if (size > limit) return;
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch { reject(new HttpError(400, 'Invalid JSON')); }
    });
  });
}

// The request path as a relative file path, or an HttpError: no NUL, no drive or stream colon, no dot segments.
function safeRelPath(pathname) {
  let rel;
  try { rel = decodeURIComponent(pathname === '/' ? '/index.html' : pathname); } catch { throw new HttpError(400, 'Bad request'); }
  const bad = rel.includes('\0') || rel.includes(':') || rel.split(/[\\/]/).some(s => s.startsWith('.'));
  if (bad || !TYPES[path.extname(rel).toLowerCase()]) throw new HttpError(404, 'Not found');
  return rel;
}

// The real path of `rel` inside `root` (root already passed through realpath), only for regular files.
async function resolveInRoot(root, rel) {
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- rel passed safeRelPath; the result is checked against root below
  const real = await fs.promises.realpath(path.resolve(root, '.' + rel)).catch(() => null);
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- real is inside root (checked first)
  const stat = real && real.startsWith(root + path.sep) ? await fs.promises.stat(real) : null;
  if (!stat || !stat.isFile()) throw new HttpError(404, 'Not found');
  return { real, size: stat.size };
}

async function serveStatic(res, root, pathname) {
  const rel = safeRelPath(pathname);
  const { real, size } = await resolveInRoot(root, rel);
  res.writeHead(200, { ...HEADERS, 'Content-Type': TYPES[path.extname(rel).toLowerCase()], 'Content-Length': size });
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- real comes from resolveInRoot
  fs.createReadStream(real).on('error', () => res.destroy()).pipe(res);
}

function isSameOrigin(req, publicOrigin) {
  const site = req.headers['sec-fetch-site'];
  return site ? site === 'same-origin' : req.headers.origin === publicOrigin;
}

async function echo(req, res, config) {
  if (!isSameOrigin(req, config.publicOrigin)) throw new HttpError(403, 'Cross-site request refused');
  const body = await readJson(req, config.maxBody);
  const name = typeof body.name === 'string' ? body.name.slice(0, 100) : '';
  send(res, 200, JSON.stringify({ name }), { 'Content-Type': 'application/json' });
}

function parseUrl(req) {
  try { return new URL(req.url, 'http://x'); } catch { throw new HttpError(400, 'Bad request'); }
}

function createApp(config, log) {
  const allowedHosts = new Set(['localhost', '127.0.0.1', '[::1]', ...config.allowedHosts]);
  const root = fs.realpathSync.native(config.publicDir); // native, like fs.promises.realpath (Windows 8.3 names)

  async function handle(req, res) {
    const url = parseUrl(req);
    if (url.pathname === '/healthz') return send(res, 200, 'ok');
    if (!allowedHosts.has(String(req.headers.host || '').toLowerCase().replace(/:\d+$/, ''))) throw new HttpError(421, 'Unknown host name');
    if (req.method === 'POST' && url.pathname === '/api/echo') return echo(req, res, config);
    if (req.method !== 'GET' && req.method !== 'HEAD') throw new HttpError(405, 'Method not allowed');
    return serveStatic(res, root, url.pathname);
  }

  function fail(res, e) {
    const known = e instanceof HttpError;
    if (!known) log('request failed: ' + e.message);
    if (res.headersSent) return res.destroy();
    const status = known ? e.status : 500;
    return send(res, status, known ? e.publicMessage : 'Server error', status === 413 ? { Connection: 'close' } : {});
  }

  const server = http.createServer((req, res) => { handle(req, res).catch(e => fail(res, e)); });
  server.requestTimeout = 30_000;
  server.headersTimeout = 10_000;
  server.keepAliveTimeout = 5_000;
  server.maxRequestsPerSocket = 1_000;
  server.on('error', e => log('server error: ' + e.message));
  return server;
}

module.exports = { createApp, HttpError, readJson };
```

The entry point is the only place that reads settings, listens and exits:

```js
'use strict';
const config = require('./src/config');
const { createApp } = require('./src/app');
const log = msg => console.log(new Date().toISOString(), config.redact(String(msg).replace(/[\r\n]+/g, ' ')));

const server = createApp(config, log);
process.on('unhandledRejection', e => { log('fatal: ' + (e && e.message)); process.exit(1); });
process.on('uncaughtException', e => { log('fatal: ' + e.message); process.exit(1); });
process.on('SIGTERM', () => server.close(() => process.exit(0)));
server.listen(config.port, config.host);
```

Leave `clientError` to Node's default (it answers 400, 408 and 431 correctly), or follow the pattern in the Node.js `http` docs: return when `err.code === 'ECONNRESET'` or the socket is not writable.
