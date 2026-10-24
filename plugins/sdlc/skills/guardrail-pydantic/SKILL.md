---
name: guardrail-pydantic
description: >
  Coding guardrail for Pydantic v2 and pydantic-settings: request/response schemas, validation at
  the boundary, strictness, extra-field handling and typed configuration. Load when defining or
  reviewing schemas, validators or settings classes in a project whose CLAUDE.md lists
  guardrail-pydantic as active.
---

# Guardrail: Pydantic v2 & pydantic-settings

## MUST
- `model_config = ConfigDict(...)`, never `class Config`.
- Separate schemas per direction: `XCreate`, `XUpdate` (all fields `X | None`), `XResponse` (`from_attributes=True`).
- **Mutation schemas (POST/PUT/PATCH) have `extra="forbid"`** — otherwise fields like `confirm_*`/`force`/`dry_run` disappear silently.
- Value objects `frozen=True`; status/type fields as a `str` Enum.
- Constrain input: `Field(min_length=, max_length=, ge=, le=, pattern=)`; e-mail via `EmailStr`; URLs via `HttpUrl` + allowlist where relevant.
- All configuration via `BaseSettings` with typed fields, `SecretStr` for secrets, validated at start-up (fail fast).
- A new `@model_validator` on settings: grep the whole test tree for `Settings(` and fix fixtures in the same change.

## NEVER
- Pass unvalidated dicts between layers.
- `model_construct()` on external input (skips validation).
- Log secrets via `model_dump()` — use `SecretStr` and `exclude`.
- `Any` as a field type without a reason.

## Security rules
- Validation happens at the boundary (schema), never only in the service.
- Response schemas contain only fields the client may see (no password hash, internal ids, tokens).
- A production validator on settings rejects placeholder secrets and debug mode.

## Test rules (TDD)
- Per schema: valid input, every constraint violation, unknown field (422 with `forbid`).
- Hypothesis strategies from schemas for property-based tests (guardrail-pytest).

## Automatic check
- pyright strict; Semgrep kit rule `kit-mutation-schema-without-forbid`.

## Source
python-backend-expert §Typing (Pydantic), anti-pattern `extra='forbid'`, §Quick Decision Rules (Schema, Config), §Test & Import Maintenance (validators); references/patterns.md (schemas, config).
