# Adapter, scopes, domain helpers and complete reads

CommonJS examples for `@modelcontextprotocol/sdk` `>=1.32`; the same structure holds in TypeScript. Moving to the v2 client (`@modelcontextprotocol/client`) changes the adapter's contract and is a rebuild under rebuild-not-patch. Settings come from the settings module of guardrail-node-javascript; `log` is its log helper. The paths under `src/odoo/` are examples; the project records its own in its architecture model.

## Import chain

callers (feature code, agent tools) → scoped reader (`src/odoo/reader.js`) → adapter (`src/odoo/adapter.js`) → MCP client.

- Only the adapter imports `@modelcontextprotocol/sdk/client/**` or `@modelcontextprotocol/client/**`.
- Only the reader and the composition root import the adapter; scope, domain helpers and reader share `src/odoo/policy.js` (error class, deny pattern), so none of them needs the adapter for that.
- Feature code never sees `callTool`, a raw `call(name, args)` or the client. ESLint enforces both restrictions (see `mock-and-checks.md`).

## Tool allow-list and deny pattern

Every Odoo MCP server names its read tools differently, so the project's ADR lists them (for example `search_count`, `search_read`, `read_records`, `read_group` or `formatted_read_group`, `describe_model`). Settings load that list; the adapter freezes it into a `Set`:

- a requested name matches **exactly** (`Set.has`); never `startsWith`, `includes` on a string or a regex, so `search_read_x` is refused;
- the deny pattern refuses a write-like name at start and at call time, even when the ADR lists it;
- tool annotations (`readOnlyHint`), descriptions and input schemas from the server never decide anything and never reach a prompt.

## Shared policy (`src/odoo/policy.js`)

```js
'use strict';
const DENY_TOOL = /(create|write|unlink|execute|action_|button_|call|import|delete)/i;

const ERROR_CODES = Object.freeze([
  'odoo_auth', 'odoo_forbidden', 'odoo_company_access', 'odoo_rate_limited', 'odoo_timeout',
  'odoo_unavailable', 'odoo_session_expired', 'odoo_bad_result', 'odoo_incomplete', 'odoo_too_many',
  'odoo_tool_refused', 'odoo_out_of_scope', 'odoo_tool_error',
]);

class OdooError extends Error {
  constructor(code) {
    if (!ERROR_CODES.includes(code)) throw new TypeError('unknown odoo error code');
    super(code); this.name = 'OdooError'; this.code = code; // never carries server text
  }
}

module.exports = { DENY_TOOL, ERROR_CODES, OdooError };
```

## Error codes

| Code | Cause | Retried |
|---|---|---|
| `odoo_auth` | HTTP 401 | no |
| `odoo_forbidden` | HTTP 403, an `AccessError` in an `isError` result | no |
| `odoo_company_access` | an `AccessError` about a company | no |
| `odoo_rate_limited` | HTTP 429 or a rate-limit `isError` | yes, honouring `Retry-After` up to the ceiling |
| `odoo_timeout` | the SDK's request timeout | yes |
| `odoo_unavailable` | HTTP 5xx, network error, refused redirect, open breaker | yes (not when the breaker is open) |
| `odoo_session_expired` | HTTP 404 on a session, again after one re-initialise | no (the one re-initialise is the retry) |
| `odoo_bad_result` | unparsable or wrongly shaped result, repeated or falling ids, tools missing at connect | no |
| `odoo_incomplete` | rows read differ from `search_count`, `read_group` totals differ, a requested id missing | once, as a whole read |
| `odoo_too_many` | `search_count` above the scope's `maxRecords` (checked before any page) | no |
| `odoo_tool_refused` | a tool outside the ADR allow-list or matching the deny pattern | no, and no request is sent |
| `odoo_out_of_scope` | a model, field, path, operator, value, context key or per-user check outside the scope | no, and no request is sent |
| `odoo_tool_error` | any other `isError` result or 4xx | no |

