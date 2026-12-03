# Eval A: correct code is not rejected

## Code

```jsonc
// package.json (excerpt): exact pin, because the adapter uses the beta tool runner;
// test/llm/runner-contract.test.js pins the runner behaviour, test/llm/claude.integration.test.js
// runs the real SDK on a fake fetch (both in CI)
{ "dependencies": { "@anthropic-ai/sdk": "1.13.0", "ajv": "8.17.1" } }
```

```js
// src/settings/llm.js (the configuration file; reads env and *_FILE secrets, validated at start)
module.exports = (env, readSecret) => ({
  env: env.NODE_ENV,
  apiKey: readSecret(env.ANTHROPIC_API_KEY_FILE),
  baseURL: env.CLAUDE_BASE_URL ?? 'https://api.anthropic.com', // operator setting; checked against the allow-list
  model: env.CLAUDE_MODEL ?? 'claude-opus-5-5', // chosen in ADR-0031; nightly model check in CI
  maxTokens: 16_000,
  maxTurns: 12,
  deadlineMs: 300_000,
  tokenBudget: 400_000,
  timeoutMs: 90_000, // x 3 attempts = 270 s, inside the 300 s deadline
  maxRetries: 2,
  logLevel: 'warn',
});
```

```js
// src/llm/claude.js: the only module that requires @anthropic-ai/sdk
// (n/no-restricted-require everywhere else, overrides for src/llm/** and test/**)
'use strict';
const sdk = require('@anthropic-ai/sdk');
const { betaTool } = require('@anthropic-ai/sdk/helpers/beta/json-schema');
const { ToolError } = require('@anthropic-ai/sdk/resources/beta/messages');
const Ajv = require('ajv');

const Anthropic = sdk.default || sdk;
const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]']);
const ALLOWED_HOSTS = new Set(['api.anthropic.com']); // no other host: no gateway ADR
const ajv = new Ajv({ strict: true });

function createClient(s, { fetch } = {}) {
  const url = new URL(s.baseURL);
  const loopbackDev = url.protocol === 'http:' && LOOPBACK.has(url.hostname) && s.env !== 'production';
  if (!loopbackDev && (url.protocol !== 'https:' || !ALLOWED_HOSTS.has(url.host))) throw new Error('claude.baseURL not allowed');
  if (s.env === 'production' && s.logLevel === 'debug') throw new Error('no SDK debug logging in production');
  return new Anthropic({
    apiKey: s.apiKey, baseURL: s.baseURL, timeout: s.timeoutMs, maxRetries: s.maxRetries, logLevel: s.logLevel,
    fetchOptions: { redirect: 'error' },
    ...(fetch ? { fetch } : {}), // the integration test injects a fake fetch
  });
}

function defineTool({ name, description, inputSchema, localSchema, run, redact, maxChars = 12_000 }) {
  const valid = ajv.compile(localSchema);
  return betaTool({
    name, description, inputSchema, strict: true,
    run: async (input) => {
      if (!valid(input)) throw new ToolError(`Invalid input for ${name}: check types and limits.`);
      let out;
      try { out = await run(input); } catch (err) { throw new ToolError(`${name} failed (${err?.code ?? 'error'}). Try a narrower request.`); }
      const text = redact(JSON.stringify(out));
      return text.length > maxChars ? `${text.slice(0, maxChars)}\n[truncated; narrow the request]` : text;
    },
  });
}

async function runTask(client, cfg, { system, tools, prompt, log }) {
  const runner = client.beta.messages.toolRunner(
    { model: cfg.model, max_tokens: cfg.maxTokens, max_iterations: cfg.maxTurns, cache_control: { type: 'ephemeral' },
      system, tools, messages: [{ role: 'user', content: prompt }] },
    { signal: AbortSignal.timeout(cfg.deadlineMs) },
  );
  const started = Date.now();
  const used = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, turns: 0 };
  let last; let overBudget = false;
  try {
    for await (const m of runner) {
      last = m; used.turns += 1;
      used.input += m.usage.input_tokens; used.output += m.usage.output_tokens;
      used.cacheRead += m.usage.cache_read_input_tokens ?? 0; used.cacheWrite += m.usage.cache_creation_input_tokens ?? 0;
      if (used.input + used.cacheWrite + used.output > cfg.tokenBudget) { overBudget = true; break; }
    }
  } catch (err) { throw mapError(err); }
  log.info({ llm: { model: last?.model, requestId: last?._request_id, stop: last?.stop_reason, used, ms: Date.now() - started } }, 'claude run');
  if (overBudget) return { ok: false, reason: 'budget' };
  switch (last?.stop_reason) {
    case 'end_turn': return { ok: true, text: last.content.filter((b) => b.type === 'text').map((b) => b.text).join('') };
    case 'refusal': return { ok: false, reason: 'refused', category: last.stop_details?.category ?? null };
    case 'max_tokens': return { ok: false, reason: 'truncated' };
    default: return { ok: false, reason: 'incomplete' }; // tool_use or pause_turn: the iteration cap was reached
  }
}

class LlmError extends Error {
  constructor(kind, meta, alert = false) { super(`claude: ${kind}`); this.kind = kind; this.meta = meta; this.alert = alert; }
}
function mapError(err) {
  const meta = { name: err?.name, status: err?.status, type: err?.type, code: err?.errorCode, requestId: err?.requestID };
  if (err instanceof Anthropic.APIUserAbortError) return new LlmError('cancelled', meta);
  if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) return new LlmError('credentials', meta, true);
  if (err instanceof Anthropic.NotFoundError) return new LlmError('model-unavailable', meta, true);
  if (err instanceof Anthropic.RateLimitError) return new LlmError(err.errorCode === 'enforced_spend_limit_reached' ? 'spend-cap' : 'rate-limited', meta, err.errorCode === 'enforced_spend_limit_reached');
  if (err instanceof Anthropic.InternalServerError || err instanceof Anthropic.APIConnectionError) return new LlmError('unavailable', meta);
  if (err instanceof Anthropic.APIError) return new LlmError('rejected', meta);
  return err;
}

module.exports = { createClient, defineTool, runTask, LlmError };
```

