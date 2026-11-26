---
name: guardrail-docker
description: >
  Guardrail for Dockerfiles and container images (Python backend, web frontend, tooling):
  multi-stage builds, minimal non-root images, reproducibility, secrets at build time, health
  checks, scanning, SBOM and signing. Load when writing or reviewing a Dockerfile or image build
  in a project whose CLAUDE.md lists guardrail-docker as active.
---

# Guardrail: Docker images

## MUST
- Multi-stage: a build stage with tooling, a minimal runtime stage (`python:*-slim` or distroless; web via `nginxinc/nginx-unprivileged` or distroless static).
- Base images pinned by **digest** (`@sha256:...`) — Renovate (`docker:pinDigests`) pins and updates them.
- A non-root `USER` with a fixed UID/GID (≥ 10000 where the image allows it); no `sudo`; compatible with a read-only filesystem (writable paths explicit as volume/tmpfs).
- Python: `uv sync --frozen --no-dev` in the build stage, copy only `.venv` + app; `PYTHONDONTWRITEBYTECODE=1`, `PYTHONUNBUFFERED=1`.
- Node.js: `node:<LTS major>-alpine` (or `-slim`/distroless) of the same major as `.nvmrc` (guardrail-node-javascript); `npm ci --omit=dev --ignore-scripts` in the build stage; npm, npx, corepack and yarn removed from the runtime stage; `USER node`, `NODE_ENV=production`; `docker run --init` or `tini` so `SIGTERM` reaches the process.
- Web: `pnpm install --frozen-lockfile`, `vite build`, only `dist/` + web server config with security headers in the runtime stage.
- `HEALTHCHECK` in exec (JSON) form (or K8s probes) on `/healthz`; `EXPOSE` only the port needed (> 1024).
- `.dockerignore` excludes `.git`, `.env*`, tests, node_modules and local data.
- Build-time secrets only via BuildKit `--mount=type=secret`.
- OCI labels (`org.opencontainers.image.source`, `revision`, `version`).
- **Build once, promote**: one image per commit, tagged with SemVer + git sha; staging and production use the same digest.

## NEVER
- `latest` tags in production; `ADD` with URLs; `curl | sh` in a Dockerfile.
- Secrets via `ARG`/`ENV` or a copied `.env`.
- Package managers or shells in the runtime image when not needed.

## Automatic check
- hadolint (pre-commit + CI), Trivy image scan (fail on HIGH/CRITICAL with a fix), a Syft SBOM as artifact, cosign sign + attest in the release pipeline; Dockle optional.

## Source
New (kit); CIS Docker Benchmark, OWASP Docker Security Cheat Sheet.
