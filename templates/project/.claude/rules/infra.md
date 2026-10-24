---
paths:
  - "deploy/**"
  - "**/Dockerfile"
  - "compose.yaml"
  - ".github/workflows/**"
---

# Infra-regels (alleen geladen bij werk aan deploy, Dockerfiles, compose of CI)

- Laad guardrail-docker, guardrail-compose, guardrail-kubernetes, guardrail-helm en guardrail-tls-certificates waar van toepassing.
- Eerst de check (hadolint, Trivy, kubeconform, kube-linter, checkov, helm test), dan de config.
- Geen secrets in Git; productie alleen via GitOps-PR na expliciet akkoord.
