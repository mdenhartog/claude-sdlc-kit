---
name: secure-by-design
description: >
  Always-on security principles for designing and building with this kit: OWASP ASVS L2 baseline,
  least privilege, secure defaults, validation at boundaries, secrets handling, authentication and
  authorization rules, privacy (GDPR), supply chain, accepted-risk handling and the layered testing
  cadence (commit, feature/PR, release). Use in every SDLC phase, for every design decision and
  code change, and when the user asks whether something is secure.
---

# Secure by design

## Principles
1. **Least privilege** — every user, service, token, container and CI job gets only what it needs.
2. **Secure defaults** — secure is the default; insecure requires an explicit, documented choice (ADR).
3. **Validation at the boundary** — all input is validated where it enters (schemas), output is encoded where it leaves.
4. **Defense in depth** — UI checks are UX; the API always authorizes itself, including object-level checks.
5. **Fail closed** — on error or doubt: deny, log, show a generic message.
6. **No secrets in code, images, logs or URLs** — secret store + External Secrets; gitleaks everywhere.
7. **Privacy by design** — data minimisation, retention periods, PII marked and encrypted where needed, processing covered by the threat model.
8. **Supply chain** — only licensed, maintained dependencies; lockfiles; SBOM; signed images; Renovate.

## Baseline (OWASP ASVS L2 — condensed)
- Authentication and sessions through the chosen IdP (identity-architecture), MFA available, secure cookies.
- Authorization per route and per object; deny by default.
- Parameterised queries; no dynamic code execution on input.
- Security headers (CSP without unsafe-inline, HSTS, nosniff, frame-ancestors, Referrer-Policy).
- Rate limiting on auth and write actions; limits on body size, pagination and uploads.
- Uploads: validate type/size, store outside the web root, virus scan when the threat model requires it.
- Audit logging of security-relevant actions (who, what, when) without sensitive data.
- Error messages without stack traces or internal details.

## Layered testing (mandatory)
| When | What |
|---|---|
| Every commit (pre-commit + Claude hooks) | ruff/bandit, eslint, tsc, gitleaks, semgrep, hadolint |
| Every feature/PR (CI + phases 2/6) | full semgrep (OWASP), pip-audit, `pnpm run audit`, Trivy (image + config), checkov/kube-linter, threat-model delta, red-team + security-reviewer |
| Every release (phase 9) | OWASP ZAP baseline/full against staging, `blackbox-pentest`, MobSF for mobile, Trivy k8s |

## Accepted risk (only when no fix exists)
A vulnerable dependency without a patched version may only be accepted **mitigated, scoped and time-boxed**: an entry in `.sdlc/accepted-advisories.json` (advisory id, package, `allowedPaths`, mitigations, ADR, `expires` ≤ 30 days) + an accepted-risk ADR approved by the user. `scripts/audit.mjs` fails on anything else, on expiry, on spread outside the allowed paths, and as soon as a patched version exists.

## When to stop and ask (decision-gate)
New data class (PII/special category), new third party, new authentication method, public endpoint without auth, accepted risk, deviation from a guardrail.