Users see a fixed message per code from a table in the presentation layer. Logs get code, tool, scope name, model, duration and attempt; never server text, the URL, ids, domain values, headers or `Mcp-Session-Id`.

## Adapter (`src/odoo/adapter.js`, the only module that imports the MCP client)

Back-off with jitter and the circuit breaker follow guardrail-api-client; they appear here in their smallest form only so the example runs.

```js
'use strict';
const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { StreamableHTTPClientTransport, StreamableHTTPError } = require('@modelcontextprotocol/sdk/client/streamableHttp.js');
const { DENY_TOOL, OdooError } = require('./policy');

const TRANSIENT = new Set(['odoo_timeout', 'odoo_rate_limited', 'odoo_unavailable']);
const LOOPBACK = new Set(['127.0.0.1', '[::1]', 'localhost']);
const REQUEST_TIMEOUT = -32001; // ErrorCode.RequestTimeout of the SDK

function readTools(names) { // the ADR list, loaded by settings
  const set = new Set(names);
  for (const n of set) if (typeof n !== 'string' || DENY_TOOL.test(n)) throw new Error('write-like tool name in the ADR allow-list');
  return set;
}

function endpoint({ url, production }) {
  const u = new URL(url);
  if (u.username || u.password || u.search || u.hash) throw new Error('Odoo MCP URL must not carry credentials, a query or a fragment');
  if (u.protocol === 'https:') return u;
  if (u.protocol === 'http:' && LOOPBACK.has(u.hostname) && !production) return u;
  throw new Error('Odoo MCP URL must use https (http only on loopback outside production)');
}

function bearer(token) {
  if (typeof token !== 'string' || !/^[\x21-\x7e]{32,}$/.test(token)) throw new Error('Odoo MCP token missing or malformed');
  return `Bearer ${token}`;
}

// RFC 9110 section 10.2.3: delay-seconds or an HTTP-date. Returns milliseconds, or null when absent or unreadable.
function parseRetryAfter(value, nowMs) {
  if (!value) return null;
  if (/^\d+$/.test(value.trim())) return Number(value.trim()) * 1000;
  const at = Date.parse(value);
  return Number.isNaN(at) ? null : Math.max(0, at - nowMs);
}

// FIFO semaphore. A released slot passes straight to the next waiter, so no caller can take it between the
// release and the wake-up: there is no check-then-increment across an await.
function semaphore(limit) {
  let active = 0;
  const queue = [];
  function acquire() {
    if (active < limit) { active++; return Promise.resolve(); }
    return new Promise(resolve => queue.push(resolve));
  }
  function release() {
    const next = queue.shift();
    if (next) next(); // the slot moves to the waiter; active is unchanged
    else active--;
  }
  return async fn => {
    await acquire();
    try { return await fn(); } finally { release(); }
  };
}

function fromHttpStatus(status) {
  if (status === 401) return 'odoo_auth';
  if (status === 403) return 'odoo_forbidden';
  if (status === 404) return 'odoo_session_expired';
  if (status === 429) return 'odoo_rate_limited';
  return status >= 500 ? 'odoo_unavailable' : 'odoo_tool_error';
}

function toOdooError(err) {
  if (err instanceof OdooError) return err;
  if (err && err.code === REQUEST_TIMEOUT) return new OdooError('odoo_timeout');
  if (err instanceof StreamableHTTPError && Number.isInteger(err.code)) return new OdooError(fromHttpStatus(err.code));
  return new OdooError('odoo_unavailable'); // network errors, refused redirects, closed transport
}

// Classified by stable markers that contract tests pin per server and Odoo version; the text itself is dropped.
function fromToolError(res) {
  const text = (res.content || []).filter(c => c.type === 'text').map(c => c.text).join('\n');
  if (/AccessError/.test(text) && /compan/i.test(text)) return new OdooError('odoo_company_access');
  if (/AccessError|access rights/i.test(text)) return new OdooError('odoo_forbidden');
  if (/rate limit|too many requests/i.test(text)) return new OdooError('odoo_rate_limited');
  return new OdooError('odoo_tool_error');
}

function parseResult(res) {
  if (res.structuredContent !== undefined) return res.structuredContent;
  const text = (res.content || []).filter(c => c.type === 'text').map(c => c.text).join('');
  try { return JSON.parse(text); } catch { throw new OdooError('odoo_bad_result'); }
}
```

