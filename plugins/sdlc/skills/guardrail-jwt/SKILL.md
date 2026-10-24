---
name: guardrail-jwt
description: >
  Security guardrail for issuing and validating JWTs (access tokens, ID tokens, service tokens):
  signature and algorithm checks, claim validation, JWKS caching and key rotation, lifetimes,
  refresh-token rotation and revocation. Load when writing or reviewing code that creates, parses
  or validates tokens in a project whose CLAUDE.md lists guardrail-jwt as active.
---

# Guardrail: JWT

## MUST — validation (backend)
- Use a maintained library (Python: `PyJWT[crypto]` or `joserfc`; never parse by hand).
- **Algorithm allowlist** matching the IdP (e.g. `RS256`/`ES256`/`EdDSA`); never trust `alg` from the header blindly; `none` always rejected; HS/RS confusion impossible.
- Always validate: signature, `iss` (exact), `aud` (this API), `exp`, `nbf`, `iat` (≤ 60 s clock skew), and where relevant `azp`/`scope`/`typ`.
- Public keys from the IdP's JWKS, cached with a TTL; on an unknown `kid` refresh once (rotation), then reject.
- Validation in one shared dependency (`core/security.py`), used by every protected route.

## MUST — issuing (only when the app issues tokens itself, with an ADR)
- Asymmetric keys; the private key in a secret store/KMS, never in Git or an image.
- Short access tokens (5–15 min); refresh tokens with **rotation and reuse detection** (reuse ⇒ revoke the whole family).
- Key rotation planned and documented; the old key stays in the JWKS until all its tokens have expired.

## NEVER
- Sensitive data (PII, frequently changing permissions) in claims — JWTs are readable.
- Logging tokens (not even partially) or putting them in URLs.
- Accepting expired tokens "for convenience" in another environment.

## Test rules (TDD)
- Tests with locally generated test keys: valid token, wrong signature, `alg: none`, wrong `iss`/`aud`, expired, `nbf` in the future, unknown `kid` (JWKS refresh), missing scope.

## Automatic check
- Semgrep `p/jwt` (incl. `jwt-none-alg`, `unverified-jwt-decode`); gitleaks for private keys.

## Source
New (kit); RFC 8725 (JWT BCP), OWASP JWT Cheat Sheet.
