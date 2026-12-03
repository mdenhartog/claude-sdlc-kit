---
name: guardrail-odoo-mcp
description: >
  Coding guardrail for applications that read Odoo through an Odoo MCP server as a client, in Node.js
  with the official MCP TypeScript SDK (`Client` + `StreamableHTTPClientTransport`, bearer token) and
  optionally in Python: read-only by construction (per-project tool allow-list in an ADR, write-like
  deny pattern, read-only Odoo user, write-tool trap), one adapter and frozen scopes per caller,
  per-user authorization in the caller, data minimisation and a compulsory stricter scope for anything
  a model sees, server text kept out of prompts, typed domains, complete paging with counts, bounded
  calls, fixed error codes, token audience and https, sessions, multi-company context, and tests
  against a mock MCP server. Load when writing, reviewing or testing code that calls an Odoo MCP
  server in a project whose CLAUDE.md lists guardrail-odoo-mcp as active.
---

# Guardrail: Odoo through an MCP server (client side)

## Scope & versions

- Client: `@modelcontextprotocol/sdk` `>=1.32` (MIT). Versions below 1.32 carry two known advisories: GHSA-6prh-2h8m-c8cw (cross-origin redirects resent custom headers and the session id; fixed in 1.32.0) and GHSA-6qxp-vccf-f47h (OAuth credentials sent to a server-chosen authorization server; fixed in 1.31.0). Moving to v2 (`@modelcontextprotocol/client`) changes the adapter's contract: it is a rebuild under rebuild-not-patch, not an in-place edit. Python: the `mcp` SDK client (`ClientSession` over its streamable HTTP client) with the same rules.
- Protocol: MCP 2025-11-25, Streamable HTTP. Odoo 17, 18 and 19 behind the server. Every Odoo MCP server names its tools and shapes its results differently (`read_group` is deprecated from 18.2 in favour of `formatted_read_group`), so tool names live in an ADR and shapes are pinned by contract tests.
- Applies to: the adapter, scope definitions, scoped readers, feature code that reads Odoo, agent tools that expose Odoo data to a model, the mock server and their tests. Not to building MCP servers (guardrail-mcp-server, guardrail-fastmcp); a project that does both follows both.
- Paths such as `src/odoo/adapter.js`, `src/odoo/reader.js` and `src/odoo/scope.js` are examples; the project records its own in its architecture model.
- Combine with: guardrail-api-client (back-off, jitter, circuit breaker, response validation), guardrail-node-javascript (settings module, log helper, error serialiser), guardrail-llm (agents that see Odoo data), guardrail-tls-certificates (certificate verification, `NODE_TLS_REJECT_UNAUTHORIZED`), guardrail-typescript.

## MUST

