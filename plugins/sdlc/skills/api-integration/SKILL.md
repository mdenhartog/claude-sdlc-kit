---
name: api-integration
description: >
  Contract-first workflow for letting two applications talk to each other through an API — REST/JSON
  (OpenAPI), gRPC/Connect (Protobuf), asynchronous events (AsyncAPI + CloudEvents) or signed
  webhooks. Designs one contract, generates and secures BOTH sides (server/provider and
  client/consumer), adds mocks, contract tests, fuzzing, resilience and versioning, and records the
  choices as ADRs. Use whenever the user wants to connect two systems, expose or consume an API,
  add an integration, define a webhook or event, or runs /sdlc:integrate.
---

# API integration (contract-first, secure on both sides)

One contract is the single source of truth. Both sides are generated from it and tested against it, so the client and the server can never drift apart silently.

## 1. Intake (ask what is not known; use decision-gate for choices)
- **Parties**: which application is the *provider* (server) and which the *consumer* (client)? Do we own both? Is one a third party?
- **Interaction**: request/response, server streaming, bidirectional streaming, fire-and-forget event, push to a third party, bulk/file.
- **Trust boundary**: same cluster / same organisation / partner / public internet.
- **Data**: classification of every field (threat-model); PII, secrets, money.
- **Load**: calls per second, payload size, latency budget, ordering, delivery guarantee.

## 2. Choose the style (decision-gate area `api-style`)
| Situation | Recommended | Contract | Guardrail |
|---|---|---|---|
| Web/mobile client, partner or public API, CRUD | **REST + JSON** | OpenAPI 3.1 | `guardrail-openapi` |
| Internal service-to-service, high throughput, streaming, strict typing | **gRPC** (or Connect for browser reach) | `.proto` + Buf | `guardrail-grpc` |
| Decoupled, many subscribers, eventual consistency, spikes | **Events** on a broker | AsyncAPI 3 + CloudEvents | `guardrail-async-events` |
| Delegate a task to another AI agent, or let other agents call yours (multi-turn, long-running, streaming) | **A2A** (Agent2Agent 1.0) — tools and data for one agent stay MCP (`guardrail-fastmcp`) | Agent Card (`contracts/a2a/<agent>/agent-card.json`), signed | `guardrail-a2a` (+ `guardrail-grpc` for its gRPC binding) |
| Notify a third party / receive from a SaaS | **Webhooks** | OpenAPI 3.1 `webhooks` + Standard Webhooks | `guardrail-webhooks` |
| Flexible read queries for many UIs | GraphQL — only with an ADR (adds a guardrail via `/sdlc:add-guardrail graphql`) | SDL | — |

Always also active for every consumer: `guardrail-api-client`. Deeper middleware topics (Kafka on Kubernetes, KEDA, Dapr, gateways, service mesh, outbox, sagas): skill `integration-expert`.

## 3. Write the contract first
- Location: `contracts/<api-name>/` in the **provider's** repository (consumers pin a version), e.g. `contracts/orders/openapi.yaml`, `contracts/orders/v1/orders.proto`, `contracts/orders/asyncapi.yaml`.
- Every operation defines: purpose, auth requirement and scopes, request and response schemas with **limits** (max lengths, max items, ranges, formats), error model, idempotency, pagination, rate-limit headers, examples.
- Round table (`adversarial-review` part A) with architect, security-architect and qa-strategist reviews the contract **before** code is generated. The moderator's result becomes an ADR (`area: integration`).
- Lint: Spectral with the OWASP API security ruleset (OpenAPI/AsyncAPI) or `buf lint` (Protobuf). The lint runs in pre-commit and CI.

