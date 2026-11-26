---
name: guardrail-valkey
description: >
  Coding guardrail for Valkey (the BSD-licensed, Redis-compatible key-value store) used from Node.js
  through iovalkey, locally in Docker and on a managed service such as Amazon ElastiCache for Valkey:
  one cache adapter, an allow-listed ACL user with the default user off and scripting denied, key
  prefixes and TTLs, sensitive values only by decision, client timeouts and fallback, TLS that fails
  closed, persistence and error leakage, and tests against a real Valkey with the project's ACL. Load
  when writing, reviewing or testing Valkey or cache code in a Node.js project whose CLAUDE.md lists
  guardrail-valkey as active.
---

# Guardrail: Valkey from Node.js

## Scope & versions

- Valkey: a release line that receives security fixes (state 2026-11: 9.2.x current; check the Valkey security policy for older lines); BSD-3-Clause. Images pinned by digest; the line recorded in an ADR and pinned in the managed service's engine version.
- Client: `iovalkey` (MIT, valkey-io, a fork of ioredis); state 2026-11: 0.4.x. `ioredis` and `redis` (Node) follow the same rules.
- Applies to Node.js code that reads or writes Valkey, the ACL and server configuration, and the tests. The cache principles are those of guardrail-redis (derivable data, key schema, TTL on every key, no `KEYS`, fallback on outage); this guardrail adds Node, iovalkey, the ACL and managed-service rules.
- Combine with: guardrail-node-javascript (settings module, logging, error serialiser), guardrail-tls-certificates, guardrail-docker, guardrail-compose.

## MUST

- **One adapter** owns the client and exposes only fixed operations (`get`, `setWithTtl(key, value, ttlMs)`, `del`, …); no other module imports `iovalkey`. The adapter is content-agnostic; the data owner decides keys, TTL and integrity.
- **Derivable data only** (guardrail-redis): a miss, timeout or outage is a cache miss, never a user-facing error; the outage is logged at most once a minute.
- **Key prefix and TTL on every write**: the prefix matches the ACL key pattern (`~app:*`; tests `~test:<run>:*`); `setWithTtl` always sends `PX`. Versioned or content-addressed keys (`app:<domain>:v<n>:<id>`, `app:<domain>:sha:<hash>`) for data replaced as a whole; never overwrite a published key with other content.
- **Sensitive values** (personal data, financial figures, tokens) only when an ADR allows it, minimised, with a short TTL, persistence off, encryption at rest, and an HMAC-SHA-256 (key ≥ 32 random bytes from the secret store, with a key id) over key name, kind, expiry and value when tampering matters; compared with `crypto.timingSafeEqual` on equal-length buffers (a length mismatch, bad MAC, unknown key id or passed expiry is a miss). Rotation: the previous key is accepted for one TTL window. This is a documented exception to ASVS V14.2.2.
- **Client options set explicitly** (ASVS 5.0 V13.2.6): `connectTimeout`, `commandTimeout` (no default; 500–1000 ms covers TLS and cross-zone latency), `maxRetriesPerRequest` 1–2, `enableOfflineQueue: false` on request paths with `connect()` awaited at start (failure = miss), a bounded `retryStrategy`, `reconnectOnError` for `READONLY` after a failover, `enableReadyCheck: false` when the ACL denies `INFO`.
- **ACL per service** from one template: `user default off`, an allow-list of commands (`-@all` plus only what the adapter uses), no scripting (`EVAL`, `EVALSHA`, `FUNCTION`, `SCRIPT` stay denied), `resetchannels` when pub/sub is unused, the key pattern; a separate health user (`+ping +hello`); a setup user only where `ACL SETUSER`/`CONFIG` exist, removed after setup. The same template renders the local ACL file, the CI setup and the managed-service access strings.
- **Passwords** of at least 32 random bytes from the secret store (the ACL file stores an unsalted SHA-256); read from secret files; never in a URL. Short-lived IAM tokens (ElastiCache) are fetched again before each reconnect and re-sent with `AUTH` before they expire.
- **Persistence off** when the cache holds sensitive values (`--save "" --appendonly no`); `maxmemory` with a `volatile-ttl` or `allkeys-lru` policy and a container memory limit.
- **TLS fails closed**: for a non-loopback host the adapter throws at start without TLS settings; `tls: { servername, ca? }` with verification. Managed services: transit encryption *required* (ElastiCache `TransitEncryptionMode=required`), at-rest encryption with a KMS key, a user group whose `default` user has no rights, all as infrastructure code.

## NEVER

