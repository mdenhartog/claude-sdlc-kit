---
name: guardrail-gxp-data-integrity
description: >
  Coding guardrail for GxP-relevant functions (GAMP 5, 21 CFR Part 11, EU Annex 11): ALCOA+ data
  integrity, immutable audit trails, unique user attribution, trusted timestamps, electronic
  signature manifestation and linking, access control, record retention and backup, controlled
  configuration and verified calculations. Load when building, reviewing or testing code for a
  function marked GxP relevant in a project whose CLAUDE.md lists guardrail-gxp-data-integrity as
  active.
---

# Guardrail: GxP data integrity

## Scope
Every requirement in `validation/requirements/urs.yaml` with `gxp: true` and the code that implements it (backend, web, mobile, data migrations). Combine with `gamp5-validation`, `guardrail-oauth2-oidc`, `guardrail-sqlalchemy-alembic`.

## MUST — ALCOA+
- **Attributable**: every create/change/delete of a GxP record stores the unique user id (from the IdP token, never a shared account) and the action.
- **Legible / Enduring**: records stored in a durable, readable form; exports in an open format (CSV/PDF/JSON) with metadata.
- **Contemporaneous**: timestamps from the server clock in UTC (`timestamptz`), never from the client; the time source (NTP) is documented in the IQ record.
- **Original / Accurate**: the first capture is kept; changes never overwrite — they create a new version.
- **Complete / Consistent / Available**: no hard deletes of GxP records (logical delete with reason); records retrievable for the retention period.

## MUST — audit trail
- An append-only audit table per GxP entity (or one generic one): who, what (entity + id), when (UTC), action, old value, new value, **reason for change** (mandatory for changes and deletes).
- The application database user has **no UPDATE/DELETE** rights on the audit table (database grants + a migration test); corrections are new entries.
- Audit entries are written in the same transaction as the change (no change without its audit entry).
- Audit trail viewable and exportable by authorised roles; reviewed as part of the scenario data checks.

## MUST — electronic signatures (when the URS requires them)
- Signature manifestation shows printed name, date/time (UTC + display time zone) and meaning (e.g. "approved", "reviewed").
- The signature is cryptographically or relationally linked to the exact record version; changing the record invalidates the signature.
- Re-authentication at signing (IdP step-up / re-entry of credentials); no signing by delegation or automation.

## MUST — access and configuration
- Role-based access per GxP function, least privilege, reviewed periodically; segregation of duties (an author cannot approve their own record).
- Configuration that influences GxP behaviour is version-controlled and released through the pipeline (no production hotfixes in the database).
- Calculations that produce GxP results have unit tests with reference values and a scenario data check.
- Backups and restore tested; retention period from the ADR.

## NEVER
| Anti-pattern | Instead |
|---|---|
| shared or generic accounts | personal accounts via the IdP |
| `UPDATE`/`DELETE` on GxP rows without an audit entry | versioned records + append-only audit |
| client-side timestamps | server UTC timestamps |
| a free-text "signature" field | signature manifestation linked to the record version |
| editing evidence or data in production by hand | a controlled change through the SDLC |

## Test rules (TDD)
- Unit/integration: an audit entry for every create/change/delete, a reason required, no update/delete possible on the audit table, signature invalidated on change, author cannot approve own record.
- GAMP 5 scenarios: data checks on the audit trail (who/when/what visible and correct) for every high-risk requirement.

## Automatic check
- Migration test that the app role lacks UPDATE/DELETE on audit tables; Semgrep custom rule for `session.delete(` on GxP models; `pnpm gxp:check` for requirement coverage.

## Source
New (kit); ISPE GAMP 5 Second Edition (2022), FDA 21 CFR Part 11, EU GMP Annex 11, MHRA/PIC/S data-integrity guidance (ALCOA+), FDA Computer Software Assurance guidance.