## 4. Security profile — applied to BOTH sides
| Concern | Provider (server) | Consumer (client) |
|---|---|---|
| Transport | TLS 1.2+; mTLS inside the cluster when the threat model asks for it | verify certificates, never disable; pin only on mobile |
| Authentication | validate tokens (`guardrail-jwt`): OAuth2 client-credentials for machines, user tokens via `guardrail-oauth2-oidc`; webhooks: HMAC signature | obtain tokens via client-credentials, cache until expiry, never log; sign webhooks |
| Authorization | scope per operation **and** object-level checks | request minimal scopes |
| Input | validate against the contract (generated models, `extra="forbid"` / `additionalProperties: false`), size limits | **validate responses** against the contract too — the other side is untrusted |
| Abuse | rate limiting, quotas, payload limits, pagination caps | respect `429`/`Retry-After`, back off |
| Replay & duplicates | idempotency keys for mutations; webhook timestamp + id window | send idempotency keys; retry only idempotent operations |
| Errors | RFC 9457 problem+json / gRPC status + details, no internals | map errors to domain exceptions; never show raw upstream errors |
| Privacy | no PII in URLs, query strings or logs; field-level redaction | same |
| Observability | W3C `traceparent`, correlation id, per-operation metrics | propagate `traceparent`, measure latency and error rate per dependency |
| SSRF | outbound URLs (webhooks/callbacks) against an allowlist, no internal IPs | base URL from config, never from input |

Each row becomes acceptance criteria in the spec (security type) and therefore tests.

## 5. Generate both sides (latest stable tool versions, checked at generation time)
| Style | Provider (Python / FastAPI) | Consumer (TypeScript web/mobile) | Consumer (Python) |
|---|---|---|---|
| REST | Pydantic models via `datamodel-code-generator`; FastAPI routes implement them; test that the app's OpenAPI equals the contract (`oasdiff`) | `openapi-typescript` types + `openapi-fetch` client, wrapped in TanStack Query hooks with Zod validation | `openapi-python-client` or generated Pydantic models + `httpx` |
| gRPC | `buf generate` → Python stubs (`grpcio`), server interceptors for auth, deadlines, logging | Connect (`@connectrpc/connect-web`) for browser; `@connectrpc/connect-node` for Node | `grpcio` stubs with client interceptors |
| Events | Pydantic models from AsyncAPI/JSON Schema; producer via outbox | consumer models generated from the same schemas | idempotent consumer with DLQ |
| Webhooks | sender: Standard Webhooks signing; receiver endpoint verifies signature before parsing | — | receiver library verifies signature |

Generated code lives in a clearly marked folder (`generated/`), is never edited by hand and is regenerated by one command (`make contracts` / `pnpm contracts`). A contract change ⇒ regenerate ⇒ the compiler and tests show every affected call site.

## 6. Test both sides against the contract
- **Mock for the consumer**: Prism (OpenAPI) or a generated in-process fake (gRPC) so the consumer can be built test-first before the provider exists.
- **Provider verification**: Schemathesis property-based tests from the OpenAPI contract (also finds 500s and validation gaps — security value), gRPC: contract tests per RPC incl. deadline and auth failures.
- **Consumer-driven contracts** (Pact) only when several independent consumers exist (ADR).
- **Breaking-change gate** in CI: `oasdiff breaking` / `buf breaking` against the last released contract. A breaking change requires a new major version (`/v2`, `orders.v2`) per `rebuild-not-patch`, with a deprecation and sunset date for the old one.
- Security tests on both sides: missing/invalid token, wrong scope, other tenant's object, oversized payload, replayed webhook, tampered signature, slow upstream (timeout), upstream 5xx (circuit breaker opens).

## 7. Deliverables (Definition of Done)
1. Contract in `contracts/<api>/` + lint green.
2. ADRs: style, auth method, versioning (via app-memory).
3. Threat-model delta for the new trust boundary.
4. Generated provider skeleton and consumer client(s), wired into the app.
5. Mock server + contract tests + fuzzing + breaking-change check in CI.
6. Resilience on the consumer (timeouts, retries, circuit breaker) and limits on the provider.
7. Short integration README in `contracts/<api>/README.md`: owner, version, environments, auth setup, example call.
8. A component entry in `docs/memory/components/<api>.md`.

## 8. Fast path for a new connection
`/sdlc:integrate <provider> <consumer> [style]` runs steps 1–7 with the defaults (REST + OAuth2 client-credentials + problem+json + cursor pagination + idempotency keys) and only stops for the decisions that have no ADR yet.
