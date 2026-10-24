---
name: mobile-target
description: >
  Decision skill for building the mobile app: native Expo/React Native versus wrapping the Vite web
  app with Capacitor versus responsive web/PWA only, plus the monorepo layout, shared packages and
  the mobile security baseline (OWASP MASVS). Use when a spec first mentions a mobile app, iOS,
  Android, push notifications, offline use or device features, or when the mobile approach must
  change.
---

# Mobiel target

## Beslisregel (aanbeveling, de gebruiker kiest via decision-gate)
| Vraag | → Expo/RN | → Capacitor | → alleen PWA |
|---|---|---|---|
| Native gevoel, animaties, performance belangrijk? | ✔ | | |
| Veel device-API's (camera, BLE, achtergrondtaken, push)? | ✔ | ~ (plugins) | ✗ |
| Webapp al compleet en moet "ook in de store"? | | ✔ | |
| Eén UI-codebase voor web en mobiel belangrijkst? | | ✔ | ✔ |
| Geen store-aanwezigheid nodig? | | | ✔ |

## Monorepo (beide routes)
```
apps/web          # Vite + React (+ capacitor.config.ts bij Capacitor)
apps/mobile       # Expo Router (alleen bij Expo)
packages/tokens   # design tokens → Tailwind (web) en NativeWind (mobiel)
packages/api-client # gegenereerd uit FastAPI OpenAPI (types + Zod)
packages/core     # gedeelde pure logica (validatie, formatters)
packages/tsconfig # gedeelde TS-config
```
pnpm workspaces; geen businesslogica dupliceren tussen web en mobiel.

## Security-baseline (MASVS)
Secure storage voor tokens · login via system browser + PKCE · TLS verplicht, pinning volgens threat-model · geen secrets in de bundle · deep links gevalideerd · gevoelige schermen afgeschermd in app-switcher · MobSF-scan per release.

## Output
ADR (area `mobile-target`), geactiveerde guardrails: `guardrail-expo-react-native` óf `guardrail-capacitor`, plus `guardrail-maestro`, `guardrail-a11y`, `guardrail-tailwind`, `guardrail-tanstack-query`.
