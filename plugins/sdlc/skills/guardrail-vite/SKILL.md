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
- Only **non-secret** build-time config in `VITE_*`; everything in `import.meta.env.VITE_*` is publicly visible in the bundle.
- Runtime config (API URL per environment) via a `/config.json` served by the container/ingress — build once, promote (the same image goes to staging and production).
- Path alias `@` → `./src` in `vite.config.ts` and tsconfig.
- Production build without source maps on the public server (or only uploaded to error tracking).
- CSP without `unsafe-inline`/`unsafe-eval` in production; nonce/hash where needed (see `references/security.md` and `apps/web/nginx.conf`).
- Static assets with a content hash and long caching; `index.html` not cached.
- Dependencies: lockfile committed, `pnpm run audit` in CI, Renovate for updates.

## NEVER
- `process.env` in client code.
- API keys, client secrets or tokens in `.env` files that end up in the bundle.
- `define` to bake secrets into the build.
- Third-party scripts from a CDN without Subresource Integrity.

## Security rules
- Security headers at the web server/ingress: CSP, HSTS, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`.
- `.env*` in `.gitignore` except `.env.example`; gitleaks in pre-commit.

## Test rules (TDD)
- Build test in CI: `vite build` + gitleaks on `dist/`.
- A Playwright test that checks the CSP header against the prod-like container (template: `e2e/home.spec.ts`).

## Automatic check
- gitleaks; `knip`; a bundle-size budget (size-limit) as a CI gate once the app grows.

## References
`references/security.md` — env vars, CSP, dependency security.

## Source
react-frontend-expert §Non-Negotiables 3 (secrets, CSP, audit), §Quick Decision Rules (config/env); references/security.md §4–6.
