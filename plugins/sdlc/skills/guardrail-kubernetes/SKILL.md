---
name: guardrail-kubernetes
description: >
  Guardrail for running the app in Kubernetes production: pod security, network policies,
  resources and autoscaling, probes, RBAC, secrets, ingress and TLS, GitOps deployment with Argo
  CD, environments and rollback, plus policy and lint checks. Load when writing or reviewing
  Kubernetes manifests, GitOps config or release steps in a project whose CLAUDE.md lists
  guardrail-kubernetes as active. Chart authoring details live in guardrail-helm.
---

# Guardrail: Kubernetes (productie)

## MUST — workloads
- Pod Security Standard **restricted**: `runAsNonRoot`, `readOnlyRootFilesystem`, `allowPrivilegeEscalation: false`, `capabilities: drop: [ALL]`, `seccompProfile: RuntimeDefault`.
- Resource `requests` en `limits` op elke container; HPA op CPU/requests; PodDisruptionBudget; ≥ 2 replica's in productie met topology spread.
- Liveness (`/healthz`), readiness (`/readyz`) en startup-probes.
- Eigen ServiceAccount per app, `automountServiceAccountToken: false` tenzij nodig; RBAC minimaal.
- NetworkPolicies: default deny, daarna expliciet toestaan (ingress → web/api, api → db/idp).
- Images op digest uit de eigen registry; imagePullPolicy `IfNotPresent`.
- Migraties als pre-sync Job (Argo CD hook), niet bij app-start in elke replica.
- Geplande taken als `CronJob` met `concurrencyPolicy: Forbid`.

## MUST — platform
- Ingress/Gateway met TLS via cert-manager (guardrail-tls-certificates) en security-headers.
- Secrets via External Secrets Operator (of Sealed Secrets) — nooit plain `Secret` in Git.
- **GitOps met Argo CD**: aparte omgevingen `dev`/`staging`/`prod` (values per omgeving); promotie = PR op de environment-config met het image-digest; rollback = git revert.
- Namespaces per omgeving/app met ResourceQuota en LimitRange.
- Observability: logs naar stdout (JSON), metrics endpoint, alerts (monitoring-alerting-expert).

## NEVER
- `kubectl apply` handmatig in productie; `latest`-tags; `hostPath`, `hostNetwork`, `privileged`.
- Cluster-admin voor applicaties of CI.

## Test-regels
- Lokaal op **kind/k3d** (`/sdlc:k8s-local`): chart installeren, smoke-test en Playwright tegen de ingress.
- Per PR (optioneel): preview-namespace via Argo CD ApplicationSet.

## Automatische check
- kubeconform (schema), kube-linter, checkov in CI; Kyverno-policies in het cluster die de MUST-regels afdwingen; Trivy k8s-scan per release.

## Keuzes via decision-gate
Cluster (AKS/EKS/GKE/on-prem), registry, GitOps-tool (Argo CD/Flux), progressive delivery (Argo Rollouts), service mesh/mTLS, observability-stack.

## Bron
Nieuw (kit); NSA/CISA Kubernetes Hardening Guide, Pod Security Standards.
