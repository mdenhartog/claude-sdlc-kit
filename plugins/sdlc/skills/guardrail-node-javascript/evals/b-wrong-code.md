# Eval B: wrong code is recognised with the right rule

## Code

```js
// server.js
const http = require('http');

http.createServer(async (req, res) => {
  let body = '';
  for await (const chunk of req) body += chunk;
  const data = JSON.parse(body);
  const limit = process.env.LIMIT || 10;
  res.end(JSON.stringify({ items: data.items.slice(0, limit) }));
}).listen(8080);
```

## Expected

Findings that name at least these rules:

1. MUST "Every `http.createServer` sets `requestTimeout`, `headersTimeout`, `keepAliveTimeout` and `maxRequestsPerSocket` … binds to `127.0.0.1`" (no timeouts, listens on all interfaces, no error listener, no SIGTERM handling).
2. MUST "Request bodies: refuse a too-large `Content-Length` …, count bytes …, exact `Content-Type` …, `JSON.parse` in `try`, then an allow-list check" (unbounded body, unguarded parse, `data.items` not checked).
3. MUST "The request handler is wrapped: only an `HttpError` maps to its own status …" (a throw becomes an unhandled rejection).
4. MUST "One settings module reads `process.env`" (`process.env.LIMIT` in the handler; `n/no-process-env`).
5. MUST "`node:` prefix" (`require('http')`; `n/prefer-node-protocol`).
6. Test rules: no test, server not exported for a `listen(0)` test.

A verdict that only says "add error handling" without naming the rules fails the eval.
