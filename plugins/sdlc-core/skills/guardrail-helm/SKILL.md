---
name: guardrail-helm
description: >
  Guardrail for authoring Helm charts for the app: chart layout, values design per environment,
  secure defaults from guardrail-kubernetes, templating hygiene, schema validation, tests and
  versioning. Load when creating or reviewing Helm charts in a project whose CLAUDE.md lists
  guardrail-helm as active. For scaffolding help also use the helm-chart-builder skill.
---

# Guardrail: Helm

## MUST
- Eén chart per deploybare app in `deploy/charts/<app>`; omgevingswaarden in `deploy/envs/<env>/values.yaml` (GitOps-repo of map).
- **Secure defaults in `values.yaml`**: alle MUST-regels van guardrail-kubernetes staan standaard aan; omgevingen mogen ze niet uitzetten zonder ADR.
- `values.schema.json` valideert elke value (types, verplichte velden, enums).
- Image als `repository` + `digest` (tag alleen informatief).
- Helpers in `_helpers.tpl` voor namen/labels (`app.kubernetes.io/*`); geen gedupliceerde blokken.
- `helm test`-hook met een smoke-test (health endpoint).
- Chartversie (SemVer) los van appVersion; bump bij elke chartwijziging.
- Dependencies (bv. Postgres-operator) gepind en gelicenseerd gecontroleerd.

## NEVER
- Secrets als values in Git (verwijs naar ExternalSecret).
- `tpl` op gebruikersinput; complexe logica in templates (liever meerdere eenvoudige templates).
- `lookup` voor kernlogica (werkt niet in GitOps-render).

## Automatische check
- `helm lint --strict`, `helm template | kubeconform -strict`, kube-linter en checkov op de render, `ct lint`/`ct install` op kind in CI.

## Bron
Nieuw (kit), naast de overgenomen `helm-chart-builder`-skill.