| Anti-pattern | Alternative |
|---|---|
| `KEYS`, `SCAN` over everything, `FLUSHALL`, `FLUSHDB`, `DEBUG`, `CONFIG`, `DUMP`, `MONITOR` from application code | known, prefixed keys; TTL expiry; separate admin tooling |
| `EVAL`, `EVALSHA`, `FUNCTION`, `SCRIPT` from application code | fixed commands; scripting only with an ADR and an ACL change |
| the default user enabled, `+@all` or `~*` for the app | `user default off`; allow-listed commands; prefixed key pattern |
| a write without TTL (`set` without `PX`, `KEEPTTL`, `setnx`, `mset`, `incr`, `hset` without `pexpire`) | `setWithTtl` in the adapter |
| logging a raw iovalkey error (`err.command.args` holds keys and values; `NOPERM` messages name keys) | name and `command.name` only (reference) |
| a sensitive value without decision, TTL and integrity | the sensitive-values rule above |
| a request waiting on Valkey without timeout or offline queue off | `commandTimeout`, `enableOfflineQueue: false`, fallback |
| `rename-command` as access control; short or human passwords | ACL users; 32 random bytes |

## Security rules

- Least privilege and no default credentials for the cache account (ASVS 5.0 V13.2.2, V13.2.3); secrets from a vault or files (V13.3.1).
- Sensitive data in a server-side cache only as a documented exception to V14.2.2, with classification (V14.1.2), TTL purge and integrity; never persisted unencrypted (V14.2.7).
- Network: loopback or a private subnet; TLS with certificate validation and specific CAs for internal endpoints (V12.3.1, V12.3.2, V12.3.4); managed-service certificate names appear in Certificate Transparency logs, so cluster names carry no sensitive data.
- The Lua engine has had remote-code-execution CVEs: scripting stays off unless an ADR accepts it.

## Test rules (TDD)

- Unit tests with a fake client: every write sends `PX` and the prefix; timeout, `NOPERM`, connection refused, `READONLY` and offline give a miss; the outage log appears once a minute (fake clock).
- HMAC tests: an RFC 4231 vector; a tampered value; the same value replayed under another key; expired (injected clock); unknown key id; previous key inside and outside the rotation window; unequal-length MAC returns a miss without throwing.
- Integration tests against a real Valkey on `127.0.0.1` with the project's ACL: the client becomes ready; the app user gets `NOPERM` for `KEYS`, `FLUSHALL`, `CONFIG GET`, `DUMP`, `EVAL`, `FUNCTION` and keys outside its pattern; `CONFIG GET save` is empty (setup user). A unique prefix per run; cleanup by known keys only; tests in one file run serially.
- Timeout test: a TCP stub that accepts and never replies gives a miss within `commandTimeout` plus a generous margin; a stopped server rejects at once.
- ACL parity test: render the template and compare the normalised rules (hash removed) of the ACL file, the CI setup and the access strings.
- CI: a service container starts with the default user open and no arguments on Bitbucket, so a fail-fast setup step creates the setup user, applies the ACL and `CONFIG SET save ""`, switches `default` off and removes the setup user before any test; GitHub Actions can mount the ACL file. TLS tests use `docker run` with `--tls-port`/`--tls-cert-file` and include a wrong-certificate case (nightly).

## Automatic check

- Semgrep scoped to the adapter folder (reference): writes without `PX`, the commands in the NEVER rows, `call`/`sendCommand` with those names; outside it, any import of `iovalkey`. The ACL is the authoritative control; lint is defence in depth. TLS verification disabled: kit rule `kit-tls-verification-disabled` (guardrail-tls-certificates).
- Pipeline policy: the Valkey image is pinned by digest; the ACL parity and `NOPERM` tests run on every pull request.

## References

- `references/acl-and-client.md`: the ACL template and how it is applied locally, in CI and on ElastiCache; the compose health check; iovalkey options; the error serialiser; Semgrep rules.

## Source

- Valkey releases, COPYING and SECURITY.md (github.com/valkey-io/valkey); valkey.io topics acl, persistence, security, eviction and the command pages for INFO, DUMP, KEYS, EVAL, FUNCTION and CONFIG SET; checked 2026-11-26.
- iovalkey 0.4.0 (npm, MIT): `RedisOptions.ts`, `Redis.ts` (ready check sends INFO), `DataHandler.ts` (errors carry command args).
- Amazon ElastiCache docs: in-transit and at-rest encryption, RBAC user groups and access strings, IAM authentication, restricted commands, engine versions.
- guardrail-redis (kit); OWASP ASVS 5.0 (V12, V13, V14); RFC 2104 and RFC 4231; Atlassian KB on arguments to Bitbucket service containers (2026-04-21).
