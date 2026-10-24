---
name: guardrail-capacitor
description: >
  Coding guardrail for wrapping the Vite/React web app as a mobile app with Capacitor: native
  project hygiene, plugins, webview security, auth, secure storage, live updates and testing.
  Load when building, reviewing or testing the Capacitor variant in a project whose CLAUDE.md
  lists guardrail-capacitor as active.
---

# Guardrail: Capacitor

## MUST
- One codebase: `apps/web` is the source; `capacitor.config.ts` in `apps/web`; native projects (`ios/`, `android/`) committed but only updated through `npx cap sync`.
- All web guardrails apply (React, TypeScript, Tailwind, TanStack Query, a11y); safe-area insets via tokens.
- Native features only through official or well-maintained Capacitor plugins (check licence + maintenance, an ADR for every new plugin).
- Platform differences via `Capacitor.getPlatform()` in one adapter layer, not scattered across components.
- Deep links / universal links validated against an allowlist.

## NEVER
- `server.url` pointing to an external/remote URL in production (the app must load bundled assets).
- `allowMixedContent`, cleartext traffic or `androidScheme: "http"` in production.
- Tokens in `localStorage`/`Preferences`.

## Security rules (OWASP MASVS)
- Tokens via a secure-storage plugin (Keychain/Keystore); login through the system browser + PKCE (guardrail-oauth2-oidc).
- A strict CSP in the webview too; no `eval`.
- Certificate pinning where the threat model requires it; MobSF scan on release builds.

## Test rules
- Unit/component: as on the web (guardrail-vitest-rtl). E2E: Playwright against the web build + Maestro on an emulator for native integrations (guardrail-maestro).

## Automatic check
- `npx cap doctor`, Android lint, a CI build for both platforms; gitleaks on the native folders.

## Source
New (kit).
