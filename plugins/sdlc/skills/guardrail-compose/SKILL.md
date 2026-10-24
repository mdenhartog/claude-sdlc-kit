---
name: guardrail-compose
description: >
  Guardrail for the local docker compose stack used to develop, design and test the app: profiles
  (dev, test, prod-like), services (backend, web, db, IdP, mail, optional redis), seed data,
  networking, health checks and parity with CI and Kubernetes. Load when editing compose files or
  local environment setup in a project whose CLAUDE.md lists guardrail-compose as active.
---

# Guardrail: docker compose (lokaal)

## MUST
- Eén `compose.yaml` in de projectroot met profielen:
  - `dev` — backend met hot reload, Vite dev-server met HMR, debug-poorten.
  - `test` — draait pytest, vitest en Playwright in containers, identiek aan CI.
  - `prod-like` — exact de productie-images (zelfde Dockerfiles, read-only FS, non-root) voor e2e en ZAP.
- Basisservices: `api`, `web`, `db` (Postgres), `idp` (Keycloak met geïmporteerde test-realm, of variabelen voor een Okta-dev-tenant), `mail` (mailpit); optioneel `redis` alleen als guardrail-redis actief is.
- `healthcheck` op elke service en `depends_on: condition: service_healthy`.
- Seed- en testdata via een `seed`-service/script uit `fixtures/`; testaccounts staan in `fixtures/README.md` (geen echte credentials).
- Config via `.env` (gegenereerd uit `.env.example` door `/sdlc:init`), secrets lokaal willekeurig gegenereerd.
- Alleen poorten publiceren die de ontwikkelaar nodig heeft, gebonden aan `127.0.0.1`.
- Named volumes voor data; `docker compose down -v` reset alles.

## NEVER
- Productie-secrets of productiedata lokaal.
- Afwijkende images tussen `prod-like` en productie.
- `privileged: true` of de Docker-socket mounten in app-containers.

## Automatische check
- `docker compose config` valideert in CI; `--profile test` is dezelfde job als CI; Trivy-config-scan op compose.

## Bron
Nieuw (kit).
