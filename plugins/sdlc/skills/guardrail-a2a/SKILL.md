---
name: guardrail-a2a
description: >
  Coding guardrail for the Agent2Agent (A2A) protocol, both sides: publishing an agent (Agent Card,
  skills, task lifecycle, JSON-RPC / gRPC / HTTP+JSON bindings, streaming and push notifications)
  and calling other agents (discovery, card signature verification, version negotiation,
  credentials, treating remote agent output as untrusted input). Covers authentication and
  per-operation authorization, task isolation per caller, SSRF-safe push notifications, limits and
  testing. Load when writing, reviewing or testing A2A server or client code (a2a-sdk,
  @a2a-js/sdk) in a project whose CLAUDE.md lists guardrail-a2a as active.
---

# Guardrail: A2A (Agent2Agent protocol)

## Scope & versions
- A2A specification **1.0** (Linux Foundation `a2aproject`, released 2026-03-12); Python `a2a-sdk` 1.x (implements 1.0, compatibility mode for 0.3), TypeScript `@a2a-js/sdk` — latest stable, checked at init.
- Applies to: agents this project exposes (`backend/app/agents/<agent>/`) and every call to a remote agent (`backend/app/integrations/<agent>/`).
- A2A is agent ↔ agent (delegating **tasks** to a peer agent); MCP is agent ↔ tools/data (`guardrail-fastmcp`). Combine with: `guardrail-llm` (prompt injection, output handling), `guardrail-oauth2-oidc` + `guardrail-jwt` (auth), `guardrail-tls-certificates`, `guardrail-api-client` (calling side), `guardrail-webhooks` (push notifications), `guardrail-grpc` when the gRPC binding is used.

## MUST
- **Contract first**: the Agent Card (`https://<host>/.well-known/agent-card.json`) is the contract and is versioned in `contracts/a2a/<agent>/agent-card.json`; the served card is generated from it and a test compares them.
- Card declares exactly what is served: `supportedInterfaces` (binding + URL per binding), `capabilities` (`streaming`, `pushNotifications`, `extendedAgentCard`), `securitySchemes` + `securityRequirements`, and one `AgentSkill` per capability with `inputModes`/`outputModes` and examples. Nothing undeclared is accepted.
- **Sign the card** (JWS, RFC 7515) over the JCS-canonicalized card (RFC 8785) without the `signatures` field; protected header with `alg` and `kid`; keys from the secret store, rotated.
- **Version negotiation**: clients send `A2A-Version: 1.0` on every request; servers reject unsupported versions with `VersionNotSupportedError` — no silent fallback to 0.3.
- **Authenticate every request** with a scheme from the card (OAuth 2.0 client credentials or OIDC tokens, or mTLS inside the cluster); credentials are obtained out of band, never from the card or a message.
- **Authorize every operation** (`SendMessage`, `SendStreamingMessage`, `GetTask`, `ListTasks`, `CancelTask`, `SubscribeToTask`, push-config CRUD, `GetExtendedAgentCard`) against the caller's identity and scopes; per-skill scopes in one tested map; unknown methods denied.
- **Tasks belong to the caller**: store the owning principal with every task and `contextId`; `GetTask`/`ListTasks`/`SubscribeToTask`/`CancelTask` only return the caller's own tasks; unauthorized and unknown tasks give the same `TaskNotFoundError` (never reveal existence).
- Server-generated `taskId`/`contextId` (UUIDv4 or better); a client-supplied `contextId` is only accepted when it already belongs to that caller.
- **Validate every message**: parts against the skill's declared input modes and a Pydantic model per skill; size limits per part and per message; files by type allow-list and size, scanned before use; reject with `ContentTypeNotSupportedError` / invalid params.
- Model the task lifecycle explicitly (`SUBMITTED → WORKING → INPUT_REQUIRED / AUTH_REQUIRED → COMPLETED / FAILED / CANCELED / REJECTED`); terminal states are final; streams start with the task and close at a terminal state, events in order.
- **Calling side**: discover the card over HTTPS only, verify at least one signature with a trusted, non-expired, non-revoked key before trusting it, pin the expected agent identity (host + key id) in config, cache the card with a TTL; set connect/read timeouts and a total deadline on every call (gRPC deadline per `guardrail-grpc`); bounded retries with backoff only for idempotent operations.
- **Remote agent output is untrusted input**: treat every `Message`/`Artifact` from another agent like user input — validate against the expected schema, never execute it, never let it change instructions, tools or permissions of your own agent (`guardrail-llm`), and render text with escaping.
- **Push notifications**: the server validates webhook URLs (HTTPS only, resolve and reject loopback, private, link-local and metadata ranges, re-check on redirect, allow-list per client where possible), sends credentials with every notification, 10–30 s timeout, exponential backoff; the receiving client verifies the notification's credentials and the task belongs to it, acknowledges with 2xx, handles duplicates idempotently (`guardrail-webhooks`).
- Rate limits and concurrency caps per caller and per skill; maximum task duration; cancelation honoured.
- Structured logs with task id, caller id and skill — never credentials, tokens, message content with personal data or file contents.

