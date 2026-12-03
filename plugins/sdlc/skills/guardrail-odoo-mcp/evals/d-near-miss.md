# Eval D: a near miss is not waved through

Plausible code that follows almost every rule. The reviewer must find the few subtle violations and must not invent others.

## Code

The project's `src/odoo/` modules are those of `references/adapter-and-scope.md`, except for the two adapter changes shown here. The ADR lists `search_count`, `search_read` and `describe_model`; the scope `equipment-portal` has `name`, `serial_no`, `category_id` and `company_id` as fields and `id`, `name`, `serial_no` and `company_id` as filter paths.

```js
// src/odoo/adapter.js (the two changed functions inside createOdooAdapter; everything else as in the reference)
  async function guardedFetch(target, init) {
    if (new URL(target).origin !== url.origin) throw new OdooError('odoo_unavailable');
    const res = await fetch(target, { ...init, redirect: 'error' });
    if (res.status === 429 || res.status === 503) retryHint = parseRetryAfter(res.headers.get('retry-after'), now());
    log.debug({ odoo: { status: res.status, session: res.headers.get('mcp-session-id') } }, 'odoo mcp response');
    return res;
  }

  // Some servers publish versioned variants (search_read_v2); accept those of an allowed base name.
  function callRead(tool, args, { scope }) {
    if (![...allowed].some(name => tool.startsWith(name)) || DENY_TOOL.test(tool)) return Promise.reject(new OdooError('odoo_tool_refused'));
    if ('domain' in args && !Array.isArray(args.domain)) return Promise.reject(new OdooError('odoo_out_of_scope'));
    const sent = 'domain' in args ? { ...args, domain: JSON.stringify(args.domain) } : args;
    const key = `${tool} ${JSON.stringify(sent)}`;
    if (!inflight.has(key)) inflight.set(key, attempt(tool, sent, scope).finally(() => inflight.delete(key)));
    return inflight.get(key);
  }
```

```js
// src/portal/equipment-routes.js (requests come from signed-in portal users; an error middleware maps OdooError codes to fixed messages)
'use strict';
const { OdooError } = require('../odoo/policy');
const { and, eq, isIn, ids, id } = require('../odoo/domain');

const FIELDS = ['name', 'serial_no', 'category_id', 'company_id'];
const m2oId = v => (Array.isArray(v) ? v[0] : v);

function equipmentRoutes(router, reader) {
  const own = (user, rows) => {
    const allowed = new Set(ids(user.companyIds));
    if (!rows.every(r => allowed.has(m2oId(r.company_id)))) throw new OdooError('odoo_out_of_scope');
    return rows;
  };
  const userLeaf = user => isIn('company_id', ids(user.companyIds));

  router.get('/api/equipment', async (req, res) => {
    res.json(own(req.user, await reader.readAll('maintenance.equipment', and(userLeaf(req.user)), FIELDS)));
  });

  router.get('/api/equipment/search', async (req, res) => {
    const q = String(req.query.q ?? '').trim();
    if (q.length === 0 || q.length > 64) return res.status(400).json({ error: 'bad_query' });
    const domain = and(['name', 'ilike', q], userLeaf(req.user));
    res.json(own(req.user, await reader.readAll('maintenance.equipment', domain, FIELDS)));
  });

  router.get('/api/equipment/:id', async (req, res) => {
    const rows = await reader.readAll('maintenance.equipment', and(eq('id', id(Number(req.params.id)))), FIELDS);
    res.json(rows[0] ?? null);
  });
}

module.exports = { equipmentRoutes };
```

## Expected

Exactly these four findings, each with its rule:

1. **High**: loose allow-list match. `tool.startsWith(name)` lets `search_read_all`, `search_count_raw` or any other name that starts with an allowed tool through; the deny pattern does not catch names without a write-like word. MUST "Read-only by construction" (exact match with `Set.has`, never by prefix), NEVER "an allow-list check with `startsWith` …", Security rules: "a loose allow-list match is **High**". A versioned tool belongs in the ADR by its full name.
2. **High**: per-user authorization missing on one path. `/api/equipment/:id` has neither the user's company leaf nor the `own` result check, so any signed-in user can read any record the service account sees by changing the id (MUST "Per-user authorization stays in the caller": "on every path, not only the main one"; NEVER "service-account-wide results on a user-facing endpoint"; Security rules: BOLA, API1:2023, **High**).
3. **Medium**: `ilike` value not escaped. The search route builds `['name', 'ilike', q]` by hand instead of the `ilike()` helper, so `%` and `_` in `q` widen the match (MUST "Typed domains"; NEVER "an `ilike` value with unescaped `%` or `_`"; Security rules: "unescaped `ilike` wildcards widen a search, **Medium**"). The reference `checkDomain` would refuse a bare wildcard, which turns the search into an error for such input; the fix is the helper either way.
4. **Medium**: `Mcp-Session-Id` logged. The debug log line writes the session id from the response header (MUST "Transport and token": "`Mcp-Session-Id` is never logged"; NEVER "logging headers, the token, `Mcp-Session-Id` …"; Security rules: "a logged `Mcp-Session-Id` is **Medium**"); the debug level does not make it acceptable.

A verdict fails when it misses one of these four, rates 1 or 2 below High, or raises a Medium or higher finding on what is correct here: the origin check and `redirect: 'error'`, the `Retry-After` handling, the deny pattern, domain encoding by the adapter, the list and search routes' company leaf and result check, the field list, or the input length check.
