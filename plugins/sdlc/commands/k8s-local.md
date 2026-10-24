---
description: Test the Helm chart locally on a kind cluster with Traefik ingress and cert-manager (self-signed), then run smoke and Playwright tests against it.
---

Laat de `platform-engineer` de chart lokaal testen:

1. Controleer dat `kind`, `kubectl` en `helm` aanwezig zijn; anders het installatiecommando geven en stoppen.
2. `kind create cluster --name <project> --config deploy/kind/kind-config.yaml` (als het cluster nog niet bestaat).
3. Ingress en certificaten (versies staan in `deploy/kind/versions.env`; ingress-nginx is gearchiveerd en wordt niet gebruikt):
   - `helm repo add traefik https://traefik.github.io/charts && helm upgrade --install traefik traefik/traefik -n traefik --create-namespace --version $TRAEFIK_CHART -f deploy/kind/traefik-values.yaml`
   - `kubectl apply -f https://github.com/cert-manager/cert-manager/releases/download/$CERT_MANAGER/cert-manager.yaml` en wacht op ready
   - `kubectl apply -f deploy/kind/selfsigned-issuer.yaml`
4. Bouw de prod-images (`docker compose --profile prod-like build`) en laad ze: `kind load docker-image <image> --name <project>`.
5. `helm upgrade --install app deploy/charts/app -n app --create-namespace -f deploy/envs/local/values.yaml --wait`; daarna `helm test app -n app`.
6. Lint en policy: `helm lint --strict`, `helm template … | kubeconform -strict`, `kube-linter lint`, `checkov -d deploy/`.
7. Draai de Playwright-kernreizen tegen `https://app.localtest.me:8443` (`E2E_BASE_URL`, self-signed certificaat accepteren alleen in deze lokale run).
8. Rapporteer de resultaten. Ruim het cluster alleen op als de gebruiker dat vraagt.
