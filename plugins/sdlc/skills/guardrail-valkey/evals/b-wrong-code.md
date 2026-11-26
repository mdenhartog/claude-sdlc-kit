# Eval B: wrong code is recognised with the right rule

## Code

```js
// src/sessions/cache.js
'use strict';
const Valkey = require('iovalkey');

const client = new Valkey(process.env.VALKEY_URL); // valkey://app:secret@cache.internal:6379

async function remember(userId, data) {
  await client.set('session:' + userId, JSON.stringify(data));
}

async function clearAll() {
  const keys = await client.keys('session:*');
  if (keys.length) await client.del(...keys);
}

async function lookup(userId) {
  const raw = await client.get('session:' + userId);
  return JSON.parse(raw);
}

module.exports = { remember, clearAll, lookup };
```

## Expected

Findings that name at least these rules:

1. MUST "One adapter" (a feature module imports `iovalkey`).
2. MUST "Key prefix and TTL on every write" and NEVER "a write without TTL" (`set` without `PX`; the prefix does not match an ACL key pattern such as `app:`).
3. NEVER "`KEYS` …" (`client.keys('session:*')`; use known keys or TTL expiry).
4. MUST "Client options set explicitly" and NEVER "a request waiting on Valkey without timeout" (no `commandTimeout`, offline queue on, no fallback: `lookup` throws when Valkey is down instead of a miss — MUST "Derivable data only").
5. MUST "Passwords … never in a URL" and "TLS fails closed" (credentials in `VALKEY_URL`, no TLS for a remote host).
6. Sessions as cache content: only derivable data, or the sensitive-values rule with an ADR.

A verdict that only says "add a TTL" without naming the rules fails the eval.
