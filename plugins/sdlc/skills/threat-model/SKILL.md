---
name: threat-model
description: >
  Builds a STRIDE threat model per feature: data classification, assets, actors, trust boundaries
  (with an archify data-flow diagram), threats with likelihood/impact, mitigations and resulting
  security acceptance criteria that become tests. Use in phase 2 of the SDLC for every feature,
  and again when a change crosses a trust boundary, adds personal data, auth, uploads, payments,
  external integrations or new infrastructure.
---

# Threat model (STRIDE)

## Steps
1. **Scope** — which spec/feature, which components (web, mobile, API, DB, IdP, third parties, infra).
2. **Data classification** — per data item: public / internal / confidential / personal data / special-category personal data / secret (credentials, keys). Note GDPR relevance.
3. **Data-flow diagram** with trust boundaries via `archify` (data flow): browser/app ↔ ingress ↔ API ↔ DB/IdP/external API.
4. **STRIDE per element that crosses a boundary**:
   - **S**poofing — authentication (guardrail-oauth2-oidc, guardrail-jwt)
   - **T**ampering — integrity, input validation, TLS
   - **R**epudiation — audit logging of who did what
   - **I**nformation disclosure — authorization (IDOR), leaks in logs/errors/URLs, encryption
   - **D**enial of service — rate limiting, limits, timeouts, resource quotas
   - **E**levation of privilege — roles, object-level checks, admin paths, container/K8s permissions
5. **Risk** per threat: likelihood (L/M/H) × impact (L/M/H); mitigation or explicit acceptance (acceptance = ADR, owner = the user).
6. **Security acceptance criteria** — every mitigation becomes a Given/When/Then criterion in the spec (e.g. "Given user A, When A requests invoice of B, Then 404"). They become tests in phase 5.
7. Map to **OWASP ASVS L2** (web/API) and **MASVS** (mobile): note the relevant requirement ids.

## Output: `docs/security/<feature>-stride.md`
```markdown
# Threat model: <feature>
## Scope · ## Data classification (table) · ## Diagram (link to archify HTML)
## Threats
| id | element | STRIDE | threat | likelihood | impact | mitigation | criterion | ASVS/MASVS |
## Accepted risks (with ADR link)
## Open questions → decision-gate
```

## Rules
- A feature without a threat model does not go to phase 3.
- "No risk" is not an answer; assess at least every STRIDE type explicitly.
- When changing an existing feature: update the threat model with a delta section (also part of the PR template).
