---
name: guardrail-oauth2-oidc
description: >
  Security guardrail for implementing OAuth 2.x / OpenID Connect and SSO in web (SPA/BFF), mobile
  and backend services: flows, PKCE, state/nonce, redirect URIs, scopes, token storage, logout and
  service-to-service auth. Provider-neutral (Keycloak, Okta, Entra ID, Auth0, Zitadel). Load when
  implementing or reviewing login, SSO, token handling or API authorization in a project whose
  CLAUDE.md lists guardrail-oauth2-oidc as active.
---

# Guardrail: OAuth 2 / OIDC / SSO

> The *choice* (IdP, flow, session vs token) is made by `identity-architecture` via the decision-gate. This guardrail governs the *implementation*. Provider-specific rules live in `guardrail-<idp>` (created via guardrail-author).

## MUST
- Follow the OAuth 2.0 Security BCP (RFC 9700) / OAuth 2.1: **Authorization Code + PKCE (S256)** for all public clients (SPA, mobile); no implicit flow, no password grant.
- **Web: the BFF pattern** by default — the backend is the OAuth client, the browser gets an `HttpOnly; Secure; SameSite=Lax/Strict` session cookie; tokens never reach JavaScript. A pure SPA only with an ADR (then access token in memory, refresh-token rotation, short lifetime).
- **Mobile**: system browser (`expo-auth-session`/AppAuth), PKCE, tokens in secure storage; no embedded web view.
- Always generate and validate `state` (CSRF) and `nonce` (OIDC replay).
- Redirect URIs registered exactly (no wildcards); the same for post-logout redirects.
- Minimal scopes per client; an audience per API.
- Service-to-service: client credentials (or workload identity/mTLS) with its own client per service; never pass a user token on without token exchange.
- Logout: destroy the local session + RP-initiated logout at the IdP; revoke refresh tokens.
- MFA and session policy (idle/absolute timeout) in the IdP configuration, recorded in an ADR.
- IdP configuration as code (realm export, Terraform provider or API script) in Git — no click configuration in production.

## NEVER
- Tokens in `localStorage`/`sessionStorage`, URLs or logs.
- Client secrets in SPA or mobile apps.
- Using the ID token as an API access token.
- Building your own login/password storage once an IdP has been chosen.

## Security rules
- Token validation per guardrail-jwt; TLS everywhere (guardrail-tls-certificates).
- Rate limiting and lockout on the app's own login-related endpoints (BFF).
- Authorization (RBAC/ABAC) in the API based on claims/roles from the token, plus object-level checks.

## Test rules (TDD)
- Integration tests against a local IdP container (Keycloak in `docker compose`) with a test realm and test users from seed data.
- Negative tests: wrong `state`, missing PKCE, expired token, wrong audience, wrong role, reused refresh token.
- An e2e login journey in Playwright/Maestro with a test account.

## Automatic check
- Semgrep kit rule `kit-token-in-web-storage`; custom rules for `response_type=token` and a missing `code_challenge`.
- The ZAP baseline on staging checks cookie flags.

## Source
New (kit); based on RFC 9700, the OAuth 2.1 draft, OWASP ASVS V3/V10, react-frontend-expert §Security (token storage).
