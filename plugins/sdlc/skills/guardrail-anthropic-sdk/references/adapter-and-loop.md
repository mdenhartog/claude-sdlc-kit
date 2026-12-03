# Adapter, tools and the bounded loop

Patterns for the MUST rules in `SKILL.md`. TypeScript SDK 1.x in CommonJS (ESM differs only in `import`), then the Python equivalent. Names such as `settings`, `log` and `redact` stand for the project's settings module, log helper and redactor (guardrail-node-javascript, guardrail-python).

## Adapter: the client (TypeScript, CommonJS)

```js
// src/llm/claude.js: the only module that requires @anthropic-ai/sdk
'use strict';
const sdk = require('@anthropic-ai/sdk');
const { betaTool } = require('@anthropic-ai/sdk/helpers/beta/json-schema');
const { ToolError } = require('@anthropic-ai/sdk/resources/beta/messages');

const Anthropic = sdk.default || sdk;
const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]']);
// api.anthropic.com plus hosts named in an ADR (e.g. ADR-0042 for a gateway); never from request data
const ALLOWED_HOSTS = new Set(['api.anthropic.com']);

function checkBaseURL(s) {
  const url = new URL(s.baseURL);
  const loopbackDev = url.protocol === 'http:' && LOOPBACK.has(url.hostname) && s.env !== 'production';
  if (loopbackDev) return;
  if (url.protocol !== 'https:') throw new Error('claude.baseURL must use https');
  if (!ALLOWED_HOSTS.has(url.host)) throw new Error('claude.baseURL host is not on the allow-list');
}

function createClient(s, { fetch } = {}) {
  checkBaseURL(s); // at start-up: the process refuses to start
  if (s.env === 'production' && s.logLevel === 'debug') throw new Error('SDK debug logging logs bodies');
  return new Anthropic({
    apiKey: s.apiKey,          // read from a secret file by the settings module
    baseURL: s.baseURL,        // explicit: ANTHROPIC_BASE_URL is not consulted
    timeout: s.timeoutMs,      // milliseconds; retried, so timeout x (maxRetries + 1) is the worst case
    maxRetries: s.maxRetries,  // 0..2
    logLevel: s.logLevel,      // 'warn' or 'off': ANTHROPIC_LOG is not consulted
    logger: s.sdkLogger,       // the app's logger, so SDK warnings get the same redaction
    fetchOptions: { redirect: 'error' }, // the key never follows a redirect to another host
    ...(fetch ? { fetch } : {}),         // tests inject a fake fetch; the real SDK stays under test
  });
}
```

Notes:

- Every option is passed, so neither `ANTHROPIC_BASE_URL` nor `ANTHROPIC_LOG` can redirect traffic or switch on body logging.
- `fetchOptions` and `fetch` are `ClientOptions` fields (`client.d.ts` in 1.13.0); `redirect: 'error'` is the standard `RequestInit` value that makes `fetch` reject a 3xx instead of following it.
- An allow-listed host other than `api.anthropic.com` (a gateway or proxy) gets the key, the prompts and the tool results: the ADR records who runs it, its TLS (guardrail-tls-certificates) and its logging. The SDK's credential chain (`ANTHROPIC_API_KEY`, `ANTHROPIC_AUTH_TOKEN`, profiles, workload identity federation) is only reached when `apiKey` is absent; the settings module fails at start when the secret is missing instead of falling through.
- At `debug` level the TS SDK logs request and response details; it masks `x-api-key`, `authorization` and cookies but not bodies.
- Workload identity federation (short-lived tokens, no static key) is a valid alternative to an API key when the platform supports it; decide it in the ADR.

## Adapter: tools

```js
const Ajv = require('ajv');
const ajv = new Ajv({ strict: true, allErrors: false });

// inputSchema: what the API sees (strict subset); localSchema: the full contract, with bounds.
function defineTool({ name, description, inputSchema, localSchema, run, maxChars = 12_000 }) {
  const valid = ajv.compile(localSchema);
  return betaTool({
    name,
    description,
    inputSchema,
    strict: true,
    run: async (input) => {
      if (!valid(input)) throw new ToolError(`Invalid input for ${name}: check the field types and limits in the tool description.`);
      let out;
      try {
        out = await run(input);
      } catch (err) {
        // never err.message: drivers and HTTP clients put SQL, URLs, keys and row values there
        throw new ToolError(`${name} failed (${err?.code ?? 'error'}). Try a narrower request.`);
      }
      const text = redact(typeof out === 'string' ? out : JSON.stringify(out));
      return text.length > maxChars
        ? `${text.slice(0, maxChars)}\n[truncated: ${text.length} characters; narrow the request]`
        : text;
    },
  });
}
```

