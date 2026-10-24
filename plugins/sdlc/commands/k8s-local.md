---
description: Test the Helm chart locally on a kind cluster with ingress-nginx and cert-manager (self-signed), then run smoke and Playwright tests against it.
---

Laat de `platform-engineer` de chart lokaal testen:

1. Controleer dat `kind`, `kubectl` en `helm` aanwezig zijn; anders het installatiecommando geven en stoppen.
2. `kind create cluster --name <project> --config deploy/kind/kind-config.yaml` (als het cluster nog niet bestaat).
3. Installeer ingress-nginx en cert-manager met een self-signed ClusterIssuer (`deploy/kind/`).
4. Bouw de prod-images en laad ze met `kind load docker-image`.
5. `helm upgrade --install` met `deploy/envs/local/values.yaml`; wacht op ready; `helm test`.
6. Lint en policy: `helm lint --strict`, `helm template … | kubeconform -strict`, `kube-linter lint`, `checkov -d deploy/`.
7. Draai de Playwright-kernreizen tegen de ingress-host.
8. Rapporteer de resultaten. Ruim het cluster alleen op als de gebruiker dat vraagt.
