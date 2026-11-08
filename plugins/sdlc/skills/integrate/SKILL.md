---
name: integrate
description: Connect two applications through an API — contract first, both sides generated and secured, mocks, contract tests and fuzzing, versioning. Styles - REST/JSON, gRPC, events, webhooks.
argument-hint: "<provider> <consumer> [rest|grpc|events|webhook]"
disable-model-invocation: true
---
Run the skill `api-integration` for: $ARGUMENTS

1. Recall integration ADRs and component entries via `app-memory`; check whether a contract already exists in `contracts/`.
2. Intake and style choice; stop at the `decision-gate` only for decisions without an ADR.
3. Write the contract, lint it, and run the round table (architect, security-architect, qa-strategist) before generating code.
4. Activate the matching guardrails (`guardrail-openapi` / `guardrail-grpc` / `guardrail-async-events` / `guardrail-webhooks` / `guardrail-a2a` + always `guardrail-api-client`) in CLAUDE.md and `.sdlc/project.json`.
5. Generate provider and consumer code, then build both sides test-first (backend-dev / frontend-dev / mobile-dev), consumer against the mock.
6. Add contract tests, fuzzing and the breaking-change gate to CI; update the threat model and `docs/memory/components/<api>.md`.
7. Report: contract path, ADRs, generated parts, tests and their results.
