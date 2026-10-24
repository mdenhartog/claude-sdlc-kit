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

> De *keuze* (IdP, flow, sessie vs token) maakt `identity-architecture` via de decision-gate. Deze guardrail regelt de *implementatie*. Provider-specifieke regels staan in `guardrail-<idp>` (aangemaakt via guardrail-author).

## MUST
- Volg OAuth 2.0 Security BCP (RFC 9700) / OAuth 2.1: **Authorization Code + PKCE (S256)** voor alle publieke clients (SPA, mobiel); geen implicit flow, geen password grant.
- **Web: BFF-patroon** als standaard — de backend is de OAuth-client, de browser krijgt een `HttpOnly; Secure; SameSite=Lax/Strict` sessiecookie; tokens komen niet in JavaScript. Pure SPA alleen met ADR (dan access-token in geheugen, refresh-token rotatie, korte levensduur).
- **Mobiel**: system browser (`expo-auth-session`/AppAuth), PKCE, tokens in secure storage; geen embedded webview.
- `state` (CSRF) en `nonce` (OIDC replay) altijd genereren en valideren.
- Redirect-URI's exact geregistreerd (geen wildcards); post-logout-redirect idem.
- Scopes minimaal per client; audience per API.
- Service-to-service: client-credentials (of workload identity/mTLS) met eigen client per service, nooit een gebruikerstoken doorgeven zonder token exchange.
- Logout: lokale sessie vernietigen + RP-initiated logout bij de IdP; refresh-tokens intrekken.
- MFA en sessiebeleid (idle/absolute timeout) in de IdP-configuratie, vastgelegd in een ADR.
- IdP-configuratie als code (realm-export, Terraform-provider of API-script) in Git — geen klik-configuratie in productie.

## NEVER
- Tokens in `localStorage`/`sessionStorage`, URL's of logs.
- Client secrets in SPA- of mobiele apps.
- ID-token gebruiken als API-access-token.
- Eigen login/wachtwoordopslag bouwen als er een IdP is gekozen.

## Security-regels
- Tokenvalidatie volgens guardrail-jwt; TLS overal (guardrail-tls-certificates).
- Rate limiting en lockout op login-gerelateerde endpoints van de eigen app (BFF).
- Autorisatie (RBAC/ABAC) in de API op basis van claims/rollen uit het token, plus object-level checks.

## Test-regels (TDD)
- Integratietests tegen een lokale IdP-container (Keycloak in `docker compose`) met test-realm en testgebruikers uit seed.
- Negatieve tests: verkeerde `state`, ontbrekende PKCE, verlopen token, verkeerde audience, verkeerde rol, hergebruikte refresh-token.
- E2E-login-reis in Playwright/Maestro met testaccount.

## Automatische check
- Semgrep custom regels: `localStorage.setItem(` met `token`; `response_type=token`; ontbrekende `code_challenge`.
- ZAP-baseline op staging controleert cookie-flags.

## Bron
Nieuw (kit); gebaseerd op RFC 9700, OAuth 2.1-draft, OWASP ASVS V3/V10, react-frontend-expert §Security (token storage).