- The runner answers a thrown `ToolError` with a `tool_result` that has `is_error: true` and the error's content. Never `return 'ERROR: …'`: that reaches the model as a successful result and a test cannot tell it apart.
- `defineTool` also walks `inputSchema` at definition time and throws when any object (nested properties, array items) lacks `additionalProperties: false` or lists a property outside `required`.
- `run` returns an allow-listed projection (`pick(row, FIELDS)` with `FIELDS` from the data-classification ADR); `redact` is a second layer for secret-shaped strings.
- Every id from the model is looked up scoped to the acting user (`store.getForUser(ctx.userId, id)`), never by id alone (BOLA). `run` gets the caller's context from the adapter, not from tool input.
- `betaZodTool` (Zod) parses types; keep domain checks (authorisation, ownership, allow-lists) in `run`.

## Pending actions (side-effect tools)

The tool never performs the action. It records what it would do; a person approves it in the application; the server executes it later.

```js
const crypto = require('node:crypto');
const actionHash = (a) => crypto.createHash('sha256')
  .update(JSON.stringify([a.tool, a.target, a.args])).digest('hex'); // args with sorted keys

// inside the tool's run(input, ctx): ctx.userId comes from the session, not from the model
async function proposeDelete(store, ctx, input) {
  const action = { tool: 'delete_customer', target: input.id, args: {} };
  const id = await store.pending.insert({
    userId: ctx.userId, hash: actionHash(action), action,
    expiresAt: Date.now() + 15 * 60_000, usedAt: null,
  });
  return { status: 'pending_approval', pendingId: id }; // the UI shows it; the model cannot approve
}

// HTTP handler, called by the authenticated person who approves
async function executePending(store, authz, user, pendingId) {
  const p = await store.pending.claim(pendingId, user.id); // atomic: usedAt null -> now, userId matches
  if (!p || p.expiresAt < Date.now()) throw new Forbidden('pending action not found or expired');
  if (actionHash(p.action) !== p.hash) throw new Forbidden('pending action changed');
  await authz.assert(user, p.action.tool, p.action.target); // re-checked at execution time
  return perform(p.action); // idempotent; keyed by pendingId
}
```

Rules: stored server-side only; bound to the user and the action hash; single-use (`claim` is atomic); short expiry; authorisation and hash re-checked at execution; the approval arrives through the application's own authenticated request, never through model output, tool input or a message the model writes.

## Adapter: the bounded run

The tool runner is beta. Use it only inside the adapter, with the SDK pinned to an exact version (`"@anthropic-ai/sdk": "1.13.0"`, `anthropic==1.x.y`) and the runner contract test from `testing-and-checks.md`. Without those, use the manual loop below.

```js
async function runTask(client, cfg, { system, tools, prompt, log }) {
  const runner = client.beta.messages.toolRunner(
    {
      model: cfg.model,
      max_tokens: cfg.maxTokens,
      max_iterations: cfg.maxTurns,
      cache_control: { type: 'ephemeral' }, // automatic breakpoint on the last cacheable block
      system,                               // frozen text: no timestamps or ids
      tools,                                // fixed order
      messages: [{ role: 'user', content: prompt }],
    },
    { signal: AbortSignal.timeout(cfg.deadlineMs) },
  );
  const used = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, turns: 0 };
  let last;
  let overBudget = false;
  try {
    for await (const message of runner) {
      last = message;
      used.turns += 1;
      used.input += message.usage.input_tokens;
      used.output += message.usage.output_tokens;
      used.cacheRead += message.usage.cache_read_input_tokens ?? 0;
      used.cacheWrite += message.usage.cache_creation_input_tokens ?? 0;
      if (used.input + used.cacheWrite + used.output > cfg.tokenBudget) { overBudget = true; break; }
    }
  } catch (err) {
    throw mapError(err);
  }
  log.info({ llm: { model: last?.model, stop: last?.stop_reason, used } }, 'claude run');
  return outcome(last, overBudget);
}
```

`outcome` follows the stop-reason table. The runner sends the tool results of parallel calls together and resumes `pause_turn` itself (TS SDK 0.121.0 and later, Python 1.1.0 and later); each resume counts toward `max_iterations`.

## Manual bounded loop

```js
async function runManual(client, cfg, { system, tools, prompt, ctx }) {
  const byName = new Map(tools.map((t) => [t.name, t]));
  const messages = [{ role: 'user', content: prompt }];
  const deadline = AbortSignal.timeout(cfg.deadlineMs);
  for (let turn = 0; turn < cfg.maxTurns; turn += 1) { // one counter for the whole run
    const res = await client.messages.create(
      { model: cfg.model, max_tokens: cfg.maxTokens, system, tools: tools.map((t) => t.definition), messages },
      { signal: deadline },
    );
    if (res.stop_reason === 'pause_turn') { messages.push({ role: 'assistant', content: res.content }); continue; }
    if (res.stop_reason !== 'tool_use') return outcome(res, false);
    messages.push({ role: 'assistant', content: res.content });
    const results = [];
    for (const block of res.content.filter((b) => b.type === 'tool_use')) {
      results.push(await callTool(byName.get(block.name), block, ctx));
    }
    messages.push({ role: 'user', content: results }); // all parallel results in one message
  }
  return { ok: false, reason: 'incomplete' };
}

async function callTool(tool, block, ctx) {
  const fail = (text) => ({ type: 'tool_result', tool_use_id: block.id, is_error: true, content: text });
  if (!tool) return fail('Unknown tool.');
  if (!tool.validate(block.input)) return fail(`Invalid input for ${tool.name}: check the field types and limits.`);
  try {
    return { type: 'tool_result', tool_use_id: block.id, content: await tool.run(block.input, ctx) };
  } catch (err) {
    return fail(`${tool.name} failed (${err?.code ?? 'error'}). Try a narrower request.`);
  }
}
```

