---
name: guardrail-grpc
description: >
  Coding guardrail for gRPC and Connect APIs defined in Protobuf: package and versioning layout,
  field numbering and evolution, Buf lint/breaking/generate, deadlines, auth interceptors on both
  sides, TLS/mTLS, message limits, error details, health checking and testing. Load when writing or
  reviewing .proto files, gRPC servers or clients in a project whose CLAUDE.md lists guardrail-grpc
  as active.
---

# Guardrail: gRPC / Connect (Protobuf)

## Scope & versions
proto3, Buf CLI (`buf.yaml`, `buf.gen.yaml`), Python `grpcio` (+ `grpcio-health-checking`), TypeScript via Connect (`@connectrpc/connect`). Contracts in `contracts/<api>/<package>/v1/*.proto`.

## MUST
- Package per API and major version: `package orders.v1;`; directory mirrors the package.
- Request/response message per RPC (`GetOrderRequest`/`GetOrderResponse`), never bare scalars or `google.protobuf.Empty` as long-term contract.
- Field numbers are forever: deleted fields become `reserved` (number **and** name); never reuse.
- Enums start with `*_UNSPECIFIED = 0`.
- Validation rules with `protovalidate` (`buf.validate`) on every field: lengths, ranges, required.
- **Client sets a deadline on every call**; server propagates the remaining deadline downstream.
- Auth via interceptors on both sides: client attaches the bearer token (client-credentials) or uses mTLS; server interceptor validates (guardrail-jwt) and checks per-method scopes.
- Errors with canonical status codes + `google.rpc.ErrorInfo`/`BadRequest` details; no stack traces.
- Max receive/send message size set explicitly; streaming RPCs have flow-control and an idle timeout.
- Standard health service (`grpc.health.v1`) for Kubernetes probes; server reflection **off** in production.

## NEVER
| Anti-pattern | Instead |
|---|---|
| change a field's type or number | add a new field, reserve the old one |
| `required`-like semantics through comments only | protovalidate rules |
| calls without deadline | explicit deadline |
| plaintext (`insecure_channel`) outside local tests | TLS / mTLS |
| one giant `Service` for everything | one service per bounded context |

## Security rules
- TLS everywhere; mTLS inside the cluster when the threat model asks for it (guardrail-tls-certificates).
- Per-method authorization map in code, tested; unknown methods denied.
- Limit concurrent streams and message size (DoS).

## Test rules (TDD)
- In-process server (`grpc.aio.server` on a random port / Connect router) with real interceptors; test success, invalid argument, unauthenticated, permission denied, deadline exceeded per RPC.
- Consumer tests against a fake server implementing the generated service interface.

## Automatic check
- `buf format -d --exit-code`, `buf lint`, `buf breaking --against '.git#branch=main'` in pre-commit/CI; `buf generate` output must be up to date (CI diff check).

## Source
New (kit); Buf style guide, gRPC deadlines/auth guides, Google AIP error model, integration-expert §API style.
