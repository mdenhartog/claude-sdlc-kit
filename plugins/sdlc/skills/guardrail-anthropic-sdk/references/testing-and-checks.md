# Tests and automatic checks

## Integration test: the real SDK on a fake `fetch` (required)

A hand-written fake client would hide exactly what this guardrail cares about: what the SDK really sends, how the runner turns a `ToolError` into a `tool_result`, where the loop stops. So the required test builds the adapter's client with the real SDK and injects only `fetch` through the client option. The fake answers with scripted Messages API responses and records every request body.

```js
// test/llm/claude.integration.test.js (Vitest or node:test)
const { createClient, runTask } = require('../../src/llm/claude');

function fakeFetch(script) {
  const bodies = [];
  const fn = async (url, init) => {
    bodies.push(JSON.parse(init.body));
    const next = script.length > 1 ? script.shift() : script[0];
    return new Response(JSON.stringify(next.body), { status: next.status ?? 200,
      headers: { 'content-type': 'application/json', 'request-id': 'req_test', ...next.headers } });
  };
  return Object.assign(fn, { bodies });
}
const toolUse = (n) => ({ body: { id: `msg_${n}`, type: 'message', role: 'assistant', model: 'test-model',
  stop_reason: 'tool_use', content: [{ type: 'tool_use', id: `tu_${n}`, name: 'count_devices', input: { country: 'NL', limit: 5 } }],
  usage: { input_tokens: 10, output_tokens: 5 } } });

test('tools strict, no temperature, loop bounded, failure as is_error', async () => {
  const f = fakeFetch(Array.from({ length: 20 }, (_, i) => toolUse(i)));
  const client = createClient({ ...testSettings, baseURL: 'https://api.anthropic.com' }, { fetch: f });
  const failing = { ...stubStore, sitesByCountry: async () => { throw Object.assign(new Error('db pw=CANARY'), { code: 'EDB' }); } };
  const out = await runTask(client, { ...cfg, maxTurns: 3 }, { system: 's', tools: inventoryTools({ store: failing, redact }), prompt: 'p', log });

  expect(out).toMatchObject({ ok: false, reason: 'incomplete' });
  expect(f.bodies).toHaveLength(3);                                   // stopped at the bound
  for (const body of f.bodies) {
    expect(body).not.toHaveProperty('temperature');                   // ADR: no sampling parameters
    for (const tool of body.tools) {
      expect(tool.strict).toBe(true);
      everyObject(tool.input_schema, (o) => expect(o.additionalProperties).toBe(false));
    }
  }
  const result = f.bodies[1].messages.at(-1).content[0];
  expect(result).toMatchObject({ type: 'tool_result', tool_use_id: 'tu_0', is_error: true });
  expect(JSON.stringify(f.bodies)).not.toContain('CANARY');           // no raw error text
});
```

`everyObject` walks the schema (properties, items, `$defs`) and calls back for each `type: 'object'`. The same fake answers with error statuses and headers for the error-mapping tests (`retry-after`, `x-should-retry`, the spend-cap body with `error.details.error_code`) and counts attempts, so the retry policy is asserted without the network.

Python: `create_client(settings, transport=mock_transport)`, where `mock_transport` is a mock transport from the HTTP library your installed SDK version's `DefaultHttpxClient` is built on (check its changelog), with a handler that records the request body and returns scripted responses; the assertions are the same.

Unit tests of single handlers (validation, projection, redaction) may call `run` directly without any client.

## Runner contract test (when the tool runner is used)

Pinned to the exact SDK version in `package.json`/`pyproject.toml`. On the fake `fetch` it asserts what the adapter relies on: the runner stops after `max_iterations` requests; a thrown `ToolError` becomes `tool_result` with `is_error: true` and the error's content; a `pause_turn` response is sent back and counts toward the cap; parallel `tool_use` blocks are answered in one user message. An SDK upgrade (`stack-upgrade`) that changes any of these fails CI before the pin moves.

## Required tests

| Test | Asserts |
| --- | --- |
| request shape | model from configuration, `max_tokens`, tool names equal the allow-list, `strict: true` on each tool and `additionalProperties: false` on every object level (nested included), `cache_control` present, no `temperature`/`top_p`/`top_k` when the ADR says so |
| client construction | `http:` non-loopback base URL refused; loopback `http:` refused in production; `debug` log level refused in production; missing key fails at start |
| redirect refused | the fake `fetch` (or mock transport) answers 307 to another host: the call fails, no second request is made, the key is sent to no other host |
| base-URL allow-list | a host outside the allow-list, or one with another port or scheme, makes start-up fail; an allow-listed host starts |
| tool arguments | arguments are validated against the schema before execution: invalid or out-of-bounds input returns `is_error: true` with the fixed message and the handler's dependency is not called |
| ownership | a tool given another user's object id returns `is_error: true` (not found) and reads nothing of that object |
| tool error | a dependency error returns `tool_result` with `is_error: true`; its canary message does not appear in any request |
| tool output | the projection drops non-allow-listed fields; a large result is capped with the truncation note |
| pending action | the tool only records a pending action; execution by another user, after expiry, a second time, or with a changed action (hash mismatch) is refused; authorisation is re-checked at execution; nothing in model output can approve |
| loop bound | an always-tool-calling fake stops at the bound, at the deadline and at the token budget, also across several user messages; outcome `incomplete` |
| stop reasons | `refusal` (category logged, no automatic retry), `max_tokens` (truncated, tool input not run), `pause_turn` (resumed, counted), `tool_use` at the end (incomplete) |
| error mapping | 401, 403, 404, 429 with `retry-after`, spend-cap 429, 500 with `x-should-retry: false`, 529, timeout, abort |
| usage logging | each run logs model, `stop_reason`, token counts, iterations, latency and request id; the captured log lines contain no prompt, tool input, tool result or output text |
| canary | seeded values (`sk-ant-api03-CANARY…`, an e-mail, an IBAN, a price, a password) never appear in any recorded request or captured log line |
| model id | the configured id is not in the retired or deprecated fixture (`models.md`) |