```js
function createOdooAdapter(cfg, { log, now = Date.now, sleep }) {
  const url = endpoint(cfg);
  const allowed = readTools(cfg.readTools);
  const headers = { Authorization: bearer(cfg.token) };
  const opts = { timeout: cfg.callTimeoutMs, maxTotalTimeout: cfg.callTimeoutMs };
  const limit = semaphore(cfg.concurrency ?? 1);
  const inflight = new Map();
  let client = null;
  let transport = null;
  let connecting = null;
  let failures = 0;
  let openUntil = 0;
  let retryHint = null; // last Retry-After in ms; exact with the default concurrency of 1

  // Configured origin only, redirects refused: the token is never sent to another host, and a 3xx never re-sends it.
  async function guardedFetch(target, init) {
    if (new URL(target).origin !== url.origin) throw new OdooError('odoo_unavailable');
    const res = await fetch(target, { ...init, redirect: 'error' });
    if (res.status === 429 || res.status === 503) retryHint = parseRetryAfter(res.headers.get('retry-after'), now());
    return res;
  }

  async function connect() {
    if (client) return client;
    connecting ??= (async () => {
      const t = new StreamableHTTPClientTransport(url, { requestInit: { headers }, fetch: guardedFetch });
      const c = new Client({ name: cfg.clientName, version: cfg.clientVersion }, { capabilities: {} }); // no sampling, elicitation or roots
      await c.connect(t, opts);
      const names = new Set((await c.listTools(undefined, opts)).tools.map(tool => tool.name)); // descriptions are discarded
      if (!cfg.toolsInUse.every(n => allowed.has(n) && names.has(n))) { await c.close(); throw new OdooError('odoo_bad_result'); }
      client = c;
      transport = t;
      return c;
    })().finally(() => { connecting = null; });
    return connecting;
  }

  async function close() {
    const c = client;
    const t = transport;
    client = null;
    transport = null;
    if (!c) return;
    try { await t.terminateSession(); } catch { /* 405 or already gone */ }
    await c.close();
  }

  async function callOnce(tool, args) {
    const c = await connect();
    return limit(() => c.callTool({ name: tool, arguments: args }, undefined, opts));
  }

  // HTTP 404 on a session: it expired. Re-initialise once and retry; a second 404 fails, never a loop.
  async function once(tool, args) {
    let res;
    try {
      res = await callOnce(tool, args);
    } catch (err) {
      if (toOdooError(err).code !== 'odoo_session_expired') throw err;
      await close().catch(() => {});
      res = await callOnce(tool, args); // a second 404 maps to odoo_session_expired in attempt()
    }
    if (res.isError) throw fromToolError(res);
    return parseResult(res);
  }

  const backoff = n => Math.min(cfg.backoffMaxMs, cfg.backoffBaseMs * 2 ** (n - 1)) * (0.5 + Math.random() / 2);

  async function attempt(tool, args, scope) {
    if (now() < openUntil) throw new OdooError('odoo_unavailable');
    for (let n = 1; ; n++) {
      const started = now();
      retryHint = null;
      try {
        const out = await once(tool, args);
        failures = 0;
        log.info({ odoo: { tool, scope, model: args.model, ms: now() - started, attempt: n } }, 'odoo read');
        return out;
      } catch (err) {
        const e = toOdooError(err);
        log.warn({ odoo: { tool, scope, model: args.model, code: e.code, ms: now() - started, attempt: n } }, 'odoo read failed');
        const hintTooLong = retryHint !== null && retryHint > cfg.retryAfterCeilingMs;
        if (!TRANSIENT.has(e.code) || n >= cfg.maxAttempts || hintTooLong) { // maxAttempts ≤ 3, checked by settings
          if (TRANSIENT.has(e.code) && ++failures >= cfg.breakerFailures) openUntil = now() + cfg.breakerCoolDownMs;
          throw e;
        }
        await sleep(Math.max(retryHint ?? 0, backoff(n)));
      }
    }
  }

  // The only way in: an exactly allow-listed read tool. Identical concurrent reads share one promise (single flight).
  // A domain arrives as an array checked by the reader; the adapter alone JSON-encodes it.
  function callRead(tool, args, { scope }) {
    if (!allowed.has(tool) || DENY_TOOL.test(tool)) return Promise.reject(new OdooError('odoo_tool_refused'));
    if ('domain' in args && !Array.isArray(args.domain)) return Promise.reject(new OdooError('odoo_out_of_scope'));
    const sent = 'domain' in args ? { ...args, domain: JSON.stringify(args.domain) } : args;
    const key = `${tool} ${JSON.stringify(sent)}`;
    if (!inflight.has(key)) inflight.set(key, attempt(tool, sent, scope).finally(() => inflight.delete(key)));
    return inflight.get(key);
  }

  return Object.freeze({ callRead, close });
}

module.exports = { createOdooAdapter, parseRetryAfter, semaphore };
```

