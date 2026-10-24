---
name: secure-by-design
description: >
  Always-on security principles for designing and building with this kit: OWASP ASVS L2 baseline,
  least privilege, secure defaults, validation at boundaries, secrets handling, authentication and
  authorization rules, privacy (GDPR), supply chain and the layered testing cadence (commit,
  feature/PR, release). Use in every SDLC phase, for every design decision and code change, and
  when the user asks whether something is secure.
---

# Secure by design

## Principes
1. **Least privilege** — elke gebruiker, service, token, container en CI-job krijgt alleen wat nodig is.
2. **Secure defaults** — veilig is de standaard; onveilig vraagt een expliciete, gedocumenteerde keuze (ADR).
3. **Validatie aan de grens** — alle input wordt gevalideerd waar hij binnenkomt (schema's), output wordt gecodeerd waar hij uitgaat.
4. **Defense in depth** — UI-checks zijn UX; de API autoriseert altijd zelf, ook object-level.
5. **Fail closed** — bij fout of twijfel: weigeren, loggen, generieke melding.
6. **Geen geheimen in code, images, logs of URL's** — secret store + External Secrets; gitleaks overal.
7. **Privacy by design** — dataminimalisatie, bewaartermijnen, PII gemarkeerd en versleuteld waar nodig, verwerkingen in het threat-model.
8. **Supply chain** — alleen gelicenseerde, onderhouden dependencies; lockfiles; SBOM; ondertekende images; Renovate.

## Baseline (OWASP ASVS L2 — verkort)
- Authenticatie en sessies via de gekozen IdP (identity-architecture), MFA beschikbaar, veilige cookies.
- Autorisatie per route én per object; deny by default.
- Parametrized queries; geen dynamische code-executie op input.
- Security-headers (CSP zonder unsafe-inline, HSTS, nosniff, frame-ancestors, Referrer-Policy).
- Rate limiting op auth en schrijfacties; limieten op body-grootte, paginatie en uploads.
- Uploads: type/grootte valideren, buiten webroot, virus-scan als het threat-model dat vereist.
- Audit-logging van security-relevante acties (wie, wat, wanneer) zonder gevoelige data.
- Foutmeldingen zonder stacktraces of interne details.

## Gelaagde toetsing (verplicht)
| Wanneer | Wat |
|---|---|
| Elke commit (pre-commit + Claude-hooks) | ruff/bandit, eslint, tsc, gitleaks, semgrep op gewijzigde bestanden, hadolint |
| Elke feature/PR (CI + fase 2/6) | volledige semgrep (OWASP), pip-audit, pnpm audit, Trivy (image + config), checkov/kube-linter, threat-model-delta, red-team + security-reviewer |
| Elke release (fase 9) | OWASP ZAP baseline/full tegen staging, `blackbox-pentest`, MobSF bij mobiel, Trivy k8s |

## Accepted risk (only when no fix exists)
A vulnerable dependency without a patched version may only be accepted **mitigated, scoped and time-boxed**: entry in `.sdlc/accepted-advisories.json` (advisory id, package, `allowedPaths`, mitigations, ADR, `expires` ≤ 30 days) + accepted-risk ADR approved by the user. `scripts/audit.mjs` fails on anything else, on expiry, on spread outside the allowed paths, and as soon as a patched version exists.

## Wanneer stoppen en vragen (decision-gate)
Nieuwe gegevensklasse (PII/bijzonder), nieuwe externe partij, nieuwe authenticatiemethode, publieke endpoint zonder auth, geaccepteerd risico, afwijking van een guardrail.
