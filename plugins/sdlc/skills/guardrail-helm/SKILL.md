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
- One chart per deployable app in `deploy/charts/<app>`; environment values in `deploy/envs/<env>/values.yaml` (GitOps repo or folder).
- **Secure defaults in `values.yaml`**: every MUST rule of guardrail-kubernetes is on by default; environments may not switch them off without an ADR.
- `values.schema.json` validates every value (types, required fields, enums).
- Image as `repository` + `digest` (tag only informational).
- Helpers in `_helpers.tpl` for names/labels (`app.kubernetes.io/*`) and the security contexts; no duplicated blocks.
- A `helm test` hook with a smoke test (health endpoint).
- The chart version (SemVer) separate from appVersion; bump on every chart change.
- Dependencies (e.g. a Postgres operator) pinned and licence-checked.

## NEVER
- Secrets as values in Git (refer to an ExternalSecret).
- `tpl` on user input; complex logic in templates (prefer several simple templates).
- `lookup` for core logic (does not work in a GitOps render).

## Automatic check
- `helm lint --strict`, `helm template | kubeconform -strict`, kube-linter and checkov on the render, `ct lint`/`ct install` on kind in CI. The kit's smoketest runs lint + render + kubeconform via Docker.

## Source
New (kit), next to the carried-over `helm-chart-builder` skill.