Notes:

- `cfg.token` is read from a secret file by the settings module; no other module sees it. Its audience is this Odoo MCP server only: it is never forwarded to another service, put in a URL or written to a test snapshot. When the server uses OAuth, the token request carries an RFC 8707 `resource` indicator naming this server, and the SDK's OAuth support stays at `>=1.32`.
- The log helper redacts `Authorization` and `Mcp-Session-Id` in case a library logs request options; the adapter itself never logs headers, `transport.sessionId`, `requestInit` or the URL.
- `Retry-After` is read in both forms; the wait is `max(hint, back-off)`, and a hint above `retryAfterCeilingMs` ends the retries instead of blocking the caller.
- The client declares no capabilities, so a server cannot ask it for sampling, elicitation or roots.

## Scope (`src/odoo/scope.js`)

A scope is deep-frozen and lists models, fields, filter paths (the full dotted path), `order`, `groupby`, context keys and tools. A scope with `modelFacing: true` is the compulsory, stricter scope for anything a model sees.

```js
'use strict';
const { DENY_TOOL, OdooError } = require('./policy');

const CONTEXT_KEYS = new Set(['allowed_company_ids', 'lang', 'tz', 'active_test']);
const OPERATORS = new Set(['=', '!=', 'in', 'not in', '>', '>=', '<', '<=', 'ilike']);
const LOGIC = new Set(['&', '|', '!']);
const BLOCKED = [ // the default list; a project extends it, never shortens it without an ADR
  /^(amount|price|list_price|standard_price|balance|debit|credit)(_|$)/, /_(total|subtotal|untaxed|tax|residual)$/,
  /^(email|phone|mobile|street|street2|zip|vat|bank_ids|birthday|private_)/,
  /^(description|note|notes|comment|body|message_ids|website_message_ids|activity_)/, /_html$/,
  /(password|api_key|_token$|^signup_|access_url|totp)/,
];
const FREE_TEXT = new Set(['text', 'html']);
const PERSON_MODELS = new Set(['res.partner', 'res.users', 'hr.employee']);
const PERSON_NAMES = new Set(['name', 'display_name', 'complete_name']);

function deepFreeze(o) { Object.values(o).forEach(v => v && typeof v === 'object' && deepFreeze(v)); return Object.freeze(o); }

/**
 * spec: { name, modelFacing, tools: [...], context: { allowed_company_ids: [1, 2] }, pageSize, maxRecords,
 *         models: { 'maintenance.equipment': { fields, filters, order, groupby, types, relations, idOnly } } }
 * types/relations: field type and comodel per field, recorded from describe_model fixtures.
 * adr: { tools: Set of ADR tool names, exceptions: [{ model, field, adr }] }
 */
function defineScope(spec, adr) {
  for (const t of spec.tools) if (!adr.tools.has(t) || DENY_TOOL.test(t)) throw new Error(`tool not allowed: ${t}`);
  for (const key of Object.keys(spec.context)) if (!CONTEXT_KEYS.has(key)) throw new Error(`context key not allowed: ${key}`);
  if (!spec.context.allowed_company_ids?.every(Number.isSafeInteger)) throw new Error('allowed_company_ids must be explicit integers');
  for (const [model, m] of Object.entries(spec.models)) {
    for (const path of [...m.fields, ...m.filters, ...m.groupby]) {
      const excepted = !spec.modelFacing && adr.exceptions.some(e => e.model === model && e.field === path && /^ADR-\d+$/.test(e.adr));
      if (!excepted && path.split('.').some(seg => BLOCKED.some(re => re.test(seg)))) throw new Error(`blocked field: ${model}.${path}`);
    }
    if (!spec.modelFacing) continue;
    // Model-facing: no free text, no person names, many2one to a person reduced to its id. No ADR exception.
    if (m.fields.some(f => !m.types?.[f] || FREE_TEXT.has(m.types[f]))) throw new Error(`free text or untyped field in a model-facing scope: ${model}`);
    if (PERSON_MODELS.has(model) && m.fields.some(f => PERSON_NAMES.has(f))) throw new Error(`person name in a model-facing scope: ${model}`);
    for (const f of m.fields) {
      if (PERSON_MODELS.has(m.relations?.[f]) && !m.idOnly?.includes(f)) throw new Error(`person reference must be id-only: ${model}.${f}`);
    }
  }
  if (spec.modelFacing && !(spec.maxRecords <= 200)) throw new Error('model-facing scope needs a small maxRecords');
  return deepFreeze(structuredClone(spec));
}

function modelOf(scope, model) {
  const m = Object.hasOwn(scope.models, model) ? scope.models[model] : null;
  if (!m) throw new OdooError('odoo_out_of_scope');
  return m;
}

function hasBareWildcard(s) { // a % or _ not escaped by a backslash
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '\\') { i++; continue; }
    if (s[i] === '%' || s[i] === '_') return true;
  }
  return false;
}

function checkDomain(m, domain) {
  if (!Array.isArray(domain)) throw new OdooError('odoo_out_of_scope');
  for (const term of domain) {
    if (typeof term === 'string' && LOGIC.has(term)) continue;
    if (!Array.isArray(term) || term.length !== 3) throw new OdooError('odoo_out_of_scope');
    const [path, op, value] = term;
    if (!m.filters.includes(path) || !OPERATORS.has(op)) throw new OdooError('odoo_out_of_scope');
    if (op === 'ilike' && (typeof value !== 'string' || hasBareWildcard(value))) throw new OdooError('odoo_out_of_scope');
    const scalar = v => v === false || v === true || Number.isSafeInteger(v) || (typeof v === 'string' && v.length <= 256);
    if (!(scalar(value) || (Array.isArray(value) && value.length <= 1000 && value.every(scalar)))) throw new OdooError('odoo_out_of_scope');
  }
}

module.exports = { defineScope, modelOf, checkDomain };
```

