---
name: guardrail-compose
description: >
  Guardrail for the local docker compose stack used to develop, design and test the app: profiles
  (dev, test, prod-like), services (backend, web, db, IdP, mail, optional redis), seed data,
  configurable host ports, networking, health checks and parity with CI and Kubernetes. Load when
  editing compose files or local environment setup in a project whose CLAUDE.md lists
  guardrail-compose as active.
---

# Guardrail: docker compose (local)

## MUST
- One `compose.yaml` in the project root with profiles:
  - `dev` — backend with hot reload, the Vite dev server with HMR, debug ports.
  - `test` — runs pytest, vitest and the other suites in containers, identical to CI.
  - `prod-like` — exactly the production images (same Dockerfiles, read-only FS, non-root) for e2e, ZAP and GAMP 5 evidence runs.
- Base services: `api`, `web`, `db` (Postgres), `mail` (mailpit); `idp` (Keycloak with an imported test realm, or variables for an Okta dev tenant) once identity-architecture decides; `redis` only when guardrail-redis is active.
- A `healthcheck` on every service and `depends_on: condition: service_healthy`.
- Seed and test data via a `seed` service/script from `fixtures/`; test accounts are listed in `fixtures/README.md` (no real credentials).
- Config via `.env` (generated from `.env.example` by the scaffolder), local secrets randomly generated; **host ports configurable** (`DB_PORT`, `WEB_PORT`, …) — the scaffolder picks free ports.
- Publish only the ports the developer needs, bound to `127.0.0.1`.
- Named volumes for data; `docker compose down -v` resets everything.

## NEVER
- Production secrets or production data locally.
- Different images between `prod-like` and production.
- `privileged: true` or mounting the Docker socket into app containers.

## Automatic check
- `docker compose config` validated in CI; `--profile test` is the same job as CI; a Trivy config scan on compose.

## Source
New (kit).
