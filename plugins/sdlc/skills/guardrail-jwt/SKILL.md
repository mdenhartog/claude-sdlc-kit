---
name: guardrail-jwt
description: >
  Security guardrail for issuing and validating JWTs (access tokens, ID tokens, service tokens):
  signature and algorithm checks, claim validation, JWKS caching and key rotation, lifetimes,
  refresh-token rotation and revocation. Load when writing or reviewing code that creates, parses
  or validates tokens in a project whose CLAUDE.md lists guardrail-jwt as active.
---

# Guardrail: JWT

## MUST — validatie (backend)
- Gebruik een onderhouden library (Python: `PyJWT[crypto]` of `joserfc`; niet zelf parsen).
- **Algoritme-allowlist** passend bij de IdP (bv. `RS256`/`ES256`/`EdDSA`); `alg` uit de header nooit blind vertrouwen; `none` altijd geweigerd; HS/RS-verwarring onmogelijk maken.
- Valideer altijd: handtekening, `iss` (exact), `aud` (deze API), `exp`, `nbf`, `iat` (met ≤ 60 s clock skew), en waar relevant `azp`/`scope`/`typ`.
- Publieke sleutels via JWKS van de IdP, gecachet met TTL; bij onbekende `kid` één keer verversen (rotatie), daarna weigeren.
- Validatie in één gedeelde dependency (`core/security.py`), gebruikt door elke beveiligde route.

## MUST — uitgifte (alleen als de app zelf tokens uitgeeft, met ADR)
- Asymmetrische sleutels; private key in een secret store/KMS, nooit in Git of image.
- Access-tokens kort (5–15 min); refresh-tokens met **rotatie en hergebruikdetectie** (hergebruik ⇒ hele familie intrekken).
- Sleutelrotatie gepland en gedocumenteerd; oude sleutel blijft in JWKS tot alle tokens verlopen zijn.

## NEVER
- Gevoelige data (PII, rechten die vaak wijzigen) in claims — JWT's zijn leesbaar.
- Tokens loggen (ook niet gedeeltelijk) of in URL's zetten.
- Verlopen tokens accepteren "voor het gemak" in een andere omgeving.

## Test-regels (TDD)
- Tests met lokaal gegenereerde testsleutels: geldig token, verkeerde handtekening, `alg: none`, verkeerde `iss`/`aud`, verlopen, `nbf` in toekomst, onbekende `kid` (JWKS-refresh), ontbrekende scope.

## Automatische check
- Semgrep `p/jwt` (o.a. `jwt-none-alg`, `unverified-jwt-decode`); gitleaks op private keys.

## Bron
Nieuw (kit); RFC 8725 (JWT BCP), OWASP JWT Cheat Sheet.
