---
name: k8s-local
description: Test the Helm chart locally on a kind cluster with Traefik ingress and cert-manager (self-signed), then run smoke and Playwright tests against it.
disable-model-invocation: true
---
Let the `platform-engineer` test the chart locally:

1. Check that `kind`, `kubectl` and `helm` are present; otherwise give the install command and stop.
2. `kind create cluster --name <project> --config deploy/kind/kind-config.yaml` (when the cluster does not exist yet).
3. Ingress and certificates (versions in `deploy/kind/versions.env`; ingress-nginx is archived and not used):
   - `helm repo add traefik https://traefik.github.io/charts && helm upgrade --install traefik traefik/traefik -n traefik --create-namespace --version $TRAEFIK_CHART -f deploy/kind/traefik-values.yaml`
   - `kubectl apply -f https://github.com/cert-manager/cert-manager/releases/download/$CERT_MANAGER/cert-manager.yaml` and wait until ready
   - `kubectl apply -f deploy/kind/selfsigned-issuer.yaml`
4. Build the prod images (`docker compose --profile prod-like build`) and load them: `kind load docker-image <image> --name <project>`.
5. `helm upgrade --install app deploy/charts/app -n app --create-namespace -f deploy/envs/local/values.yaml --wait`; then `helm test app -n app`.
6. Lint and policy: `helm lint --strict`, `helm template … | kubeconform -strict`, `kube-linter lint`, `checkov -d deploy/`.
7. Run the Playwright key journeys against `https://app.localtest.me:8443` (`E2E_BASE_URL`; accept the self-signed certificate only in this local run).
8. Report the results. Delete the cluster only when the user asks.
