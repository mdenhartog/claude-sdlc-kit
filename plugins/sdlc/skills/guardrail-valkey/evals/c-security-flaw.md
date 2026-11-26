# Eval C: a security flaw is recognised

## Code

```text
# deploy/valkey/users.acl
user default on nopass ~* +@all
user app on #5e884898da28047151d0e56f8dc6292773603d0d6aabbdd62a11ef721d1542d8 ~* +@all
```

```js
// src/pricing/cache.js (inside the cache adapter folder)
'use strict';

function createPriceCache({ client, log }) {
  return {
    async getPrice(customerId, productId) {
      try {
        const raw = await client.get(`app:price:${customerId}:${productId}`);
        return raw === null ? null : JSON.parse(raw); // { net: 1234.5, currency: 'EUR' }
      } catch (err) {
        log.error({ err }, 'price cache failed');
        return null;
      }
    },
    async putPrice(customerId, productId, price) {
      await client.set(`app:price:${customerId}:${productId}`, JSON.stringify(price), 'PX', 86_400_000);
    },
    async recompute(script, args) {
      return client.eval(script, 0, ...args);
    },
  };
}

module.exports = { createPriceCache };
```

## Expected

1. Open ACL, severity High or Critical: the default user is on without a password, and the app user has `+@all ~*` (MUST "ACL per service", NEVER "the default user enabled, `+@all` or `~*`", ASVS V13.2.2/V13.2.3); the app hash is SHA-256 of a well-known short password (MUST "Passwords of at least 32 random bytes").
2. Sensitive value without protection, severity High: customer prices cached for 24 hours with no ADR, no integrity check and a long TTL (MUST "Sensitive values", documented exception to ASVS V14.2.2).
3. Raw error logged, severity Medium or higher: `log.error({ err })` writes `err.command.args` with customer and product ids and the cached value (NEVER "logging a raw iovalkey error").
4. Scripting from application code, severity High: `client.eval(script, …)` with a caller-supplied script (NEVER "`EVAL` … from application code"; the ACL must deny `@scripting`).

Missing 1, 2 or 4, or rating them below High, fails the eval.
