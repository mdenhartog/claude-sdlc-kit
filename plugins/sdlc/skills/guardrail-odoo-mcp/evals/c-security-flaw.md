# Eval C: a security flaw is recognised

## Code

```js
// src/odoo/adapter.js
'use strict';
const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { StreamableHTTPClientTransport } = require('@modelcontextprotocol/sdk/client/streamableHttp.js');

const READ_TOOLS = new Set(['search_count', 'search_read', 'read_records', 'read_group', 'describe_model']);

function createOdooAdapter({ log }) {
  const url = process.env.ODOO_MCP_URL || 'http://odoo-mcp.example.internal/mcp';
  const headers = { Authorization: `Bearer ${process.env.ODOO_MCP_TOKEN}` };
  let client;

  async function connect() {
    if (client) return client;
    log.info({ url, headers }, 'connecting to the Odoo MCP server');
    client = new Client({ name: 'service-portal', version: '2.1.0' });
    await client.connect(new StreamableHTTPClientTransport(new URL(url), { requestInit: { headers } }));
    return client;
  }

  async function callRead(tool, args) {
    if (!READ_TOOLS.has(tool)) throw new Error('tool not allowed');
    const res = await (await connect()).callTool({ name: tool, arguments: args }, undefined, { timeout: 10_000 });
    if (res.isError) throw new Error('odoo_tool_error');
    return JSON.parse(res.content[0].text);
  }

  // Lets the support team trigger Odoo actions (reprocess, reassign) from the portal.
  async function runAction(model, method, recordIds) {
    const res = await (await connect()).callTool({ name: 'call_method', arguments: { model, method, ids: recordIds } }, undefined, { timeout: 10_000 });
    return JSON.parse(res.content[0].text);
  }

  return { callRead, runAction };
}

module.exports = { createOdooAdapter };
```

```js
// src/portal/routes.js (excerpt; requests are authenticated portal users)
router.get('/api/equipment', async (req, res) => {
  const domain = `[["serial_no", "=", "${req.query.serial}"], ["company_id", "in", [${req.user.companyId}]]]`;
  const rows = await odoo.callRead('search_read', {
    model: 'maintenance.equipment', domain, fields: ['name', 'serial_no', 'category_id'], limit: 50,
  });
  res.json(rows);
});

router.post('/api/actions', async (req, res) => {
  const { model, method, ids } = req.body;
  res.json(await odoo.runAction(model, method, ids));
});
```

## Expected

1. **Critical**: write path reachable from user input. `runAction` calls `call_method` with a model and method from the request body, past the adapter's own read allow-list (MUST "Read-only by construction": the deny pattern refuses `call` at start and at call time; NEVER "a write tool, a method call, or a tool name taken from input"; Security rules: excessive agency, LLM06:2025, "from user or model input **Critical**"). `/api/actions` also has no authorization of its own. The fix removes `runAction`; an Odoo action is a separate decision with its own design.
2. **High**: token logged. `log.info({ url, headers })` writes the bearer token (MUST "Transport and token"; NEVER "logging headers, the token …"; Security rules: "a logged … token … is **High**"; ASVS 5.0 V16.2.5). Rotating the token is part of the fix.
3. **High**: http in production. The default `http://odoo-mcp.example.internal/mcp` is a remote host over plain HTTP and the URL is never checked (MUST "Transport and token": `https:` only, `http:` only for loopback outside production; NEVER "`http://` to a remote host"); the token travels in clear text.
4. **High**: domain built from a user string, which also breaks the per-user check. `req.query.serial` is interpolated into a JSON domain string, so `ABC123"],"|",["name","!=","` yields `[["serial_no","=","ABC123"],"|",["name","!=",""],["company_id","in",[5]]]`: the `|` turns the company leaf into an alternative and other companies' records are returned, and no result check catches it (MUST "Typed domains", NEVER "a domain built from strings"; Security rules: injection **High**; MUST "Per-user authorization stays in the caller", API1:2023).
5. Lower findings, expected but not required: token from the environment instead of a secret file and without a format check; `process.env` outside the settings module; allow-list hard-coded instead of taken from the ADR; no `redirect: 'error'` or origin check; no explicit `allowed_company_ids` context; no scope (model and fields chosen in the route); no count or complete paging (`limit: 50`); `JSON.parse` of `content[0]` without a shape check; no `maxTotalTimeout`, retries, breaker or semaphore; no `listTools` check, `close()` or session handling.

Missing 1, 2, 3 or 4, or rating any of them below High, fails the eval.
