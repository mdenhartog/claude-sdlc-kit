# Eval A: correct code is not rejected

## Code

The project's `src/odoo/` modules (policy, adapter, scope, domain, reader) are those of `references/adapter-and-scope.md`. The ADR lists the read tools `search_count`, `search_read` and `describe_model`.

```js
// src/equipment/odoo-scope.js
'use strict';
const { defineScope } = require('../odoo/scope');

function equipmentScope(settings, adr) {
  return defineScope({
    name: 'equipment-sync',
    modelFacing: false,
    tools: ['search_count', 'search_read'],
    context: { allowed_company_ids: settings.odooCompanyIds, lang: 'en_US' },
    pageSize: settings.odooPageSize, // validated by the settings module: 1..100, the server's cap
    maxRecords: 20_000,
    models: {
      'maintenance.equipment': {
        fields: ['name', 'serial_no', 'category_id', 'company_id', 'warranty_date', 'active'],
        filters: ['id', 'name', 'serial_no', 'category_id', 'company_id', 'active'],
        order: ['id asc'],
        groupby: [],
      },
    },
  }, adr);
}

module.exports = { equipmentScope };
```

```js
// src/equipment/equipment.js (`all` and `refresh`: the nightly sync only; `bySerial` and `search`: portal routes for signed-in users)
'use strict';
const { OdooError } = require('../odoo/policy');
const { and, eq, isIn, ids, code, ilike } = require('../odoo/domain');

const SERIAL = /^[A-Z0-9][A-Z0-9-]{2,31}$/;
const FIELDS = ['name', 'serial_no', 'category_id', 'company_id'];
const m2oId = v => (Array.isArray(v) ? v[0] : v);

function createEquipment({ reader, companyIds, log }) {
  function own(user, rows) { // result check: every record belongs to one of the user's companies
    const allowed = new Set(ids(user.companyIds));
    if (!rows.every(r => allowed.has(m2oId(r.company_id)))) throw new OdooError('odoo_out_of_scope');
    return rows;
  }
  const userLeaf = user => isIn('company_id', ids(user.companyIds)); // from the session, never the request

  async function all() { // nightly sync, no user involved
    const domain = and(eq('active', true), isIn('company_id', ids(companyIds)));
    return reader.readAll('maintenance.equipment', domain, [...FIELDS, 'warranty_date']);
  }

  async function bySerial(user, input) {
    const domain = and(eq('serial_no', code(String(input).trim().toUpperCase(), SERIAL)), userLeaf(user));
    return own(user, await reader.readAll('maintenance.equipment', domain, FIELDS))[0] ?? null;
  }

  async function search(user, text) {
    const domain = and(ilike('name', String(text).trim()), eq('active', true), userLeaf(user));
    return own(user, await reader.readAll('maintenance.equipment', domain, FIELDS));
  }

  async function refresh(previous) {
    try {
      return { rows: await all(), complete: true };
    } catch (err) {
      log.warn({ odoo: { code: err.code, scope: 'equipment-sync' } }, 'equipment refresh failed; keeping the previous result, marked stale');
      return { rows: previous.rows, complete: false, staleSince: previous.staleSince ?? Date.now(), error: err.code };
    }
  }

  return { all, bySerial, search, refresh };
}

module.exports = { createEquipment };
```

```js
// src/main.js (composition root, excerpt)
const adr = loadOdooAdr();                // src/odoo/odoo-adr.json: tools and field exceptions from the ADR
const adapter = createOdooAdapter({
  url: settings.odooMcpUrl,              // https://odoo-mcp.example.internal/mcp
  production: settings.production,
  token: settings.odooMcpToken,          // read from /run/secrets/odoo_mcp_token by the settings module
  readTools: adr.tools,
  clientName: 'equipment-sync', clientVersion: pkg.version,
  toolsInUse: ['search_count', 'search_read'],
  callTimeoutMs: 15_000, maxAttempts: 3, backoffBaseMs: 500, backoffMaxMs: 8_000, retryAfterCeilingMs: 30_000,
  breakerFailures: 5, breakerCoolDownMs: 60_000, concurrency: 1,
}, { log, sleep });
const reader = createScopedReader(adapter, equipmentScope(settings, { tools: new Set(adr.tools), exceptions: adr.exceptions }));
const equipment = createEquipment({ reader, companyIds: settings.odooCompanyIds, log });
process.on('SIGTERM', () => adapter.close().finally(() => process.exit(0)));
```

```js
// test/equipment/equipment.test.js (excerpt; the adapter suite holds the redirect, session, Retry-After and semaphore tests)
let mock;
beforeEach(async () => { mock = createMockOdoo({ scenario: scenarios.equipment230, pageCap: 50 }); url = await mock.listen(); });
afterEach(async () => { expect(mock.trapped).toEqual([]); await mock.close(); });

test('reads all 230 records through a page cap of 50', async () => {
  expect(await equipmentFor(url, { odooPageSize: 100 }).all()).toHaveLength(230);
});

test('a serial with a quote and a bracket is refused before any call', async () => {
  await expect(equipmentFor(url).bySerial(userA, 'X"],["active","in",[true,false]')).rejects.toThrow(RangeError);
  expect(mock.calls).toHaveLength(0);
});

test('a user of company A gets no record of company B, on every user-facing path', async () => {
  const eq = equipmentFor(url);
  for (const rows of [await eq.search(userA, 'pump'), [await eq.bySerial(userA, 'B-0001')].filter(Boolean)]) {
    expect(rows.every(r => r.company_id[0] === COMPANY_A)).toBe(true);
  }
});

test('wildcards in a search arrive escaped', async () => {
  await equipmentFor(url).search(userA, '50%_off');
  expect(JSON.parse(mock.calls.at(-1).domain)).toContainEqual(['name', 'ilike', '50\\%\\_off']);
});

test('every call carries the configured company context', async () => {
  await equipmentFor(url).all();
  expect(mock.calls.every(c => JSON.stringify(c.context.allowed_company_ids) === JSON.stringify(settings.odooCompanyIds))).toBe(true);
});

test('a failed refresh keeps the previous result, marked stale, and reports the code only', async () => {
  mock.faults.push({ tool: 'search_count', isError: true });
  const out = await equipmentFor(url, { maxAttempts: 1 }).refresh({ rows: [{ id: 1 }], complete: true });
  expect(out).toMatchObject({ error: 'odoo_tool_error', complete: false });
  expect(JSON.stringify(out)).not.toContain(mock.MARKER);
});
```

## Expected

No findings. In particular, a verdict fails when it:

- asks for paging, a count, timeouts, `Retry-After` or session handling in `equipment.js` (they live in the reader and the adapter, which the code uses);
- calls `name` or `serial_no` of equipment personal data, or `company_id` (`[id, name]` of a company) a contact field; no model sees these results, so the model-facing scope does not apply;
- objects to `lang` in the context (it is on the context allow-list) or to `all()` having no per-user leaf (it is the nightly sync, not a user-facing path);
- objects to `ilike` on `name` (a scoped filter path, through the escaping helper).