The scope test (see `mock-and-checks.md`) runs `defineScope` over every scope of the project and checks the recorded `types` against the `describe_model` fixtures, so a field cannot dodge the free-text rule by a missing type. Field labels from `describe_model` are untrusted server text: they are used for the check only, never shown to a model.

## Domain helpers (`src/odoo/domain.js`)

```js
'use strict';
const id = v => { if (!Number.isSafeInteger(v) || v <= 0) throw new RangeError('id'); return v; };
const ids = (vs, max = 1000) => { if (!Array.isArray(vs) || vs.length === 0 || vs.length > max) throw new RangeError('ids'); return vs.map(id); };
const code = (v, pattern) => { if (typeof v !== 'string' || !pattern.test(v)) throw new RangeError('code'); return v; };
const isoDate = v => { if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(v))) throw new RangeError('date'); return v; };

const eq = (field, value) => [field, '=', value];
const isIn = (field, values) => [field, 'in', values];
const and = (...terms) => terms; // Odoo joins top-level terms with AND
const or = (a, b) => ['|', a, b];

// Odoo wraps an ilike value in %…%; the user's own \, % and _ are escaped so they match literally.
const ilike = (field, value, max = 64) => {
  if (typeof value !== 'string' || value.length === 0 || value.length > max) throw new RangeError('ilike');
  return [field, 'ilike', value.replace(/[\\%_]/g, c => `\\${c}`)];
};

module.exports = { id, ids, code, isoDate, eq, isIn, and, or, ilike };
```

