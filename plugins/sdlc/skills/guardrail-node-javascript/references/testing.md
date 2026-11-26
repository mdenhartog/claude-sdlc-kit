# Tests with node:test

## Server tests over real HTTP

```js
'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const { createApp, readJson } = require('../src/app');

let server, port, dir;
before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'app-'));
  fs.writeFileSync(path.join(dir, 'index.html'), '<!doctype html><title>t</title>');
  fs.mkdirSync(path.join(dir, 'sub.js'));
  server = createApp({ publicDir: dir, allowedHosts: [], publicOrigin: 'http://localhost', maxBody: 20 }, () => {});
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  port = server.address().port;
});
after(async () => {
  server.closeAllConnections();
  await new Promise(r => server.close(r));
  fs.rmSync(dir, { recursive: true, force: true });
});

// fetch cannot set Host or Sec-Fetch-* and normalises "..": use http.request.
function request(method, rawPath, headers = {}, body) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, method, path: rawPath, headers: { host: 'localhost', ...headers } }, res => {
      let text = '';
      res.setEncoding('utf8').on('data', c => (text += c)).on('end', () => resolve({ status: res.statusCode, headers: res.headers, text }));
    });
    req.on('error', reject);
    req.end(body);
  });
}

function assertSecurityHeaders(res) {
  assert.match(res.headers['content-security-policy'], /frame-ancestors 'none'/);
  assert.equal(res.headers['x-content-type-options'], 'nosniff');
  assert.ok(res.headers['content-type']);
}

const json = { 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' };

test('health check answers without a host check', async () => {
  assert.equal((await request('GET', '/healthz', { host: 'anything' })).status, 200);
});

test('serves index.html with its type and the security headers', async () => {
  const res = await request('GET', '/');
  assert.equal(res.status, 200);
  assert.equal(res.headers['content-type'], 'text/html; charset=utf-8');
  assertSecurityHeaders(res);
});

test('unknown host name gets 421 with the security headers', async () => {
  const res = await request('GET', '/', { host: 'evil.example' });
  assert.equal(res.status, 421);
  assertSecurityHeaders(res);
});

for (const vector of ['/../package.json', '/..%2fpackage.json', '/%2e%2e/package.json', '/..%5cpackage.json',
  '/%252e%252e%252fpackage.json', '/index.html%00.js', '/.env', '/index.html::$DATA', '/%E0%A4%A', '/missing.html', '/sub.js']) {
  test(`no file outside the root or of the wrong kind: ${vector}`, async () => {
    const res = await request('GET', vector);
    assert.ok([400, 404].includes(res.status), `status ${res.status}`);
    assert.doesNotMatch(res.text, /"name"/);
  });
}

test('other methods get 405', async () => {
  assert.equal((await request('DELETE', '/')).status, 405);
});

test('a same-origin JSON post is answered', async () => {
  const res = await request('POST', '/api/echo', json, '{"name":"ok"}');
  assert.equal(res.status, 200);
  assert.deepEqual(JSON.parse(res.text), { name: 'ok' });
});

test('without Sec-Fetch-Site the Origin must match', async () => {
  const ok = await request('POST', '/api/echo', { 'content-type': 'application/json', origin: 'http://localhost' }, '{"name":1}');
  assert.deepEqual(JSON.parse(ok.text), { name: '' });
  const bad = await request('POST', '/api/echo', { 'content-type': 'application/json', origin: 'http://evil.example' }, '{}');
  assert.equal(bad.status, 403);
});

test('a cross-site post gets 403', async () => {
  assert.equal((await request('POST', '/api/echo', { ...json, 'sec-fetch-site': 'cross-site' }, '{}')).status, 403);
});

test('a streamed body over the limit gets 413, not a reset', async () => {
  const res = await request('POST', '/api/echo', { ...json, 'transfer-encoding': 'chunked' }, '{"name":"' + 'x'.repeat(40) + '"}');
  assert.equal(res.status, 413);
});

test('a declared length over the limit gets 413 before reading', async () => {
  assert.equal((await request('POST', '/api/echo', json, '{"name":"' + 'x'.repeat(40) + '"}')).status, 413);
});

test('wrong type gets 415 and invalid JSON 400', async () => {
  assert.equal((await request('POST', '/api/echo', { ...json, 'content-type': 'text/plain' }, '{}')).status, 415);
  assert.equal((await request('POST', '/api/echo', json, '{bad')).status, 400);
});

test('readJson passes a stream error on', async () => {
  const req = Object.assign(new EventEmitter(), { headers: { 'content-type': 'application/json' } });
  const body = readJson(req, 10);
  req.emit('error', new Error('socket broke'));
  await assert.rejects(body, /socket broke/);
});
```

Add a symlink case where the platform allows it (`fs.symlinkSync` needs developer mode on Windows; skip with a reason otherwise).

## Coverage gate

```json
{
  "scripts": {
    "test": "node --test --experimental-test-coverage --test-coverage-lines=90 --test-coverage-functions=90 --test-coverage-branches=80 --test-coverage-exclude=\"test/**\" --test-coverage-exclude=\"scripts/**\""
  }
}
```

The gate covers the whole application code. When a Node upgrade changes the experimental flags, switch the script to `c8 --check-coverage --lines 90 --functions 90 --branches 80 node --test`.

## Characterisation tests for existing code

1. Before changing untested code, pin what it does today: first at the HTTP level (status, headers, body shape), then per function. Store expected output as JSON fixtures in `test/fixtures/`.
2. Make seams first where needed (inject the clock, `fetch`, file paths and clients), without changing behaviour.
3. Commit the characterisation tests on their own, before the change; they pass on the unchanged code.
4. Name surprising behaviour as such (`characterisation: returns null for an empty city`) instead of fixing it in passing; a fix is its own test-first change.
5. Outbound services (geocoding, upstream APIs) get a local stub server on `listen(0)`, never the real service.
