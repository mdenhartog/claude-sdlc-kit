---
name: guardrail-node-javascript
description: >
  Coding guardrail for Node.js without a server framework: node:http servers (timeouts, body limits,
  error mapping, static files, headers, cross-site requests), CommonJS or ESM JavaScript, plain
  JavaScript browser pages in separate files (DOM and URL sinks, SRI, CSP), node:test with a 90 %
  coverage gate over the whole code, ESLint 10 flat config, npm supply chain and following the Node.js
  LTS line. Load when writing, reviewing or testing Node.js server code or plain browser JavaScript in
  a project whose CLAUDE.md lists guardrail-node-javascript as active.
---

# Guardrail: Node.js and plain JavaScript

## Scope & versions

- Runtime: a Node.js **LTS** line (Active, or Maintenance during a planned move); never a line that is not LTS yet (Current, alpha). From Node 27 every major becomes LTS after six months, so the line is read from the release schedule (github.com/nodejs/Release), not from odd/even numbers.
- Tooling: ESLint 10 (flat config only; needs Node ^20.19, ^22.13 or ≥ 24), `@eslint/js`, `eslint-plugin-n`, `eslint-plugin-security`, `eslint-plugin-no-unsanitized`, `knip`, `jscpd`, `c8` as coverage fallback; npm 11 (ships with Node 26) or 12.
- Applies to: server code (`*.js`, `*.cjs`, `*.mjs`) and browser pages written in plain JavaScript. The runtime rules (server, tests, npm, LTS) also apply to TypeScript on Node; its language rules come from guardrail-typescript. Pages built with a framework follow that framework's guardrail (e.g. guardrail-vue-nuxt).
- Combine with: guardrail-api-client (outbound calls), guardrail-docker (images), guardrail-a11y and guardrail-playwright (pages), guardrail-llm (model calls), guardrail-oauth2-oidc and guardrail-jwt (sign-in, token comparison), cleanup-gate (complexity, duplication).

## MUST

- **Follow the LTS** — one major everywhere: `.nvmrc` (major only), `engines.node`, the Dockerfile `FROM node:<major>-…` and the CI image read the same major; a check script fails when they disagree; Renovate proposes only LTS majors; CI runs the Active LTS plus the Maintenance line still supported. Why: EOL lines get no security releases.
- `node:` prefix for core modules; `"type"` in package.json decides the module system — one per package.
- **One settings module** reads `process.env` and `*_FILE` secrets; everything else receives config — keeps secrets and defaults in one tested place.
- The process refuses to start when `NODE_TLS_REJECT_UNAUTHORIZED` is `0` (it switches off certificate checks for every TLS client in the process).
- Every `http.createServer` sets `requestTimeout`, `headersTimeout`, `keepAliveTimeout` and `maxRequestsPerSocket`, has an `error` listener, binds to `127.0.0.1` unless configured otherwise, and closes on `SIGTERM` (`server.close()`, then exit) — DoS and clean restarts.
- The request handler is wrapped: only an `HttpError` maps to its own status and fixed public message; anything else answers 500 "Server error"; a malformed URL answers 400.
- `unhandledRejection` and `uncaughtException`: log, then `process.exit(1)` in the entry point; the supervisor restarts — the process never runs on in an unknown state.
- Request bodies: refuse a too-large `Content-Length` up front, count bytes while reading, exact `Content-Type` match, `JSON.parse` in `try`, then an allow-list check of the shape.
- Query values: `searchParams.get()` and explicit conversion (`Number.isInteger`); never trust a type.
- Logs: one line per event through one log helper that redacts secrets, drops `Authorization`/`Cookie` and never logs bodies; newlines from input removed. Errors from database, cache and other client libraries are logged through a serialiser that keeps the error name and code only (their messages and properties carry values, keys and SQL); the driver guardrails name the fields.
- Files that others poll are written atomically (`*.tmp`, then `rename`).
- A handler does no synchronous work on large input; heavy work goes to `worker_threads` or is chunked with `setImmediate` — the event loop serves everyone.
- **Browser JavaScript lives in separate `.js` files** served from `'self'` (inline `<script>` is not linted and needs CSP hashes); the DOM is built with `createElement`, `textContent` and `setAttribute` for non-URL attributes; listeners with `addEventListener`.
- Every URL from data goes through one tested `safeUrl()` (`new URL()`, scheme allow-list `https:`, else `#`); widgets get DOM nodes, not HTML strings.
- Third-party scripts and styles carry `integrity` and `crossorigin="anonymous"`; what cannot carry SRI (dynamic font CSS) is self-hosted or allow-listed by exact host in CSP with a recorded reason.
- **Existing code**: `eslint --suppress-all` once (committed `eslint-suppressions.json`), `--prune-suppressions` keeps it shrinking; untested code a change touches gets characterisation tests first (`references/testing.md`).

