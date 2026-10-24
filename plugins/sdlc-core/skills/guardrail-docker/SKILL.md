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
- Multi-stage: build-stage met tooling, runtime-stage minimaal (`python:*-slim` of distroless; web via `nginxinc/nginx-unprivileged` of distroless static).
- Base-images gepind op **digest** (`@sha256:...`), Renovate houdt ze bij.
- Non-root `USER` met vaste UID/GID (≥ 10000); geen `sudo`; filesystem read-only-compatibel (schrijfbare paden expliciet als volume/tmpfs).
- Python: `uv sync --frozen --no-dev` in build-stage, alleen `.venv` + app kopiëren; `PYTHONDONTWRITEBYTECODE=1`, `PYTHONUNBUFFERED=1`.
- Web: `pnpm install --frozen-lockfile`, `vite build`, alleen `dist/` + webserverconfig met security-headers in runtime.
- `HEALTHCHECK` (of K8s-probes) op `/healthz`; `EXPOSE` alleen benodigde poort (> 1024).
- `.dockerignore` sluit `.git`, `.env*`, tests, node_modules en lokale data uit.
- Build-time secrets alleen via BuildKit `--mount=type=secret`.
- Labels volgens OCI (`org.opencontainers.image.source`, `revision`, `version`).
- **Build once, promote**: één image per commit, getagd met SemVer + git-sha; staging en productie gebruiken hetzelfde digest.

## NEVER
- `latest`-tags in productie; `ADD` met URL's; `curl | sh` in Dockerfile.
- Secrets via `ARG`/`ENV` of gekopieerde `.env`.
- Package managers of shells in de runtime-image als het niet nodig is.

## Automatische check
- hadolint (pre-commit + CI), Trivy image-scan (faal op HIGH/CRITICAL met fix), Syft SBOM als artifact, cosign sign + attest in de release-pijplijn; Dockle optioneel.

## Bron
Nieuw (kit); CIS Docker Benchmark, OWASP Docker Security Cheat Sheet.
