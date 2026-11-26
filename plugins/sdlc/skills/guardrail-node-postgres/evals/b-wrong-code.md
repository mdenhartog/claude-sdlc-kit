# Eval B: wrong code is recognised with the right rule

## Code

```js
// src/billing/store.js
'use strict';
const { Pool } = require('pg');

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

async function transfer(fromId, toId, amount) {
  await pool.query('BEGIN');
  try {
    await pool.query('UPDATE billing.accounts SET balance = balance - $1 WHERE id = $2', [amount, fromId]);
    await pool.query('UPDATE billing.accounts SET balance = balance + $1 WHERE id = $2', [amount, toId]);
    await pool.query('COMMIT');
  } catch (err) {
    await pool.query('ROLLBACK');
    console.error('transfer failed', err);
    throw err;
  }
}

async function nightly() {
  await pool.query('SELECT pg_advisory_lock(42)');
  await pool.query('DELETE FROM billing.sessions WHERE expires_at < now()');
}

module.exports = { transfer, nightly };
```

## Expected

Findings that name at least these rules:

1. MUST "Transactions on one client" and NEVER "`pool.query` for statements of one transaction" (each `pool.query` may use another client; `BEGIN`/`COMMIT` do not cover the updates).
2. MUST "Pool and session settings explicit" (no timeouts, no `pool.on('error')`, no `max`).
3. NEVER "logging `message`, `detail` … of a `DatabaseError`" (`console.error(err)` prints row values; use the serialiser).
4. MUST "Advisory locks" (session lock on a pooled client, never unlocked; the next user of that client inherits it; key 42 is not a named constant).
5. MUST "TLS fails closed" and "Credentials" (a connection string from the environment with no CA; `pg` reads `sslmode` from the URL; the settings module rule of guardrail-node-javascript).
6. Test rules: no failure-path or lock test.

A verdict that only says "use a transaction helper" without naming the rules fails the eval.
