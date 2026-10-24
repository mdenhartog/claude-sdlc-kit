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
- `model_config = ConfigDict(...)`, nooit `class Config`.
- Aparte schema's per richting: `XCreate`, `XUpdate` (alle velden `X | None`), `XResponse` (`from_attributes=True`).
- **Mutatie-schema's (POST/PUT/PATCH) hebben `extra="forbid"`** — anders verdwijnen velden als `confirm_*`/`force`/`dry_run` stil.
- Value-objects `frozen=True`; status/type-velden als `str`-Enum.
- Beperk input: `Field(min_length=, max_length=, ge=, le=, pattern=)`; e-mail via `EmailStr`; URL's via `HttpUrl` + allowlist waar relevant.
- Alle configuratie via `BaseSettings` met getypeerde velden, `SecretStr` voor geheimen, validatie bij opstart (fail fast).
- Nieuwe `@model_validator` op settings: grep de hele testtree op `Settings(` en herstel fixtures in dezelfde wijziging.

## NEVER
- Dicts ongevalideerd doorgeven tussen lagen.
- `model_construct()` op externe input (slaat validatie over).
- Geheimen loggen via `model_dump()` — gebruik `SecretStr` en `exclude`.
- `Any` als veldtype zonder reden.

## Security-regels
- Validatie gebeurt aan de grens (schema), nooit pas in de service.
- Response-schema's bevatten alleen velden die de client mag zien (geen wachtwoord-hash, interne ids, tokens).
- Productie-validator op settings weigert placeholder-secrets en debug-modus.

## Test-regels (TDD)
- Per schema: geldige input, elke constraint-overschrijding, onbekend veld (422 bij `forbid`).
- Hypothesis-strategieën uit schema's voor property-based tests (guardrail-pytest).

## Automatische check
- pyright strict met pydantic-plugin; Semgrep custom regel: request-model zonder `extra="forbid"`.

## Bron
python-backend-expert §Typing (Pydantic), anti-pattern `extra='forbid'`, §Quick Decision Rules (Schema, Config), §Test & Import Maintenance (validators); references/patterns.md (schemas, config).
