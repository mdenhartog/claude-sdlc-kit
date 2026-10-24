---
name: identity-architecture
description: >
  Decision skill for authentication, authorization and SSO architecture: session/BFF versus
  token-based clients, identity provider choice (Keycloak, Okta, Entra ID, Auth0, Zitadel,
  Authentik), OAuth2/OIDC flows per client type, mobile login, service-to-service auth, MFA,
  RBAC/ABAC, multi-tenancy, certificates and key rotation. Produces ADRs and activates the matching
  guardrails. Use when a spec first involves users, login, roles, SSO, API access or tokens, or
  when the identity setup must change.
---

# Identity-architectuur

## Vragen die (via decision-gate) beantwoord moeten worden
1. **Gebruikers** — wie logt in (medewerkers, klanten, partners, machines)? Bestaande directory (Entra ID / Google Workspace)? Self-service registratie?
2. **IdP** —
   | Optie | Wanneer | Let op |
   |---|---|---|
   | Keycloak (self-hosted) | volledige controle, data in eigen cluster, geen licentiekosten | zelf beheren, patchen, HA; realm als code |
   | Okta / Auth0 | snel, enterprise-features, weinig beheer | kosten per gebruiker, vendor lock-in, data-locatie |
   | Entra ID | organisatie draait al op Microsoft 365 | B2C/External ID voor klanten apart |
   | Zitadel / Authentik | open source, lichter dan Keycloak | kleinere community |
   Aanbeveling standaard: **Keycloak** bij eigen K8s en medewerkers/klanten in eigen beheer; **Entra ID** als het om interne medewerkers in een M365-organisatie gaat.
3. **Web-client** — **BFF met sessiecookie** (aanbevolen) of pure SPA met tokens in geheugen (alleen met reden).
4. **Mobiel** — Authorization Code + PKCE via system browser; tokens in secure storage; biometrie als ontgrendeling van de lokale sessie (optioneel).
5. **API's** — access-tokens met audience per API; service-to-service via client-credentials of workload identity; mTLS intern als het threat-model dat vraagt.
6. **Autorisatie** — RBAC (rollen in token) voor grofmazig, object-level checks in de service; ABAC/policy-engine (OPA/Cedar) alleen bij complexe regels.
7. **Multi-tenancy** — geen / tenant-claim in token + rij-filter / aparte realms of databases.
8. **MFA & sessiebeleid** — verplicht voor wie? idle- en absolute timeout; step-up voor gevoelige acties.
9. **Sleutels & certificaten** — signing keys bij de IdP met rotatie; TLS via cert-manager; pinning op mobiel ja/nee.
10. **Lokaal & test** — Keycloak-container in compose met test-realm (ook als productie Okta is: of Okta-dev-tenant).

## Output
- ADR's in app-memory (area `identity`): één per onderwerp (IdP, client-patroon, autorisatiemodel, tenancy).
- archify-sequencediagram van de loginflow per client (web, mobiel, service).
- Guardrails geactiveerd: `guardrail-oauth2-oidc`, `guardrail-jwt`, `guardrail-tls-certificates`, plus `guardrail-<idp>` — bestaat die nog niet, dan direct `/sdlc:add-guardrail <idp>`.
- Threat-model bijgewerkt (spoofing / elevation of privilege).
