---
name: guardrail-anthropic-sdk
description: >
  Coding guardrail for application code that calls the Claude API through the official Anthropic SDKs
  (`@anthropic-ai/sdk` for TypeScript/Node, `anthropic` for Python): one adapter as the only SDK
  importer, a client from validated settings (key from a secret, allow-listed https base URL, no
  redirects, explicit timeout and retries, no debug logging), the model chosen by a project ADR (no
  kit default), explicit max_tokens and stop_reason handling, strict allow-listed tools with input
  validated before execution, errors as is_error tool results, bounded loops, a pending-action gate
  for side-effect tools, data minimisation and usage logging, SDK error mapping, and tests with the
  real SDK on a fake fetch. Load when writing, reviewing or testing code that imports the Anthropic
  SDK in a project whose CLAUDE.md lists guardrail-anthropic-sdk as active.
---

# Guardrail: Anthropic SDK (Claude API)

## Scope & versions

- TypeScript/Node: `@anthropic-ai/sdk` 1.x (state 2026-12-03: latest release 1.16.0; source checked: 1.13.0). Python: `anthropic` 1.x (Python 3.10 or later). The tool runner (`client.beta.messages.toolRunner` / `tool_runner`) is beta: see MUST "Bounded loop" for when it may be used.
- Applies to every module that imports the SDK, the tools handed to the model, the settings that feed the client, and their tests. Claude on Amazon Bedrock follows guardrail-bedrock for IAM and region; the adapter, tool and data rules here still apply to its client. Managed Agents and the Claude Agent SDK are out of scope.
- Combine with: guardrail-llm (prompt injection, output handling, PII, evals: referred to, not repeated), guardrail-api-client (generic client rules, back-off and circuit breaker), guardrail-tls-certificates (TLS and secret storage), guardrail-node-javascript or guardrail-python (settings module, log helper, error serialiser), guardrail-typescript, guardrail-mcp-server (tools that come from MCP), guardrail-opentelemetry (only when usage events are exported).

## MUST