Nightly (not in pull requests): the model check in `models.md`.

Mutation testing (Stryker for JS/TS, mutmut for Python) on `src/llm/` is optional; it shows whether the tests above would notice a removed check.

## ESLint

```js
// eslint.config.js (flat config), CommonJS project
const n = require('eslint-plugin-n');
const SDK = { name: '@anthropic-ai/sdk', message: 'Use src/llm (guardrail-anthropic-sdk).' };
module.exports = [
  {
    plugins: { n },
    rules: {
      'no-restricted-imports': ['error', { paths: [SDK], patterns: [{ group: ['@anthropic-ai/sdk/*'], message: SDK.message }] }],
      'n/no-restricted-require': ['error', [{ name: ['@anthropic-ai/sdk', '@anthropic-ai/sdk/*'], message: SDK.message }]],
    },
  },
  // callers -> adapter -> SDK: only the adapter and the tests may import the SDK
  { files: ['src/llm/**', 'test/**'], rules: { 'no-restricted-imports': 'off', 'n/no-restricted-require': 'off' } },
];
```

## Ruff (Python)

```toml
[tool.ruff.lint]
extend-select = ["TID251"]

[tool.ruff.lint.flake8-tidy-imports.banned-api]
"anthropic".msg = "Use app/llm (guardrail-anthropic-sdk)."

[tool.ruff.lint.per-file-ignores]
"app/llm/**" = ["TID251"]
"tests/**" = ["TID251"]
```

## Semgrep

Each rule has `id`, `languages`, `severity` and `message`. Adjust the configuration-file path in `paths.exclude` to the project's own.

```yaml
# .semgrep/anthropic-sdk.yml
rules:
  - id: anthropic-model-literal
    languages: [javascript, typescript, python]
    severity: WARNING
    message: Model ids come from the configuration file chosen by the model ADR (guardrail-anthropic-sdk).
    pattern-regex: '["''`]claude-[a-z0-9][a-z0-9.-]*["''`]'
    paths:
      exclude: ["src/settings/**", "app/settings.py", "test/**", "tests/**"]

  - id: anthropic-browser-or-debug
    languages: [javascript, typescript]
    severity: ERROR
    message: Server-side calls only, and no SDK debug logging (it logs request and response bodies).
    pattern-either:
      - pattern: "{..., dangerouslyAllowBrowser: true, ...}"
      - pattern: "{..., logLevel: 'debug', ...}"

  - id: anthropic-runner-unbounded-ts
    languages: [javascript, typescript]
    severity: ERROR
    message: toolRunner needs max_iterations (it has no default).
    patterns:
      - pattern: $C.beta.messages.toolRunner({...}, ...)
      - pattern-not: "$C.beta.messages.toolRunner({..., max_iterations: $N, ...}, ...)"

  - id: anthropic-runner-unbounded-py
    languages: [python]
    severity: ERROR
    message: tool_runner needs max_iterations (it has no default).
    patterns:
      - pattern: $C.beta.messages.tool_runner(...)
      - pattern-not: $C.beta.messages.tool_runner(..., max_iterations=$N, ...)
```

Run with `semgrep scan --config .semgrep/ --error`. Lint is defence in depth; the tests above are the control.

## gitleaks

The default configuration already has `anthropic-api-key` (`sk-ant-api03-…`) and `anthropic-admin-api-key` (`sk-ant-admin01-…`). Extend it for other key formats:

```toml
# .gitleaks.toml
[extend]
useDefault = true

[[rules]]
id = "anthropic-any-key"
description = "Any Anthropic credential prefix"
regex = '''\bsk-ant-[a-z]+[0-9]{2}-[A-Za-z0-9_\-]{20,}'''
keywords = ["sk-ant-"]
```

Pre-commit: `gitleaks git --pre-commit --staged` (gitleaks 8.19 and later; `gitleaks protect --staged` on older versions). CI: a full-history scan on the default branch, a diff scan on pull requests. A leaked key is revoked in the Console first, then removed from history.

## CI steps

1. Lint (ESLint or ruff) with the import boundary; Semgrep; a check that the SDK version has no range when the tool runner is used.
2. Unit and integration tests on the fake `fetch` (runner contract test included) and the coverage gate.
3. gitleaks; `npm audit --omit=dev` or `pip-audit`.
4. Nightly: the model check (`models.md`); weekly or on prompt/model change: evals (guardrail-llm).
5. Pull requests from forks get no API key; live smoke tests run only on protected branches behind a flag.
