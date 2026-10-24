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

# Identity architecture

## Questions to answer (via the decision-gate)
1. **Users** — who signs in (employees, customers, partners, machines)? Existing directory (Entra ID / Google Workspace)? Self-service registration?
2. **IdP** —
   | Option | When | Watch out |
   |---|---|---|
   | Keycloak (self-hosted) | full control, data in your own cluster, no licence costs | you operate, patch and run it HA; realm as code |
   | Okta / Auth0 | fast, enterprise features, little operations | cost per user, vendor lock-in, data location |
   | Entra ID | the organisation already runs on Microsoft 365 | B2C/External ID for customers is separate |
   | Zitadel / Authentik | open source, lighter than Keycloak | smaller community |
   Default recommendation: **Keycloak** with your own Kubernetes and employees/customers under your own control; **Entra ID** for internal employees in a Microsoft 365 organisation.
3. **Web client** — **BFF with a session cookie** (recommended) or a pure SPA with tokens in memory (only with a reason).
4. **Mobile** — Authorization Code + PKCE via the system browser; tokens in secure storage; biometrics as unlock of the local session (optional).
5. **APIs** — access tokens with an audience per API; service-to-service via client credentials or workload identity; internal mTLS when the threat model asks for it.
6. **Authorization** — RBAC (roles in the token) for coarse-grained, object-level checks in the service; ABAC/policy engine (OPA/Cedar) only for complex rules.
7. **Multi-tenancy** — none / tenant claim in the token + row filter / separate realms or databases.
8. **MFA and session policy** — mandatory for whom? idle and absolute timeout; step-up for sensitive actions.
9. **Keys and certificates** — signing keys at the IdP with rotation; TLS via cert-manager; pinning on mobile yes/no.
10. **Local and test** — a Keycloak container in compose with a test realm (also when production uses Okta: or an Okta dev tenant).

## Output
- ADRs in app-memory (area `identity`): one per topic (IdP, client pattern, authorization model, tenancy).
- An archify sequence diagram of the login flow per client (web, mobile, service).
- Guardrails activated: `guardrail-oauth2-oidc`, `guardrail-jwt`, `guardrail-tls-certificates`, plus `guardrail-<idp>` — if it does not exist yet, run `/sdlc:add-guardrail <idp>` straight away.
- Threat model updated (spoofing / elevation of privilege).
