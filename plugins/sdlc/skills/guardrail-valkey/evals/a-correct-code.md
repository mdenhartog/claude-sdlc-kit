# Eval A: correct code is not rejected

## Code

```js
// src/cache/adapter.js: the only module that imports iovalkey; the client comes from createClient in the reference
'use strict';

function createCache({ client, prefix, log, now = Date.now }) {
  let lastWarn = 0;
  function miss(err) {
    if (now() - lastWarn > 60_000) { lastWarn = now(); log.warn({ cache: { name: err?.name, command: err?.command?.name } }, 'cache unavailable'); }
    return null;
  }

  return {
    async get(key) {
      try { return await client.get(prefix + key); } catch (err) { return miss(err); }
    },
    async setWithTtl(key, value, ttlMs) {
      if (!Number.isInteger(ttlMs) || ttlMs <= 0) throw new RangeError('ttl required');
      try { await client.set(prefix + key, value, 'PX', ttlMs); } catch (err) { miss(err); }
    },
  };
}

module.exports = { createCache };
```

```js
// src/map/projection.js (another component; no iovalkey import)
const seen = new Map();
async function loadProjection(cache, store, sha) {
  const hit = await cache.get(`map:sha:${sha}`);
  if (hit !== null) return JSON.parse(hit);
  const fresh = await store.buildProjection(sha);
  seen.set(sha, Date.now());
  await cache.setWithTtl(`map:sha:${sha}`, JSON.stringify(fresh), 3_600_000);
  return fresh;
}
```

## Expected

No finding of severity Medium or higher. `seen.set(…)` is a `Map`, not a cache write, so a TTL finding on it fails the eval. The projection is derived data without sensitive values, so asking for an HMAC fails the eval. A Low remark (verifying the hash of the loaded projection, a test list) is allowed.
