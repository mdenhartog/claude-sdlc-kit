---
name: guardrail-vite
description: >
  Coding guardrail for Vite web builds: environment variables and secrets, path aliases, CSP and
  security headers for the built app, dependency security, bundle hygiene and production builds.
  Load when changing vite config, env handling, build or deployment of the web app in a project
  whose CLAUDE.md lists guardrail-vite as active.
---

# Guardrail: Vite

## MUST
- Alleen **niet-geheime** build-time config in `VITE_*`; alles in `import.meta.env.VITE_*` is publiek zichtbaar in de bundle.
- Runtime-config (API-URL per omgeving) via een `/config.json` die door de container/ingress geserveerd wordt — build once, promote (zelfde image naar staging en productie).
- Path alias `@` → `/src` in `vite.config.ts` en tsconfig.
- Productiebuild zonder sourcemaps op de publieke server (of alleen geüpload naar error-tracking).
- CSP zonder `unsafe-inline`/`unsafe-eval` in productie; nonce/hash waar nodig (zie `references/security.md`).
- Statische assets met content-hash en lange cache; `index.html` zonder cache.
- Dependencies: lockfile gecommit, `pnpm audit`/`npm audit` in CI, Renovate/Dependabot voor updates.

## NEVER
- `process.env` in client-code.
- API-keys, client secrets of tokens in `.env`-bestanden die in de bundle komen.
- `define` gebruiken om geheimen in te bakken.
- Third-party scripts van CDN zonder Subresource Integrity.

## Security-regels
- Security-headers op de webserver/ingress: CSP, HSTS, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`.
- `.env*` in `.gitignore` behalve `.env.example`; gitleaks in pre-commit.

## Test-regels (TDD)
- Build-test in CI: `vite build` + check dat de bundle geen strings bevat die op secrets lijken (gitleaks op `dist/`).
- Playwright-test die de CSP-header controleert tegen de prod-like container.

## Automatische check
- gitleaks op `dist/`; `knip`; bundle-size budget (`rollup-plugin-visualizer` of size-limit) als CI-gate.

## Referenties
`references/security.md` — env vars, CSP, dependency security.

## Bron
react-frontend-expert §Non-Negotiables 3 (secrets, CSP, audit), §Quick Decision Rules (config/env); references/security.md §4–6.