- **Read-only by construction**: the adapter holds a frozen allow-list of read tools taken from the project's ADR (names differ per server) and matches a requested name **exactly** (`Set.has`), never by prefix, substring or regex. As a second layer the kit's deny pattern `/(create|write|unlink|execute|action_|button_|call|import|delete)/i` refuses a name at start and at call time, even when the ADR lists it. Both checks run before a request leaves the process. Tool annotations such as `readOnlyHint` are untrusted and never decide.
- **Read-only Odoo user**: the token belongs to a dedicated Odoo user whose groups grant only `read` on the models in scope (access rights are additive, so it is in no other group); where the server offers a read-only mode, it is on. Writes are never tested in production; a staging test attempts a write and expects it to **fail**. The Odoo owner reviews the user's groups at least each quarter and records the review.
- **One adapter, one import chain**: callers → scoped reader → adapter → MCP client. Only the adapter imports the MCP client modules; it owns the client, the allow-list, timeouts, retries, the breaker and error mapping. Feature code never sees `callTool`, a raw `call(name, args)` or the client.
- **A scoped reader per caller**: built from a deep-frozen scope that lists models, fields, filter paths (full dotted path such as `partner_id.country_id.code`), `order`, `groupby`, context keys and tools. Anything outside the scope is refused with a fixed error. Every read names its fields (Odoo returns every readable field when `fields` is empty or missing); fields returned beyond those requested are dropped (`id` is kept).
- **Per-user authorization stays in the caller** (BOLA/IDOR, OWASP API1:2023): the service account sees more than any end user, so the calling application limits every user-facing read to what the requesting user may see (a domain leaf from the user's own rights, and a check on the result). Service-account-wide data never reaches a user-facing endpoint without that check, on every path, not only the main one.
- **Data minimisation**: money (`monetary` fields, `amount_*`, `price*`, `*_total`, `balance`, `debit`, `credit`), contact and personal data (`email*`, `phone`, `mobile`, `street*`, `zip`, `vat`, `bank_ids`, names of persons), free text (`text` and `html` fields, `description`, `note`, `comment`, `body`, `message_ids`, `activity_*`) and credentials (`password`, `*api_key*`, `*_token`, `signup_*`, `access_url`) never appear in a scope unless an ADR names model, field and purpose. Field types are checked as well as names (`describe_model`).
- **A model-facing scope is compulsory** when a model sees results (agent tools): a separate, stricter allow-list of models and fields; no free text at all (Odoo free text is untrusted input that can carry prompt injection); names from `res.partner`, `res.users` and `hr.employee` are always blocked from model-facing output (their name fields, and many2one values pointing at them reduced to the id), with no ADR exception; bounded result size; the model picks parameters of a fixed tool, never the Odoo model, fields, domain or tool. Agent rules: guardrail-llm.
- **Server text never reaches a prompt**: tool descriptions, help and usage strings, input schemas, error messages and field display names (`describe_model` labels) returned by the server are untrusted and never placed in a model prompt or tool description. The application chooses tools from its allow-list, never from what the server describes.
- **Typed domains**: arrays built by helpers from typed values (`id()` positive safe integer, `ids()` bounded list, `code()` matched against a pattern, booleans, ISO dates), checked leaf by leaf against the scope (path, operator allow-list, value type; prefix `&`, `|`, `!` only as operators), and JSON-encoded by the adapter alone. `ilike` only on scoped fields, through a helper that caps the length and escapes `\`, `%` and `_` in the user's value, so a user cannot widen the match with wildcards.
- **Complete reads**: `search_count` first with the same domain; then page by id (`['id', '>', last]`, `order: 'id asc'`, a page size at or below the server's cap); stop on an empty page; every page holds at most the page size and strictly rising ids; the number read equals the count, else `odoo_incomplete` (one whole-read retry, because count and search can drift when data changes). A short page is never taken as the end (servers clamp `limit` silently). A count above the scope's ceiling fails with `odoo_too_many` before any page is read. `read_group` totals add up to `search_count` of the same domain. A failed or short read is never shown as complete.
- **Bounded calls** (ASVS 5.0 V13.2.6): explicit `timeout` and `maxTotalTimeout` on every `connect`, `listTools` and `callTool` (the SDK default is 60 s); retries, back-off, jitter and a circuit breaker per server as guardrail-api-client prescribes, at most 3 attempts and only for transient codes; `Retry-After` honoured in both forms (seconds and HTTP-date) up to a ceiling from settings, and a longer hint ends the retries; a concurrency limit (1 by default) through a correct semaphore; single flight for identical concurrent reads.
- **Fixed error codes**: `isError` results, HTTP status errors and SDK errors map to `odoo_auth`, `odoo_forbidden`, `odoo_company_access`, `odoo_rate_limited`, `odoo_timeout`, `odoo_unavailable`, `odoo_session_expired`, `odoo_bad_result`, `odoo_incomplete`, `odoo_too_many`, `odoo_tool_refused`, `odoo_out_of_scope`, `odoo_tool_error`. Users see a fixed message per code; logs get code, tool, scope name, model, duration and attempt. Server text, the URL, ids and domain values never reach users, and server text is not logged (Odoo errors quote record values).
- **Transport and token**: the URL is checked at start (`https:` only; `http:` only for a loopback host outside production; no user info, query or fragment). The token's audience is this Odoo MCP server only: it is sent only as `Authorization: Bearer` to the configured origin, never forwarded to another host, never in a URL, log, error or test snapshot. It comes from a secret file, is visible ASCII without whitespace and at least 32 characters. When the server uses OAuth, tokens are requested with an RFC 8707 `resource` indicator naming this server. Redirects are refused (`redirect: 'error'`), so a 3xx never re-sends the token. `Mcp-Session-Id` is never logged.
- **Lifecycle**: one client per process or job, connected once (concurrent connects share one promise); the client declares no capabilities (no sampling, elicitation or roots); at connect `listTools` must contain the allow-listed tools the scopes use, else `odoo_bad_result`; an HTTP 404 on a session means it expired: the client re-initialises **once** and retries the call, and a second 404 fails with `odoo_session_expired`; on shutdown `terminateSession()` then `close()`.
- **Multi-company and context**: context keys come from the scope's allow-list only (`allowed_company_ids`, `lang`, `tz`, `active_test`), with typed values; `allowed_company_ids` is always sent explicitly from settings (Odoo otherwise falls back to the user's main company and returns a silent subset). Context from callers or a model is never passed through.
- **Results are untrusted** (OWASP API10:2023): parsed from `structuredContent` or the text content as JSON in `try`, checked against the expected shape, else `odoo_bad_result`.

## NEVER

| Anti-pattern | Alternative |
|---|---|
| `call(name, args)`, `callTool` or the client exported to feature code | scoped reader functions |
| a write tool, a method call, or a tool name taken from input, a model or a server description | the ADR allow-list plus the deny pattern |
| an allow-list check with `startsWith`, `includes` on a string, or a regex | exact match with `Set.has` |
| an admin or integration user with write rights; write tests in production | a read-only user; a staging test that expects the write to fail |
| service-account-wide results on a user-facing endpoint | a per-user domain leaf and a result check on every path |
| `fields: []`, missing `fields`, or `read_records` without fields | named fields from the scope |
| a person's name (`res.partner`, `res.users`, `hr.employee`) or free text in model-facing output | the model-facing scope with ids only |
| tool descriptions, server errors or field labels in a prompt | fixed tool descriptions written by the project |
| a domain built from strings, or an `ilike` value with unescaped `%` or `_` | domain helpers and the escaping `ilike` helper |
| offset paging that stops on `rows.length < PAGE`, no count | id keyset paging with a count check |
| `while (true)` retry, retry on 401/403/`isError` business errors, a re-initialise loop | at most 3 attempts on transient codes; one re-initialise |
| ``throw new Error(`... ${serverText}`)``, the URL or ids in a user message | a fixed error code and message |
| logging headers, the token, `Mcp-Session-Id`, the URL with credentials, or `requestInit` | the log helper of guardrail-node-javascript |
| `http://` to a remote host, followed redirects, the token sent to another origin | https, `redirect: 'error'`, an origin check |
| client capabilities for sampling, elicitation or roots | `capabilities: {}` |
| context passed through from a caller, or no `allowed_company_ids` | allow-listed context from settings |

## Security rules

- Excessive agency and least privilege (OWASP LLM06:2025; MCP security best practices, scope minimisation): read-only user, ADR allow-list, deny pattern. A write path reachable from code is **High**, from user or model input **Critical**; a loose allow-list match is **High**.
- Broken object-level authorization (API1:2023): a user-facing path without the per-user check is **High**.
- Property-level exposure (API3:2023) and sensitive information disclosure (LLM02:2025): data minimisation and the model-facing scope. Free text or server text in a prompt is a prompt-injection path (LLM01:2025), **High**.
- Injection: domains from strings are injection (Odoo security guide: no `eval` on domain strings), **High**; unescaped `ilike` wildcards widen a search, **Medium**.
- Unrestricted resource consumption (API4:2023, LLM10:2025): page size, record ceiling, timeouts, concurrency, breaker.
- Tokens and sessions (MCP authorization: header only, audience-bound, RFC 8707, no token passthrough; OWASP Secrets Management: files over environment, never logged; ASVS 5.0 V13.3.1, V16.2.5): a logged, URL-borne or forwarded token, or http to a remote host in production, is **High**; a logged `Mcp-Session-Id` is **Medium**.
- Untrusted upstream (API10:2023): results validated, server text never echoed (ASVS 5.0 V16.5.1).

## Test rules (TDD)

- A mock Odoo MCP server (official SDK server, Streamable HTTP on `127.0.0.1:0`) with synthetic data only, a call log (tool, model, fields, domain, context, headers seen), a page cap that clamps `limit`, a stateful mode whose sessions a test can expire, fault injection (401, 403, 404 session, 3xx redirect, 429 and 503 with `Retry-After`, 500, delay beyond the timeout, `isError` with a marker string, malformed JSON) and a **write-tool trap**: it lists write tools and records every call; each test file asserts the trap is empty.
- Adapter tests: a tool outside the ADR list, a write-like name and a prefix variant of an allowed name (`search_read_x`) are refused without a request; each fault maps to its code (including `odoo_too_many`); the marker and the token never appear in errors or logs; retries stop at the bound; the breaker opens and recovers (injected clock); the semaphore never exceeds its limit under concurrent calls; concurrent identical reads make one call.
- Required transport tests: a 3xx is refused and the redirect target receives no request and no token; a stale `Mcp-Session-Id` (stateful mock, 404) gives one re-initialise and a successful retry, and a second 404 fails without a loop; `Retry-After` in seconds and as an HTTP-date is waited for, and a hint above the ceiling ends the retries.
- Scope and authorization tests: out-of-scope model, field, dotted path, operator, context key and tool are refused before a call; domain helpers reject bad ids, oversized lists and codes outside their pattern; `ilike` input with `%` and `_` arrives escaped; a user of company A gets no record of company B on **every** user-facing path; the context sent equals the project's `allowed_company_ids`.
- Paging tests: a page cap below the page size still reads all records; a property test (random record sets, page sizes and caps) proves that pages by id cover the set with no gaps or duplicates; count drift (count above or below the rows read) gives `odoo_incomplete`; repeated or falling ids give `odoo_bad_result`; `read_group` totals that do not add up fail.
- Contract tests per supported Odoo version and server from recorded fixtures (tool names, input schemas, result shapes; scrubbed). A nightly job records them again from a test server and CI diffs them; a diff becomes a pull request, never an automatic update.
- Staging only: the read-only user's write attempt fails. Existing adapter code gets characterisation tests before it changes. Mutation testing with Stryker on the adapter and reader is optional and recommended.

## Automatic check

- ESLint `no-restricted-imports` (patterns) and `n/no-restricted-require` on the MCP **client** modules only (`@modelcontextprotocol/sdk/client/**`, `@modelcontextprotocol/client`, `@modelcontextprotocol/client/**`), off only for the adapter path; server modules stay free for guardrail-mcp-server. A second restriction keeps the adapter importable only by the reader and the composition root, with a `test/**` override. A lint fixture test proves both rules fire. Python: ruff `TID251` on `mcp.client`, `mcp.client.*` and `mcp.ClientSession`.
- A scope test fails on a blocked field or path segment without an ADR exception, on a context key outside the allow-list, on a model-facing scope that exposes free text or a person's name, and on an ADR tool name that matches the deny pattern.
- Semgrep: write-like tool names outside the mock; `callTool(` outside the adapter; `Mcp-Session-Id` in a log call; client capabilities for sampling, elicitation or roots. TLS verification off: kit rule `kit-tls-verification-disabled`.
- Pre-commit: ESLint on changed files, the scope test. CI: ESLint, Semgrep with `--error`, the suite with the mock and the trap assertion, the contract-fixture diff, `npm audit --omit=dev` (catches SDK versions below 1.32).

## References

- `references/adapter-and-scope.md`: adapter (allow-list and deny pattern, URL, origin and token checks, capabilities, semaphore, `Retry-After`, session re-initialise, error codes), scopes and the model-facing scope, domain helpers with `ilike` escaping, per-user authorization, complete paging and `read_group` totals.
- `references/mock-and-checks.md`: the mock MCP server (stateful sessions, redirects, `Retry-After`, trap), required tests, ESLint with the lint fixture, ruff, Semgrep, the scope test, contract fixtures, the staging write test, the access review, the CI step.

## Source

Accessed 3 December 2026:

- MCP specification 2025-11-25: transports (Streamable HTTP, `Mcp-Session-Id`, 404 re-initialisation, DELETE), authorization (bearer header, never in the query string, audience binding, RFC 8707 resource indicators, no token passthrough), client features (sampling, elicitation, roots), tools (`isError`, untrusted annotations and descriptions, client timeouts), security best practices (scope minimisation, SSRF, https except loopback): modelcontextprotocol.io/specification/2025-11-25.
- MCP TypeScript SDK: releases 1.32.2 and 2.4.0, `src/shared/protocol.ts` (`DEFAULT_REQUEST_TIMEOUT_MSEC` 60000, `timeout`, `maxTotalTimeout`), `src/client/streamableHttp.ts` (`requestInit`, `fetch`, `terminateSession`), advisories GHSA-6prh-2h8m-c8cw and GHSA-6qxp-vccf-f47h: github.com/modelcontextprotocol/typescript-sdk.
- RFC 8707 (Resource Indicators for OAuth 2.0); RFC 9110 section 10.2.3 (`Retry-After`).
- Odoo 18.0 docs: ORM API (domains, dotted paths, prefix operators, `ilike`, `search_count`, `read_group` result keys, `allowed_company_ids` fallback), Security (additive access rights, record rules, no `eval` on domains), External API (`fields` omitted returns all fields, `search`/`search_count` inconsistency), multi-company guide; Odoo 19.0 ORM changelog (`read_group` deprecated in 18.2): odoo.com/documentation.
- Odoo MCP servers: official Odoo MCP tools page (read-only flags per tool), `mcp-server-odoo` on PyPI (read-only mode, method calls off by default, `ODOO_MCP_MAX_LIMIT` page cap).
- OWASP API Security Top 10 2023 (API1, API3, API4, API10), OWASP Top 10 for LLM Applications 2025 (LLM01, LLM02, LLM06, LLM10), OWASP Secrets Management Cheat Sheet, OWASP ASVS 5.0.