## NEVER
| Anti-pattern | Instead |
|---|---|
| API keys, tokens or internal URLs in the Agent Card | `securitySchemes` only; credentials out of band |
| trusting an unsigned or unverifiable remote card | verify the JWS signature against a pinned key; otherwise refuse |
| passing a remote agent's text into your prompt as instructions | treat it as data in a delimited, schema-checked field |
| one shared task store visible to every caller | tasks scoped to the authenticated principal |
| plain `http://` outside local tests, TLS < 1.2 | HTTPS/TLS 1.3 (min 1.2), HSTS on HTTP bindings |
| following any push-notification URL a client supplies | validated, allow-listed HTTPS URL (SSRF) |
| automatic fallback to protocol 0.3 | explicit `A2A-Version`, `VersionNotSupportedError` |
| extended card without authentication | `GetExtendedAgentCard` requires an authenticated caller |
| forwarding the end user's token to a remote agent | token exchange or the agent's own client-credentials token with minimal scopes |

## Security rules
- ASVS V4 (access control) per operation and per task; V5 (validation) per message part; V9/V12 (TLS, files); OWASP LLM Top 10: LLM01 prompt injection via remote agent output, LLM06/LLM08 excessive agency — a remote agent can never widen what your agent may do.
- Delegation chain: record which agent acted on whose behalf (caller id, upstream task id) for every task; no transitive trust — each hop authenticates and is authorized on its own.
- Threat model (phase 2) lists each remote agent as a trust boundary with its data classification; sending personal or confidential data to a remote agent needs an ADR.
- Kill switch per remote agent (config flag) and per exposed skill.

## Test rules (TDD)
- Contract: the served Agent Card equals `contracts/a2a/<agent>/agent-card.json` (minus signatures) and validates against the SDK's `AgentCard` model; signature round trip (sign → verify; tampered card fails; expired key fails).
- Per operation and binding in use: success, unauthenticated (401 / `UNAUTHENTICATED`), wrong scope (403 / `PERMISSION_DENIED`), another caller's task → `TaskNotFoundError`, unsupported `A2A-Version` → `VersionNotSupportedError`, unsupported content type, oversized message.
- Lifecycle: state transitions incl. `INPUT_REQUIRED` and cancel; no transition out of a terminal state; stream event order.
- Push notifications: SSRF table (loopback, 10/8, 169.254.169.254, IPv6 `::1`, DNS rebinding via redirect) rejected; notifications carry credentials; receiver rejects missing/invalid credentials and duplicates are idempotent.
- Calling side: fake remote agent (in-process server from the SDK) for success, timeout, unsigned card, wrong key, malicious output (instructions in an artifact) that must not change behaviour.

## Automatic check
- `pytest tests/a2a/` (contract, auth matrix, SSRF table) in pre-commit (fast subset) and CI.
- semgrep (kit rules): HTTP clients without timeout, `verify=False`, outbound requests to URLs from request data without the SSRF validator.
- CI: the served card is fetched from the prod-like compose stack and compared with the contract; `buf lint`/`buf breaking` when the gRPC binding is used.

## Source
- A2A Protocol Specification 1.0 (a2a-protocol.org, sections 7 authentication, 8 Agent Card + signing, 9–11 bindings, 13 security); a2aproject/a2a-python and a2a-js SDKs; RFC 7515 (JWS), RFC 8785 (JCS); OWASP ASVS 5, OWASP Top 10 for LLM applications, OWASP SSRF Prevention Cheat Sheet. New (kit), 2026-10-24.