The token budget from the runner example applies here too. The counter lives outside every turn; a loop that resets it per user message or per tool call is unbounded.

## Stop reasons

| `stop_reason` | Meaning | Handling |
| --- | --- | --- |
| `end_turn` | finished | success; validate the output before use |
| `stop_sequence` | a configured stop sequence | success if the sequence was the plan |
| `max_tokens` | output cut off | failure (`truncated`); never parse as complete, never run a cut-off tool input; raise `max_tokens` or stream |
| `refusal` | declined by safety classifiers | domain outcome; log `stop_details.category`; no automatic rephrase |
| `pause_turn` | server tool paused | append the content and resume (the runner does); counts toward the bound |
| `tool_use` after the runner returns | iteration cap reached | `incomplete`; never treated as success |
| run stopped by the token budget | `break` in the loop | `incomplete` (`budget`) |

## Error mapping (TypeScript 1.x)

Check the narrow classes first; `APIConnectionTimeoutError` extends `APIConnectionError`, and `OverloadedError` (529) and `GatewayTimeoutError` (504) extend `InternalServerError`. Fields available on `APIError`: `status`, `type`, `errorCode`, `requestID`, `headers`.

| Class / condition | Domain result | Retry | Alert |
| --- | --- | --- | --- |
| `APIUserAbortError` | cancelled (deadline or disconnect) | no | no |
| `AuthenticationError` (401), `PermissionDeniedError` (403) | credentials | no | yes |
| `NotFoundError` (404) | model unavailable (retired or wrong id) | no | yes |
| `RateLimitError` with `errorCode === 'enforced_spend_limit_reached'` | spend cap reached | no (no `retry-after`) | yes |
| `RateLimitError` (429) | rate limited | done by the SDK, honouring `retry-after` | when sustained |
| `BadRequestError` (400; also a spend limit you set), `ContentTooLargeError` (413), `UnprocessableEntityError` | request rejected (a bug or input too large) | no | when repeated |
| `InternalServerError` incl. 529, `APIConnectionError` incl. timeouts | model unavailable | done by the SDK (2 retries, backoff 0.5–8 s) | when sustained |
| other `APIError` (incl. mid-stream error events) | request failed | no | when repeated |

The log gets `{ name, status, type, errorCode, requestID }`; the end user gets a fixed message. `err.message` embeds the API's error JSON and is never sent to a user. Python: the same class names under `anthropic.`, `APITimeoutError` for client timeouts, `APIStatusError` as the base for responses, `status_code` and `request_id` fields.

## Streaming

```js
const stream = client.messages.stream({ model, max_tokens: 64_000, system, messages }, { signal });
req.on('close', () => stream.abort()); // client went away: stop paying for tokens
const message = await stream.finalMessage();
```

A dropped connection surfaces as `AnthropicError` from `messages.stream()`; an error event inside a 200 stream as `APIError`. Both go through `mapError`.

## Python equivalent

```python
# app/llm/claude.py: the only module that imports anthropic
from urllib.parse import urlparse
import anthropic
from anthropic import DefaultHttpxClient

LOOPBACK = {"localhost", "127.0.0.1", "::1"}
ALLOWED_HOSTS = {"api.anthropic.com"}  # plus hosts named in an ADR

def create_client(s, transport=None) -> anthropic.Anthropic:
    url = urlparse(s.base_url)
    loopback_dev = url.scheme == "http" and url.hostname in LOOPBACK and s.env != "production"
    if not loopback_dev and (url.scheme != "https" or url.netloc not in ALLOWED_HOSTS):
        raise RuntimeError("claude.base_url must be https and allow-listed")
    return anthropic.Anthropic(
        api_key=s.api_key,            # from a secret file
        base_url=s.base_url,
        timeout=s.timeout_s,          # seconds
        max_retries=s.max_retries,
        # never follow a redirect with the key; tests pass a mock transport
        http_client=DefaultHttpxClient(follow_redirects=False, transport=transport),
    )
```

- Tools: `@beta_tool` functions with typed parameters; the handler validates domain rules and raises a project exception with a fixed message (the runner returns it to the model as an `is_error` result). In a manual loop, return `{"type": "tool_result", "tool_use_id": ..., "is_error": True, "content": "<fixed message>"}`.
- Loop: `client.beta.messages.tool_runner(model=..., max_tokens=..., max_iterations=..., tools=[...], messages=[...])`, iterated with `for message in runner:` to sum usage and `break` on budget; a deadline through the async client and `asyncio.timeout`, or a per-request `timeout` that fits the remaining time.
- Logging: keep the `anthropic` logger at `WARNING`; startup refuses `ANTHROPIC_LOG=debug` in production.
