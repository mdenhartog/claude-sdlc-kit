---
name: mobile-target
description: >
  Decision skill for building the mobile app: native Expo/React Native versus wrapping the Vite web
  app with Capacitor versus responsive web/PWA only, plus the monorepo layout, shared packages and
  the mobile security baseline (OWASP MASVS). Use when a spec first mentions a mobile app, iOS,
  Android, push notifications, offline use or device features, or when the mobile approach must
  change.
---

# Mobile target

## Decision rule (a recommendation; the user chooses via the decision-gate)
| Question | → Expo/RN | → Capacitor | → PWA only |
|---|---|---|---|
| Native feel, animations, performance important? | ✔ | | |
| Many device APIs (camera, BLE, background tasks, push)? | ✔ | ~ (plugins) | ✗ |
| Web app already complete and must "also be in the store"? | | ✔ | |
| One UI codebase for web and mobile most important? | | ✔ | ✔ |
| No store presence needed? | | | ✔ |

## Platforms (always ask when there is a mobile app)
| Question | Options | Consequence |
|---|---|---|
| Which platforms? | Android and iOS · Android only · iOS only | build profiles, store accounts, CI runners (iOS needs macOS for local builds and simulators; EAS Build can build in the cloud), Maestro on emulator and/or simulator |
| Minimum OS versions | e.g. Android 10+, iOS 16+ | SDK targets, API availability, test devices |
| Form factors | phone · tablet · both | layouts and Playwright/Maestro test devices |
| Distribution | public stores · private/enterprise (MDM, Apple Business, managed Google Play) · internal testing only (TestFlight, internal track) | signing, store review, privacy labels, release process in phase 9 |
Record the answers in the mobile-target ADR; only the chosen platforms get build, test and release steps.

## Monorepo (both routes)
```
apps/web          # Vite + React (+ capacitor.config.ts for Capacitor)
apps/mobile       # Expo Router (Expo only)
packages/tokens   # design tokens → Tailwind (web) and NativeWind (mobile)
packages/api-client # generated from the FastAPI OpenAPI (types + Zod)
packages/core     # shared pure logic (validation, formatters)
packages/tsconfig # shared TS config
```
pnpm workspaces; no duplicated business logic between web and mobile.

## Security baseline (MASVS)
Secure storage for tokens · login via system browser + PKCE · TLS mandatory, pinning per threat model · no secrets in the bundle · validated deep links · sensitive screens hidden in the app switcher · MobSF scan per release · build-time packages proven absent from the bundle (`pnpm run check:mobile-bundle`).

## Output
ADR (area `mobile-target`), activated guardrails: `guardrail-expo-react-native` or `guardrail-capacitor`, plus `guardrail-maestro`, `guardrail-a11y`, `guardrail-tailwind`, `guardrail-tanstack-query`.
