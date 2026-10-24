---
name: threat-model
description: >
  Builds a STRIDE threat model per feature: data classification, assets, actors, trust boundaries
  (with an archify data-flow diagram), threats with likelihood/impact, mitigations and resulting
  security acceptance criteria that become tests. Use in phase 2 of the SDLC for every feature,
  and again when a change crosses a trust boundary, adds personal data, auth, uploads, payments,
  external integrations or new infrastructure.
---

# Threat-model (STRIDE)

## Stappen
1. **Scope** — welke spec/feature, welke componenten (web, mobiel, API, DB, IdP, derde partijen, infra).
2. **Data-classificatie** — per gegeven: publiek / intern / vertrouwelijk / persoonsgegeven / bijzonder persoonsgegeven / geheim (credentials, sleutels). AVG-relevantie noteren.
3. **Data-flow-diagram** met trust boundaries via `archify` (data-flow): browser/app ↔ ingress ↔ API ↔ DB/IdP/externe API.
4. **STRIDE per element dat een grens kruist**:
   - **S**poofing — authenticatie (guardrail-oauth2-oidc, guardrail-jwt)
   - **T**ampering — integriteit, input-validatie, TLS
   - **R**epudiation — audit-logging van wie wat deed
   - **I**nformation disclosure — autorisatie (IDOR), lekken in logs/fouten/URL's, encryptie
   - **D**enial of service — rate limiting, limieten, timeouts, resource quotas
   - **E**levation of privilege — rollen, object-level checks, admin-paden, container/K8s-rechten
5. **Risico** per dreiging: kans (L/M/H) × impact (L/M/H); mitigatie of expliciete acceptatie (acceptatie = ADR, eigenaar = gebruiker).
6. **Security-acceptatiecriteria** — elke mitigatie wordt een Given/When/Then-criterium in de spec (bv. "Given gebruiker A, When A vraagt factuur van B op, Then 404"). Die worden tests in fase 5.
7. Koppel aan **OWASP ASVS L2** (web/API) en **MASVS** (mobiel): noteer de relevante requirement-ids.

## Output: `docs/security/<feature>-stride.md`
```markdown
# Threat-model: <feature>
## Scope · ## Data-classificatie (tabel) · ## Diagram (link archify-HTML)
## Dreigingen
| id | element | STRIDE | dreiging | kans | impact | mitigatie | criterium | ASVS/MASVS |
## Geaccepteerde risico's (met ADR-link)
## Open vragen → decision-gate
```

## Regels
- Een feature zonder threat-model gaat niet naar fase 3.
- "Geen risico" is geen antwoord; minimaal elk STRIDE-type expliciet beoordelen.
- Bij wijziging van een bestaande feature: threat-model bijwerken met een delta-sectie (komt ook in de PR-template).