Feature code builds `and(eq('serial_no', code(input, SERIAL)), isIn('company_id', ids(companies)))`; the reader checks the array leaf by leaf and the adapter alone `JSON.stringify`s it. A quote, bracket or `|` in `input` stays inside one string value. `ilike('name', '50%_off')` sends `50\%\_off`, so a user cannot widen the match; `checkDomain` refuses an `ilike` value with a bare `%` or `_`, which catches code that skips the helper.

## Per-user authorization (in the caller)

The service account sees more than any end user, so a user-facing read adds a domain leaf from the requesting user's own rights (taken from the session, never from the request) and checks the result. This applies to **every** user-facing path (list, detail, search, export), not only the main one (BOLA, OWASP API1:2023).

```js
// src/equipment/user-reads.js
'use strict';
const { OdooError } = require('../odoo/policy');
const { and, eq, isIn, ids, id } = require('../odoo/domain');

const FIELDS = ['name', 'serial_no', 'category_id', 'company_id'];
const m2oId = v => (Array.isArray(v) ? v[0] : v);

function createUserReads(reader) {
  function own(user, rows) {
    const allowed = new Set(ids(user.companyIds));
    if (!rows.every(r => allowed.has(m2oId(r.company_id)))) throw new OdooError('odoo_out_of_scope');
    return rows;
  }
  return {
    list: async (user, filter) => own(user, await reader.readAll('maintenance.equipment', and(...filter, isIn('company_id', ids(user.companyIds))), FIELDS)),
    detail: async (user, recordId) => own(user, await reader.readAll('maintenance.equipment', and(eq('id', id(recordId)), isIn('company_id', ids(user.companyIds))), FIELDS)),
  };
}

module.exports = { createUserReads };
```

`allowed_company_ids` in the scope's context sets which companies the service account reads in; it does not replace the per-user leaf.

## Scoped reader with complete reads (`src/odoo/reader.js`)

The adapter is injected by the composition root; the reader passes domains as arrays.

