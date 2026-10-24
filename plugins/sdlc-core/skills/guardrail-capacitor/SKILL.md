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
- Eén codebase: `apps/web` is de bron; `capacitor.config.ts` in `apps/web`; native projecten (`ios/`, `android/`) gecommit maar alleen via `npx cap sync` bijgewerkt.
- Alle web-guardrails gelden (React, TypeScript, Tailwind, TanStack Query, a11y); safe-area insets via tokens.
- Native features alleen via officiële of goed onderhouden Capacitor-plugins (licentie + onderhoud checken, ADR bij nieuwe plugin).
- Platformverschillen via `Capacitor.getPlatform()` in één adapterlaag, niet verspreid door componenten.
- Deep links / universal links gevalideerd tegen een allowlist.

## NEVER
- `server.url` naar een externe/remote URL in productie (app moet gebundelde assets laden).
- `allowMixedContent`, cleartext-verkeer of `androidScheme: "http"` in productie.
- Tokens in `localStorage`/`Preferences`.

## Security-regels (OWASP MASVS)
- Tokens via een secure-storage-plugin (Keychain/Keystore); login via system browser + PKCE (guardrail-oauth2-oidc).
- Strikte CSP ook in de webview; geen `eval`.
- Certificate pinning waar het threat-model dat vereist; MobSF-scan op release-builds.

## Test-regels
- Unit/component: zoals web (guardrail-vitest-rtl). E2E: Playwright tegen de web-build + Maestro op emulator voor native integraties (guardrail-maestro).

## Automatische check
- `npx cap doctor`, Android lint, CI-build van beide platforms; gitleaks op native mappen.

## Bron
Nieuw (kit).