## NEVER

| Anti-pattern | Alternative |
|---|---|
| `eval`, `new Function`, string `setTimeout`, `vm` as sandbox | functions; `vm` is no security boundary |
| `child_process.exec` / `shell: true` with input | `execFile`/`spawn`, argument array, timeout |
| path from request input passed to `fs` | decode once, reject `\0`, `:` and dot-segments, native `realpath` on both the root and the file (the JS `realpathSync` keeps Windows 8.3 names), inside the root, regular files of allow-listed types only, streamed |
| input keys used as object keys; recursive merge | `Map` / `Object.create(null)`, allow-listed keys, reject `__proto__`, `constructor`, `prototype` |
| `new RegExp(input)`, nested quantifiers on input | fixed linear patterns; `RegExp.escape(input)` plus a length cap |
| `Math.random()` for ids or tokens | `crypto.randomUUID()`, `crypto.randomBytes()` |
| `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, `createContextualFragment`, HTML strings to libraries (`bindPopup`, `setContent`) | `textContent`, DOM nodes |
| `href`, `src`, `location`, `window.open` from data unchecked | `safeUrl()` |
| inline `on*=` handlers or inline scripts | `addEventListener` in a `.js` file |
| upstream error text or stack traces in a response | fixed message; details in the log |
| reflecting `Origin` into CORS, `*` with credentials | no CORS unless a named consumer is documented |
| `insecureHTTPParser`, `--inspect` in production | defaults; inspector only locally |
| `npm install`/`npm update` in CI; git, URL or tarball dependencies | `npm ci --ignore-scripts` from the lockfile; registry packages |
| a dependency for what core does (`fetch`, `node:test`, `util.parseArgs`) | `node:` modules |

## Security rules

- HTTP DoS (CWE-400): server timeouts, body limits, rate limits on costly endpoints, a reverse proxy in production (Node.js Security Best Practices).
- Headers on every response, including errors: CSP without inline scripts, `X-Content-Type-Options: nosniff` with a correct `Content-Type`, `frame-ancestors 'none'`, `Referrer-Policy`, `Cross-Origin-Resource-Policy`, `Permissions-Policy`, HSTS behind HTTPS (ASVS 5.0 V3.4); `require-trusted-types-for 'script'` where the page allows it (OWASP DOM based XSS Prevention).
- Host allow-list (421) against DNS rebinding. State-changing requests: only `Sec-Fetch-Site: same-origin`, or, without that header, an `Origin` equal to the configured public origin; JSON bodies only (OWASP CSRF Prevention; ASVS 5.0 V3.5). Redirects only to relative paths or allow-listed origins.
- Path traversal (CWE-22, ASVS 5.0 V5.3), prototype pollution and injection: the NEVER rows above. Constant-time secret comparison: see guardrail-jwt.
- Supply chain (OWASP NPM Security; ASVS 5.0 V15.2): lockfile committed; `--ignore-scripts` always (npm 12 also skips install scripts by default; its `npm approve-scripts` approvals are committed and reviewed); a new dependency is checked for licence, maintenance and provenance first; an audit finding that cannot be fixed is an ADR with mitigation and expiry date, never a silent `--audit-level` change.
- Patch with every security release of the LTS line (2025–2026: request smuggling, Windows path traversal, header DoS, HTTP/2 and TLS fixes).
- Permission Model (`--permission`, stable since v22.13/v23.5) where the code allows it — defence in depth, not a boundary against malicious dependencies.

## Test rules (TDD)

- `node:test` with `node:assert/strict`; a failing test first; `node --test` without shell globs (or quoted globs) so it runs the same on Windows, Linux and macOS.
- **Coverage over the whole code**: ≥ 90 % lines and functions, ≥ 80 % branches, application code only (`--test-coverage-include`/`--test-coverage-exclude` for tests, kit scripts and tools). The flags are experimental: they live in one npm script, and `c8` (ISC) is the fallback when a Node upgrade breaks them. An existing code base reaches the gate before its next feature merges.
- Servers are tested over real HTTP on `listen(0, '127.0.0.1')`, closed with `closeAllConnections()` and `close()`; importing a server module never starts listening (`require.main === module` / `import.meta.main`).
- Forbidden headers (`Host`, `Sec-Fetch-*`) and raw paths are sent with `http.request`, never `fetch`, which overrides or normalises them.
- Every endpoint: its success case and each error code it can return; a shared `assertSecurityHeaders(res)` on 2xx, 4xx and 5xx.
- Every security rule the code relies on has a test: a table of traversal vectors, `limit + 1` body gets 413 (not a reset), wrong type 415, bad JSON 400, cross-site 403, unknown host 421, `safeUrl()` rejects `javascript:`, the log helper redacts a secret.
- External systems: an injected fake or a stub server on `listen(0)`; never the real service. `mock.timers` only in pure-logic tests (reset in `afterEach`); `mock.module` is experimental — prefer injection.
- No `test.only`, no `.skip` without a ticket, no sleeps; each test file uses its own temp directory (`fs.mkdtemp`).

## Automatic check

- ESLint flat config (`references/eslint.md`): `@eslint/js` recommended plus `no-eval`, `no-implied-eval`, `no-new-func`, `eqeqeq`; eslint-plugin-n (`recommended-script` or `-module` by `"type"`) with `n/prefer-node-protocol`, `n/no-process-env` (off in the settings module), `n/no-process-exit` (off in entry points); eslint-plugin-security; for browser files eslint-plugin-no-unsanitized and `no-restricted-properties` on the DOM sinks; limits from cleanup-gate: `complexity` 8, `max-lines-per-function` 60, `max-depth` 3. A false positive in application code is disabled on its line with a reason, never globally; the only scoped exception is `security/detect-non-literal-fs-filename` in tests that write to their own temp directories.
- `scripts/check-node-version.mjs`: `.nvmrc`, `engines` and the Dockerfile name the same major.
- Pre-commit: `eslint --max-warnings=0` on changed files, `node --test`.
- CI (`references/ci.md`, Bitbucket and GitHub): `npm ci --ignore-scripts`, `eslint --max-warnings=0 .`, `eslint --prune-suppressions` check, `npm test` with the coverage gate, `knip`, `jscpd`, `npm audit --omit=dev --audit-level=high`, `npm audit signatures`, the Node version check; a scheduled daily audit of the default branch.

## References

- `references/server-hardening.md`: a hardened `node:http` skeleton.
- `references/testing.md`: test patterns and characterisation tests for existing code.
- `references/eslint.md`: the flat config. `references/ci.md`: Bitbucket and GitHub pipelines, Renovate rule.

## Source

Checked 2026-11-26: Node.js release schedule (github.com/nodejs/Release) and "Evolving the Node.js release schedule" (nodejs.org/en/blog/announcements); Node.js Security Best Practices and the v26.13.1 docs for http, cli, permissions and test (nodejs.org); Node.js security releases 2025–2026 (nodejs.org/en/blog/vulnerability); OWASP Node.js Security, NPM Security, DOM based XSS Prevention and CSRF Prevention Cheat Sheets; OWASP ASVS 5.0; ESLint v10 migration guide, configuration files and bulk suppressions (eslint.org); eslint-plugin-n 18.6 (MIT), eslint-plugin-security 4.2 (Apache-2.0), eslint-plugin-no-unsanitized (MPL-2.0); npm 11 and 12 docs (npm-audit, npm-approve-scripts); MDN Subresource Integrity and CSP `script-src`.