- **One adapter** (`src/llm/` or `app/llm/`) is the only module that imports `@anthropic-ai/sdk` or `anthropic`: callers → adapter → SDK. It creates the client and re-exports only what the rest needs (`runTask`, `defineTool`, the error mapper). The client is created once per process and injected; never per request.
- **Client from validated settings only**, every option explicit so the SDK reads nothing implicit from the environment: `apiKey` (from a secret file or the platform's secret store, read by the settings module), `baseURL`, `timeout` (TS: milliseconds, Python: seconds), `maxRetries`/`max_retries` (0–2), `logLevel` `warn` or `off` (TS; the SDK otherwise reads `ANTHROPIC_LOG`). `timeout × (maxRetries + 1)` fits the caller's deadline.
- **No redirects**, so the API key never follows one to another host: TS `fetchOptions: { redirect: 'error' }`; Python `http_client=DefaultHttpxClient(follow_redirects=False)`.
- **Base URL** `https://api.anthropic.com`, unless a project ADR names another host (a gateway); that host is on an allow-list the adapter checks at start-up (scheme `https:`, exact host) and it refuses to start otherwise. `http:` only to a loopback host outside production. Never from user input or request data; `ANTHROPIC_BASE_URL` is never consulted.
- **API keys per environment and per service**, in a workspace with its own spend and rate limits; rotated on suspicion of exposure; never in code, URLs, logs, error messages, images, compose files or CI variables visible to forks.
- **Model id from configuration**: the kit names no default model. The project picks it in an ADR and sets it in its configuration file; application code holds no model-id literal. The configured id is checked against the retired and deprecated list in `references/models.md` by a unit test and a nightly job. A model change is a migration with tests: request parameters differ per model and API version (`references/models.md`).
- **`max_tokens` explicit** on every request, sized for the task; streaming when it is large (the SDKs require streaming for very large `max_tokens`).
- **`stop_reason` handled before content is used**: `end_turn` is success; `max_tokens` means truncated output (never parse it as complete, never run a truncated tool input); `refusal` is a domain outcome (log `stop_details.category`, no silent rephrase-and-retry); `pause_turn` is resumed and counts toward the loop bound; a runner that returns with `tool_use` or `pause_turn` hit its bound and is *incomplete*, not success. When server-side `fallbacks` are on (a decision), the served `response.model` is recorded.
- **Allow-listed tools**: a fixed array built in code per task; read-only by default. Every custom tool has `strict: true` and a schema with `additionalProperties: false` and all properties `required` on **every** object level, nested objects and array items included, kept within the strict subset (no `minimum`, `maximum`, `minLength`, `maxLength`); those bounds live in the local validator.
- **Tool input validated against the schema before execution** (Ajv, Zod or Pydantic), plus the domain checks a schema cannot express: authorisation for the acting user, ownership of every object id the model passes (OWASP API1 BOLA: a lookup is scoped to the caller, never "fetch by id"), allow-listed paths and values. `betaTool()` does not validate input at runtime. Model output is untrusted input (guardrail-llm, OWASP LLM05).
- **Tool failures are `tool_result` blocks with `is_error: true`**, never a normal result string such as `'ERROR: …'` and never a raw exception text. The message is fixed and instructive; a raw driver or HTTP error would carry SQL, URLs, keys or personal data into the prompt. With the runner, throw `ToolError` with the fixed message; in a manual loop, set `is_error: true` yourself. Fatal conditions stop the loop through abort or `break`.
- **Tool results minimised**: built from an allow-list projection of fields (not a deny-list), passed through the redactor (secret-shaped strings, tokens, keys) as a second layer, and capped in size with a truncation note that tells the model to narrow the request. External content goes back only inside `tool_result` blocks, never into `system`; injection handling: guardrail-llm.
- **Side-effect tools** (write, send, pay, delete) only by ADR, idempotent, behind the **pending-action pattern**: the tool only records a pending action server-side, bound to the authenticated user and a hash of the exact action (tool, target, arguments), single-use and expiring. A person approves it outside the model; at execution the server re-checks authorisation and the hash. Approval never comes from model output or tool input (OWASP LLM06).
- **Bounded loop**: one iteration counter per run (never reset per turn or per user message), a wall-clock deadline through `signal` (`AbortSignal.timeout`, or the Python equivalent), a token budget summed from `usage` with `break` when exceeded, and a per-tool call cap for expensive tools. The tool runner is allowed only behind the adapter, with the SDK pinned to an exact version (no `^`/`~`) and a contract test that fails when an SDK upgrade changes the runner; it gets `max_iterations` on every call. Otherwise use a manual bounded loop, which returns all parallel `tool_result` blocks in one user message.
- **Data classification decides what may reach the model** (ADR, `threat-model`): no credentials or secrets ever; money, contact data, health data or free text from other systems only when the ADR allows it, minimised. Retention is part of that decision (Files API, Batches, message threads, Covered Models' 30-day retention, flagged content up to 2 years). No personal data in tool or output schemas (`enum`, `const`, `pattern`, property names): compiled schemas are cached separately for up to 24 hours. System prompts hold no secrets (OWASP LLM07).
- **Usage logged, content not**: per request or run log model, `stop_reason`, input, output, cache-read and cache-write tokens, iterations, latency and request id (`_request_id` / `requestID`); prompts, tool inputs, tool results and outputs are not logged. Exporting these usage events follows guardrail-opentelemetry.
- **Prompt caching and cost**: stable prefix first (`tools` → `system` → `messages`), deterministic tool order, no timestamps or ids before the last `cache_control` breakpoint (top-level `cache_control` or at most 4 block markers); `cache_read_input_tokens` watched as a metric. Token counts come from `messages.countTokens`/`count_tokens` (never `tiktoken`); a per-run budget and the workspace spend limit cap cost (OWASP LLM10).
- **Errors mapped in the adapter** with the SDK's typed classes, most specific first (TS: `APIUserAbortError`, `AuthenticationError`, `PermissionDeniedError`, `NotFoundError`, `RateLimitError`, `InternalServerError` with `OverloadedError` (529), `APIConnectionTimeoutError`, `APIConnectionError`, `APIError`; Python: the same names, `APITimeoutError`, `APIStatusError`). The SDK already retries 408/409/429/5xx and connection errors and honours `retry-after` and `x-should-retry`; no unbounded outer retry; any extra back-off or circuit breaker follows guardrail-api-client. A spend-cap 429 (`errorCode`/`error_code` `enforced_spend_limit_reached`, no `retry-after`) stops and alerts; 401/403/404 fail fast and alert; other 4xx are bugs, not retried. Logged fields: name, status, type, error code, request id.
- **Streaming** for long outputs (`client.messages.stream(...)` + `finalMessage()`); the request `signal` is aborted on client disconnect or deadline; mid-stream error events and dropped connections are mapped like other errors.
- **Structured outputs** through `messages.parse()` with `output_config.format` (Zod/Pydantic helpers) or a JSON parse plus schema validation; `parsed_output` null, `max_tokens` or `refusal` is a failure, not data. Constraints the API does not enforce are checked locally.

## NEVER

| Anti-pattern | Alternative |
| --- | --- |
| `new Anthropic()` / `Anthropic()` with defaults, or an SDK import outside the adapter | the adapter's client from validated settings |
| an API key in code, a URL, a log line, an error or a browser bundle (`dangerouslyAllowBrowser: true`) | a secret file; server-side calls only |
| a client that follows redirects | `fetchOptions: { redirect: 'error' }` / `follow_redirects=False` |
| `baseURL` with `http:` to a non-loopback host, a host without ADR and allow-list, or taken from request data | `https://api.anthropic.com` or an allow-listed host |
| `logLevel: 'debug'` or `ANTHROPIC_LOG=debug` in production (logs request and response bodies) | `warn` or `off`; usage fields in the app's own log |
| a model id literal in application code, or a retired or deprecated id | the ADR's model in configuration |
| no `max_tokens`, or reading `content[0].text` without checking `stop_reason` | explicit `max_tokens`; branch on `stop_reason` |
| `while (true)` tool loops, a runner without `max_iterations`, a counter reset per turn, no deadline | one counter per run, deadline, token budget |
| tool input used as SQL, a path, a URL or a command without validation; an id from the model used without an ownership check | strict schema, local validation, lookups scoped to the caller |
| a nested object without `additionalProperties: false` in a `strict: true` tool | the flag and `required` on every object level |
| a tool failure returned as a normal result (`'ERROR: …'`) or with raw exception text | `tool_result` with `is_error: true` and a fixed message |
| `SELECT *` or a whole API record returned to the model | allow-listed projection, redaction, size cap |
| a side-effect tool without ADR and pending action; an approval not bound to the user and action, reusable, without expiry, or taken from model output | the pending-action pattern |
| `err.message` or the API error body in a response to an end user | a fixed message; name, status, type and request id in the log |
| string-matching error messages; catching `Error` and retrying forever | typed classes; SDK retries; bounded job retries |
| calling the real API from unit or integration tests | the real SDK on an injected fake `fetch` / transport |

## Security rules

- OWASP LLM Top 10 2025: LLM01 prompt injection through user text and tool results (guardrail-llm), LLM02 sensitive information disclosure (data classification, projection, redaction, no content logs), LLM05 improper output handling (validate model output and tool input), LLM06 excessive agency (allow-list, read-only default, pending action), LLM07 system prompt leakage (no secrets in prompts), LLM10 unbounded consumption (iterations, deadline, budget, spend limit), LLM03 supply chain (pinned SDK, `npm audit`/`pip-audit`).
- OWASP API Security Top 10 2023: API1 broken object level authorisation for every tool that takes an object id from the model.
- Secrets: OWASP Secrets Management Cheat Sheet: files over environment variables, never logged, detection in pre-commit and CI, rotation on compromise, least privilege per workspace. The key never leaves for another host: no redirects, allow-listed base URL.
- Severity when reviewing: a secret or unapproved personal data reaching the model, logs or an end user; a side-effect tool without a sound pending action; a tool returning another user's object; an `http:` or unlisted base URL in production; tool input executed without validation: High or Critical. An unbounded loop, a missing `max_tokens`, an unhandled `stop_reason`, a tool failure returned as a normal result, a nested object missing `additionalProperties: false`: Medium or higher.

## Test rules (TDD)

- No real API call in unit or integration tests. Required: an **integration test with the real SDK** and a fake `fetch` injected through the client option (Python: an `httpx` mock transport in the `http_client`). It asserts on the recorded request bodies: every tool sent with `strict: true` and `additionalProperties: false` on every object level; no `temperature` when the project ADR says so; the loop stops at its bound; a tool failure comes back as `tool_result` with `is_error: true`, never as a normal `'ERROR: …'` string.
- The required-tests table in `references/testing-and-checks.md` is the minimum: redirect refused, base-URL allow-list, pending-action expiry, reuse and hash mismatch, `stop_reason` handling (`refusal`, `max_tokens`, `pause_turn`), tool arguments validated against the schema before execution, ownership checks, usage logged without prompt content, error mapping, canary and model id.
- With the tool runner: a contract test pins its behaviour (iteration cap, `ToolError` → `is_error`, `pause_turn` resume) so an SDK upgrade that changes it fails CI.
- Prompt quality is measured by evals (guardrail-llm), never in the unit suite. A live smoke test runs only behind an explicit flag with a tiny `max_tokens`. Mutation testing (Stryker, mutmut) on the adapter is optional.

## Automatic check

- Import boundary (callers → adapter → SDK): ESM/TS `no-restricted-imports` (`@anthropic-ai/sdk`, `@anthropic-ai/sdk/*`); CommonJS `n/no-restricted-require` (eslint-plugin-n; core `no-restricted-imports` does not see `require`); overrides for the adapter folder and `test/**`. Python: ruff `TID251` banned-api for `anthropic` with per-file ignores for the adapter and `tests/**`.
- Semgrep (valid rules in `references/testing-and-checks.md`): a `claude-…` model literal outside the configuration file, `dangerouslyAllowBrowser`, `logLevel: 'debug'`, `toolRunner(`/`tool_runner(` without `max_iterations`.
- Exact SDK pin: `package.json` / lock or `pyproject.toml` has no range for the SDK when the tool runner is used.
- Secret scanning: gitleaks with its default `anthropic-api-key` and `anthropic-admin-api-key` rules plus a project rule for any `sk-ant-` token, in pre-commit and on full history in CI.
- CI: lint, unit and integration tests on the fake `fetch`, gitleaks, `npm audit --omit=dev` or `pip-audit`; the nightly model check (`references/models.md`); no API key in pipelines for forks.

## References

- `references/adapter-and-loop.md`: the adapter (TS/CommonJS and Python), `defineTool`, the pending-action pattern, the bounded run (runner and manual loop), stop-reason and error mapping tables.
- `references/testing-and-checks.md`: the integration test on a fake `fetch`, the required-tests table, ESLint, ruff, Semgrep and gitleaks configuration, CI steps.
- `references/models.md`: model choice by ADR, retired and deprecated ids (dated), per-model request parameters, the nightly model check.

## Source

Accessed 3 December 2026:

- `claude-api` skill (Anthropic, bundled with Claude Code 2.1.334): models table, TypeScript and Python tool use, error codes, prompt caching, token counting.
- Claude docs: [errors](https://platform.claude.com/docs/en/api/errors), [rate limits](https://platform.claude.com/docs/en/api/rate-limits), [tool use](https://platform.claude.com/docs/en/agents-and-tools/tool-use/overview), [handle tool calls](https://platform.claude.com/docs/en/agents-and-tools/tool-use/handle-tool-calls), [tool runner](https://platform.claude.com/docs/en/agents-and-tools/tool-use/tool-runner), [strict tool use](https://platform.claude.com/docs/en/agents-and-tools/tool-use/strict-tool-use), [structured outputs](https://platform.claude.com/docs/en/build-with-claude/structured-outputs), [prompt caching](https://platform.claude.com/docs/en/build-with-claude/prompt-caching), [model deprecations](https://platform.claude.com/docs/en/about-claude/model-deprecations), [API and data retention](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention), [TypeScript SDK](https://platform.claude.com/docs/en/cli-sdks-libraries/sdks/typescript).
- [anthropic-sdk-typescript releases](https://github.com/anthropics/anthropic-sdk-typescript/releases) (sdk-v1.16.0); source of `@anthropic-ai/sdk` 1.13.0: `ClientOptions.fetchOptions` and `ClientOptions.fetch` in `client.d.ts`, `betaTool` passes input through unparsed, `BetaToolRunner` stops only at `max_iterations` when set and answers a thrown `ToolError` with an `is_error: true` result, debug logging redacts auth headers but not bodies.
- [OWASP Top 10 for LLM Applications 2025](https://genai.owasp.org/llm-top-10/); [OWASP API Security Top 10 2023](https://owasp.org/API-Security/editions/2023/en/0xa1-broken-object-level-authorization/); [OWASP Secrets Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html); [gitleaks default config](https://github.com/gitleaks/gitleaks/blob/master/config/gitleaks.toml).
- Kit: guardrail-llm, guardrail-api-client, guardrail-tls-certificates, guardrail-bedrock, guardrail-strands-agents, guardrail-node-javascript, guardrail-opentelemetry. New (kit), 2026-12-03; revised after the round table, 2026-12-03.
