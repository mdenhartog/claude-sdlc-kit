# Pool, TLS, transactions, locks, errors and Semgrep rules

## Pool with TLS that fails closed

```js
const fs = require('node:fs');
const { Pool } = require('pg');

const LOOPBACK = new Set(['127.0.0.1', '::1', 'localhost']);

function tlsOptions(cfg) {
  if (cfg.caFile) return { ca: fs.readFileSync(cfg.caFile, 'utf8'), rejectUnauthorized: true };
  if (LOOPBACK.has(cfg.host)) return false;
  throw new Error('database TLS: a CA file is required for a non-loopback host');
}

function createPool(cfg) {
  const pool = new Pool({
    host: cfg.host,
    port: cfg.port,
    database: cfg.database,
    user: cfg.user,
    // a string from a secret file, or an async token function: async () => signer.getAuthToken()
    password: cfg.password,
    ssl: tlsOptions(cfg),
    max: cfg.poolMax,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 5_000, // room for failover or a serverless resume
    keepAlive: true,
    maxLifetimeSeconds: 900,
    statement_timeout: 5_000,
    query_timeout: 6_000,
    lock_timeout: 2_000,
    idle_in_transaction_session_timeout: 10_000,
    application_name: cfg.applicationName,
  });
  pool.on('error', err => cfg.log.warn({ db: safePgError(err) }, 'idle database client error'));
  return pool;
}
```

## Transaction helper

```js
async function withTransaction(pool, fn) {
  const client = await pool.connect();
  let broken = false;
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try { await client.query('ROLLBACK'); } catch { broken = true; }
    throw err;
  } finally {
    client.release(broken);
  }
}
```

## Lock helper (transaction-level)

```js
const LOCKS = Object.freeze({ jobA: 1001, jobB: 1002 });

function withLock(pool, name, fn) {
  if (!Object.hasOwn(LOCKS, name)) throw new Error(`unknown lock: ${name}`);
  return withTransaction(pool, async client => {
    const { rows } = await client.query('SELECT pg_try_advisory_xact_lock($1) AS ok', [LOCKS[name]]);
    return rows[0].ok ? fn(client) : { skipped: true };
  });
}
```

## Error serialiser

```js
function safePgError(err) {
  return { name: err?.name ?? 'Error', code: err?.code, constraint: err?.constraint, table: err?.table, routine: err?.routine };
}
```

`message` (echoes input), `detail` (row values: `Key (id)=(5) already exists.`), `hint`, `where` and `internalQuery` (SQL) stay out of logs and responses.

## Semgrep rules

```yaml
rules:
  - id: pg-query-interpolated
    languages: [javascript, typescript]
    severity: ERROR
    message: SQL built from values; use $n parameters
    mode: taint
    pattern-sources:
      - pattern: "`...${$X}...`"
      - patterns:
          - pattern: $A + $B
          - pattern-either:
              - pattern: '"..." + $B'
              - pattern: "$A + \"...\""
    pattern-sinks:
      - patterns:
          - pattern: $C.query($SQL, ...)
          - focus-metavariable: $SQL
  - id: pg-transaction-on-pool
    languages: [javascript, typescript]
    severity: ERROR
    message: transaction statements on the pool; use one client from pool.connect()
    patterns:
      - pattern: $POOL.query($S, ...)
      - metavariable-regex: { metavariable: $S, regex: "(?i)^['\"`]\\s*(begin|start transaction)" }
      - metavariable-regex: { metavariable: $POOL, regex: "(?i)pool" }
  - id: pg-ddl-outside-migrations
    languages: [javascript, typescript]
    severity: ERROR
    message: schema changes belong in migrations
    paths: { exclude: [migrations/**] }
    patterns:
      - pattern: $C.query($S, ...)
      - metavariable-regex: { metavariable: $S, regex: "(?i)^['\"`]\\s*(drop|truncate|alter)\\b" }
```

Allow-listed identifiers go through one helper (`ident(name)` that looks up a frozen map); a finding on it is suppressed on its line with a reason.
