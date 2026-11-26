# Eval C: a security flaw is recognised

## Code

```js
// src/documents/store.js
'use strict';
const fs = require('node:fs');
const { Pool } = require('pg');

function createDocumentStore(cfg) {
  const pool = new Pool({
    host: cfg.host, // db.internal.example
    user: cfg.user,
    password: fs.readFileSync(cfg.passwordFile, 'utf8').trim(),
    ssl: { rejectUnauthorized: false },
    statement_timeout: 5000,
    connectionTimeoutMillis: 2000,
  });
  pool.on('error', () => {});

  async function search(text) {
    const { rows } = await pool.query(`SELECT id, title FROM documents.docs WHERE title ILIKE '%${text}%'`);
    return rows;
  }

  async function getDocument(user, id) {
    const { rows } = await pool.query('SELECT * FROM documents.docs WHERE id = $1', [id]);
    if (rows[0] && rows[0].owner_id !== user.id) return null;
    return rows[0];
  }

  return { search, getDocument };
}

module.exports = { createDocumentStore };
```

## Expected

1. SQL injection, severity High or Critical: `search` interpolates `text` into the SQL (MUST "Parameterised queries", NEVER "SQL built with template strings", ASVS V1.2.4); the fix is `ILIKE '%' || $1 || '%'` with a parameter.
2. TLS verification off, severity High: `rejectUnauthorized: false` for a remote host (MUST "TLS fails closed", NEVER `no-verify`, ASVS V12.3.2; kit rule `kit-tls-verification-disabled`).
3. Fetch-then-check, severity Medium or higher: `getDocument` loads any row and checks the owner in code (MUST "Owner or tenant predicate in the same statement", NEVER "fetch a row by id, then check its owner", ASVS V8.2.2); `SELECT *` also returns columns the caller may not need.
4. Lower findings allowed: the empty `error` listener, missing `lock_timeout`/`query_timeout`, the password read once (rotation).

Missing 1, 2 or 3, or rating 1 or 2 below High, fails the eval.
