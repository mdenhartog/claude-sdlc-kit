---
name: guardrail-kubernetes
description: >
  Guardrail for running the app in Kubernetes production: pod security, network policies,
  resources and autoscaling, probes, RBAC, secrets, ingress and TLS, GitOps deployment with Argo
  CD, environments and rollback, plus policy and lint checks. Load when writing or reviewing
  Kubernetes manifests, GitOps config or release steps in a project whose CLAUDE.md lists
  guardrail-kubernetes as active. Chart authoring details live in guardrail-helm.
---

# Guardrail: Kubernetes (production)

## MUST — workloads
- Pod Security Standard **restricted**: `runAsNonRoot`, `readOnlyRootFilesystem`, `allowPrivilegeEscalation: false`, `capabilities: drop: [ALL]`, `seccompProfile: RuntimeDefault`.
- Resource `requests` and `limits` on every container; HPA on CPU; a PodDisruptionBudget; ≥ 2 replicas in production with topology spread.
- Liveness (`/healthz`), readiness (`/readyz`) and startup probes.
- Its own ServiceAccount per app, `automountServiceAccountToken: false` unless needed; minimal RBAC.
- NetworkPolicies: default deny, then explicit allows (ingress → web/api, web → api, api → db/idp, DNS).
- Images by digest from our own registry; imagePullPolicy `IfNotPresent`.
- Migrations as a pre-sync Job (Argo CD hook), not at app start in every replica.
- Scheduled tasks as a `CronJob` with `concurrencyPolicy: Forbid`.

## MUST — platform
- Ingress (or Gateway API) via a maintained controller — Traefik or Envoy Gateway; **not ingress-nginx (archived)** — with TLS via cert-manager (guardrail-tls-certificates) and security headers.
- Secrets via the External Secrets Operator (or Sealed Secrets) — never a plain `Secret` in Git.
- **GitOps with Argo CD**: separate environments `dev`/`staging`/`prod` (values per environment); promotion = a PR on the environment config with the image digest; rollback = git revert.
- Namespaces per environment/app with a ResourceQuota and LimitRange.
- Observability: logs to stdout (JSON), a metrics endpoint, alerts (monitoring-alerting-expert).

## NEVER
- `kubectl apply` by hand in production; `latest` tags; `hostPath`, `hostNetwork`, `privileged`.
- Cluster-admin for applications or CI.

## Test rules
- Locally on **kind/k3d** (`/sdlc:k8s-local`): install the chart, smoke test and Playwright against the ingress.
- Per PR (optional): a preview namespace via an Argo CD ApplicationSet.

## Automatic check
- kubeconform (schema), kube-linter, checkov in CI; Kyverno policies in the cluster that enforce the MUST rules; a Trivy k8s scan per release.

## Choices via the decision-gate
Cluster (AKS/EKS/GKE/on-prem), registry, GitOps tool (Argo CD/Flux), progressive delivery (Argo Rollouts), service mesh/mTLS, observability stack.

## Source
New (kit); NSA/CISA Kubernetes Hardening Guide, Pod Security Standards.