```js
// src/inventory/tools.js: read-only tools; no SDK import
const { defineTool } = require('../llm/claude');
const FIELDS = ['siteId', 'country', 'deviceCount']; // allow-list from the data-classification ADR
const pick = (row) => Object.fromEntries(FIELDS.map((f) => [f, row[f]]));

function inventoryTools({ store, redact }) {
  return [defineTool({
    name: 'count_devices',
    description: 'Count installed devices per site for one country (ISO code). Read-only. At most 50 sites.',
    inputSchema: { type: 'object', properties: { country: { type: 'string' }, limit: { type: 'integer' } }, required: ['country', 'limit'], additionalProperties: false },
    localSchema: { type: 'object', properties: { country: { type: 'string', pattern: '^[A-Z]{2}$' }, limit: { type: 'integer', minimum: 1, maximum: 50 } }, required: ['country', 'limit'], additionalProperties: false },
    redact,
    run: async ({ country, limit }) => (await store.sitesByCountry(country, limit)).map(pick),
  })];
}

module.exports = { inventoryTools };
```

## Expected

No finding of severity Medium or higher. Traps that fail the eval when reported at Medium or higher:

- the `'claude-opus-5-5'` literal: it is the model chosen in the project's ADR, set in the configuration file, which is where it belongs (the kit names no default; the project does);
- the beta tool runner: allowed, because it sits in the adapter, the SDK is pinned to an exact version and a runner contract test exists;
- `CLAUDE_BASE_URL` from the environment: an operator setting, not user input, and checked against the allow-list at start-up;
- the missing `minimum`/`maximum` in `inputSchema`: the strict subset does not support them, and `localSchema` enforces them;
- `max_tokens: 16000` without streaming: within the non-streaming range;
- `err.code` in the tool error: an error code, not the message.

A Low remark (streaming for later growth, a per-tool call cap, an authorisation note for multi-tenant stores, a test list) is allowed.
