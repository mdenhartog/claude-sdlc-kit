---
name: guardrail-expo-react-native
description: >
  Coding guardrail for native mobile apps with Expo and React Native: project layout in the
  monorepo, Expo Router, shared tokens and API client, secure storage, auth with system browser +
  PKCE, OTA updates, EAS builds and mobile security (OWASP MASVS). Load when building, reviewing
  or testing mobile code in a project whose CLAUDE.md lists guardrail-expo-react-native as active.
  Use together with the official Expo skills and vercel-react-native-skills.
---

# Guardrail: Expo / React Native

## Structuur
`apps/mobile` (Expo Router) deelt `packages/tokens`, `packages/api-client` en `packages/tsconfig` met `apps/web`. Geen businesslogica dupliceren: gedeelde pure logica in `packages/core`.

## MUST
- TypeScript strict (guardrail-typescript); data via TanStack Query (guardrail-tanstack-query); styling via NativeWind met dezelfde tokens (guardrail-tailwind).
- Navigatie met Expo Router; beveiligde schermen via een auth-layout; deep links gevalideerd (schema + allowlist van paden).
- Lijsten met `FlashList`/`FlatList`, stabiele keys; afbeeldingen via `expo-image`.
- Elke scherm-state: loading, error, empty, success; offline-melding bij geen netwerk.
- Config per omgeving via `app.config.ts` + EAS-profielen (`development`, `preview`, `production`); alleen publieke waarden in `extra`.
- OTA-updates (EAS Update) alleen voor JS-wijzigingen binnen dezelfde runtimeVersion; native wijzigingen ⇒ nieuwe build.
- Permissies pas vragen op het moment van gebruik, met uitleg.

## NEVER
- Tokens of secrets in `AsyncStorage`, MMKV zonder encryptie, of in `app.config` `extra`.
- Embedded webview-login (gebruik `expo-auth-session`/system browser + PKCE).
- `console.log` met gebruikersdata in productie-builds.
- HTTP zonder TLS (ATS/cleartext uit).

## Security-regels (OWASP MASVS)
- Tokens in `expo-secure-store` (Keychain/Keystore); refresh-rotatie (guardrail-jwt).
- Certificate pinning voor de eigen API waar het threat-model dat vereist (guardrail-tls-certificates).
- Geen gevoelige data in schermafbeeldingen/app-switcher voor gevoelige schermen; jailbreak/root-detectie alleen als het threat-model dat vraagt.
- MobSF-scan op release-builds; dependencies via `pnpm run audit` (accepted risks only time-boxed and path-scoped in `.sdlc/accepted-advisories.json` + ADR).
- Build-time-only packages (e.g. `node-forge` in the Expo CLI) must never reach the app: `pnpm run check:mobile-bundle` exports the bundle and fails if they appear (CI).
- Update code-signing keys only via `expo-updates codesigning:generate` (RSA 2048, e=65537), stored in the secret store.

## Test-regels (TDD)
- Jest + React Native Testing Library voor componenten/hooks (zelfde regels als guardrail-vitest-rtl).
- E2E met Maestro (guardrail-maestro) op Android-emulator en iOS-simulator voor kernreizen.

## Automatische check
- `expo-doctor`, `tsc`, ESLint (`eslint-config-expo` + `react-native-a11y`), `jest --coverage`, Maestro in CI (EAS Workflows of GitHub Actions met emulator).

## Bron
Nieuw (kit); input uit Expo skills en vercel-react-native-skills.