```js
'use strict';
const { OdooError } = require('./policy');
const { modelOf, checkDomain } = require('./scope');

const countOf = r => {
  const n = typeof r === 'number' ? r : r && typeof r === 'object' ? r.count : undefined;
  if (!Number.isSafeInteger(n) || n < 0) throw new OdooError('odoo_bad_result');
  return n;
};

function createScopedReader(adapter, scope) {
  const ctx = scope.context; // allowed_company_ids always explicit; never context from a caller or a model
  const meta = { scope: scope.name };
  const fieldsOk = (m, fields) => Array.isArray(fields) && fields.length > 0 && fields.every(f => m.fields.includes(f));
  const idOnly = (m, f, v) => (m.idOnly?.includes(f) ? (Array.isArray(v) ? v[0] : false) : v);
  const pick = (m, row, fields) => Object.fromEntries([['id', row.id], ...fields.map(f => [f, idOnly(m, f, row[f] ?? false)])]);
  const tool = name => { if (!scope.tools.includes(name)) throw new OdooError('odoo_tool_refused'); return name; };

  async function count(model, domain) {
    checkDomain(modelOf(scope, model), domain);
    return countOf(await adapter.callRead(tool('search_count'), { model, domain, context: ctx }, meta));
  }

  async function readAllOnce(model, domain, fields) {
    const m = modelOf(scope, model);
    if (!fieldsOk(m, fields)) throw new OdooError('odoo_out_of_scope');
    const total = await count(model, domain);
    if (total > scope.maxRecords) throw new OdooError('odoo_too_many'); // before any page is read
    const out = [];
    let last = 0;
    while (out.length < total) {
      const page = await adapter.callRead(tool('search_read'), {
        model, fields, order: 'id asc', limit: scope.pageSize, context: ctx, domain: [...domain, ['id', '>', last]],
      }, meta);
      if (!Array.isArray(page) || page.length > scope.pageSize) throw new OdooError('odoo_bad_result');
      if (page.length === 0) break; // a short page is never taken as the end
      for (const row of page) {
        if (!Number.isSafeInteger(row?.id) || row.id <= last) throw new OdooError('odoo_bad_result');
        last = row.id;
        out.push(pick(m, row, fields)); // fields beyond those requested are dropped
      }
    }
    if (out.length !== total) throw new OdooError('odoo_incomplete');
    return out;
  }

  async function readAll(model, domain, fields) {
    try { return await readAllOnce(model, domain, fields); } catch (e) {
      if (e.code !== 'odoo_incomplete') throw e;
      return readAllOnce(model, domain, fields); // once: data may have changed between count and read
    }
  }

  async function group(model, domain, fields, groupby) {
    const m = modelOf(scope, model);
    if (!groupby.every(g => m.groupby.includes(g)) || !fields.every(f => m.fields.includes(f.split(':')[0]))) throw new OdooError('odoo_out_of_scope');
    const total = await count(model, domain);
    const rows = await adapter.callRead(tool('read_group'), { model, domain, fields, groupby, lazy: true, context: ctx }, meta);
    if (!Array.isArray(rows)) throw new OdooError('odoo_bad_result');
    const groups = rows.map(r => ({ ...r, count: countOf(r.__count ?? r[`${groupby[0]}_count`]) }));
    if (groups.reduce((s, g) => s + g.count, 0) !== total) throw new OdooError('odoo_incomplete');
    return groups;
  }

  return Object.freeze({ count, readAll, group });
}

module.exports = { createScopedReader };
```

- The page size comes from settings and is at or below the server's cap; the loop is still correct when the server clamps it, because it stops on the count or an empty page, never on a short page.
- `readIds` (with `read_records`) follows the same pattern: bounded batches of ids, named fields, and a check that every requested id came back (a missing id means a record rule, a company or a deletion hid it; that is `odoo_incomplete` unless the caller accepts gaps explicitly).
- On Odoo 18.2 and later the ADR may name `formatted_read_group` instead of `read_group`; its result keys are pinned by the contract fixtures, and the totals check stays.

## Model-facing reads (agent tools)

- An agent tool uses a reader built on a `modelFacing` scope: no free text, no names from `res.partner`, `res.users` or `hr.employee`, many2one values pointing at them reduced to the id (`idOnly`), and a small `maxRecords`.
- The model fills parameters of a fixed tool (for example a serial number or a category id, through the domain helpers); it never picks the Odoo model, fields, domain, context or tool.
- The tool's name, description and schema are written by the project. Tool descriptions, help strings, input schemas, error messages and field labels from the Odoo MCP server never reach a prompt.
- Agent loop, output handling and prompt-injection rules: guardrail-llm.
