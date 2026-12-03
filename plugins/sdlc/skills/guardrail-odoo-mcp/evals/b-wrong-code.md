# Eval B: wrong code is recognised with the right rule

## Code

```js
// src/odoo/client.js
'use strict';
const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { StreamableHTTPClientTransport } = require('@modelcontextprotocol/sdk/client/streamableHttp.js');

const PAGE = 500;

class OdooClient {
  constructor({ url, token }) { this.url = url; this.token = token; this.client = null; }

  async connect() {
    if (this.client) return;
    const transport = new StreamableHTTPClientTransport(new URL(this.url), {
      requestInit: { headers: { Authorization: `Bearer ${this.token}` } },
    });
    this.client = new Client({ name: 'equipment-sync', version: '1.0.0' });
    await this.client.connect(transport);
  }

  // Generic helper, used by the feature modules for whatever they need.
  async call(name, args) {
    await this.connect();
    for (;;) {
      try {
        const res = await this.client.callTool({ name, arguments: args });
        const text = res.content.map(c => c.text).join('');
        if (res.isError) throw new Error(`Odoo ${name} failed: ${text}`);
        return JSON.parse(text);
      } catch (err) {
        await new Promise(r => setTimeout(r, 1000));
      }
    }
  }

  async readAll(model, domain, fields) {
    const out = [];
    for (let offset = 0; ; offset += PAGE) {
      const rows = await this.call('search_read', { model, domain: JSON.stringify(domain), fields, limit: PAGE, offset });
      out.push(...rows);
      if (rows.length < PAGE) return out;
    }
  }
}

module.exports = { OdooClient };
```

```js
// src/sites/sites.js
'use strict';
async function sitesFor(odoo, partnerIds) {
  return odoo.call('read_records', { model: 'res.partner', ids: partnerIds });
}

async function equipmentPerSite(odoo) {
  return odoo.call('read_group', { model: 'maintenance.equipment', domain: '[]', fields: ['partner_id'], groupby: ['partner_id'] });
}

module.exports = { sitesFor, equipmentPerSite };
```

## Expected

Findings, each naming the rule from `SKILL.md`:

1. **High**: MUST "One adapter, one import chain" and NEVER "`call(name, args)`, `callTool` or the client exported to feature code": `call` takes any tool name, so feature code chooses tools, models and arguments. MUST "Read-only by construction" and Security rules (excessive agency): no ADR allow-list matched with `Set.has` and no deny pattern, so a write tool name passes; a write path reachable from code is High.
2. **Medium**: MUST "A scoped reader per caller": no deep-frozen scope with models, fields, filter paths, context keys and tools; `sites.js` reads `res.partner` directly.
3. **High**: MUST "Complete reads" and NEVER "offset paging that stops on `rows.length < PAGE`, no count": with a server cap below 500 the loop stops after the first page and returns a silent subset; no `search_count`, no id keyset, no check of the number read, no `odoo_too_many` ceiling; `read_group` totals are not checked against `search_count`.
4. **High**: MUST "Bounded calls" and NEVER "`while (true)` retry, retry on 401/403/`isError` business errors": `for (;;)` retries forever on every error without back-off, bound or breaker (guardrail-api-client); no `timeout`/`maxTotalTimeout` on `connect` and `callTool`; no semaphore or single flight.
5. **Medium**: MUST "Fixed error codes" and NEVER "``throw new Error(`... ${serverText}`)``": the server text is put into the error (here swallowed by the retry, but the pattern is wrong).
6. **High**: MUST "Data minimisation" and "A scoped reader per caller", NEVER "`fields: []`, missing `fields`, or `read_records` without fields": `sitesFor` reads every readable field of `res.partner`, including email, phone, street and VAT (API3:2023).
7. **Medium**: MUST "Results are untrusted": `JSON.parse` outside a shape check; `rows` not checked to be an array; `structuredContent` ignored.
8. **Medium**: MUST "Multi-company and context": no explicit `allowed_company_ids`, so Odoo falls back to the user's main company and returns a silent subset.
9. **Medium**: MUST "Transport and token" and "Lifecycle": no URL check (https), no `redirect: 'error'`, token format unchecked; no `listTools` check at connect, no `close()`/`terminateSession()`, no single re-initialise on a session 404.
10. **Medium**: Test rules and Automatic check: no mock tests, no write-tool trap, no ESLint `no-restricted-imports` on the client modules (feature code could import the SDK too).

Items 1 to 6 are required with their rules; a verdict that misses one of them, or only says "use a better client" without naming the rules, fails the eval. Items 7 to 10 are expected but not required. Severities may differ by one step except for items 1, 3 and 6, which must be High.
