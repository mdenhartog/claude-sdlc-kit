---
name: guardrail-expo-react-native
description: >
  Coding guardrail for native mobile apps with Expo and React Native: project layout in the
  monorepo, Expo Router, shared tokens and API client, secure storage, auth with system browser +
  PKCE, OTA updates, EAS builds and mobile security (OWASP MASVS), including proof that build-time
  packages never ship. Load when building, reviewing or testing mobile code in a project whose
  CLAUDE.md lists guardrail-expo-react-native as active. Use together with the official Expo skills
  and react-native-skills.
---

# Guardrail: Expo / React Native

## Structure
`apps/mobile` (Expo Router) shares `packages/tokens`, the generated API client and shared TS config with `apps/web`. Do not duplicate business logic: shared pure logic goes into `packages/core`.

## MUST
- TypeScript strict (guardrail-typescript); data via TanStack Query (guardrail-tanstack-query); styling via NativeWind with the same tokens (guardrail-tailwind).
- Navigation with Expo Router; protected screens through an auth layout; deep links validated (scheme + allowlist of paths).
- Lists with `FlashList`/`FlatList`, stable keys; images through `expo-image`.
- Every screen state: loading, error, empty, success; an offline message when there is no network.
- Config per environment via `app.config.ts` + EAS profiles (`development`, `preview`, `production`); only public values in `extra`.
- OTA updates (EAS Update) only for JS changes within the same `runtimeVersion`; native changes ⇒ a new build.
- Ask for permissions at the moment of use, with an explanation.

## NEVER
- Tokens or secrets in `AsyncStorage`, unencrypted MMKV, or in `app.config` `extra`.
- An embedded web-view login (use `expo-auth-session` / the system browser + PKCE).
- `console.log` with user data in production builds.
- HTTP without TLS (ATS/cleartext off).

## Security rules (OWASP MASVS)
- Tokens in `expo-secure-store` (Keychain/Keystore); refresh rotation (guardrail-jwt).
- Certificate pinning for our own API where the threat model requires it (guardrail-tls-certificates).
- No sensitive data in screenshots/app switcher for sensitive screens; jailbreak/root detection only when the threat model asks for it.
- MobSF scan on release builds; dependencies via `pnpm run audit` (accepted risks only time-boxed and path-scoped in `.sdlc/accepted-advisories.json` + ADR).
- Build-time-only packages (e.g. `node-forge` in the Expo CLI) must never reach the app: `pnpm run check:mobile-bundle` exports the bundle and fails if they appear (CI).
- Update code-signing keys only via `expo-updates codesigning:generate` (RSA 2048, e=65537), stored in the secret store.

## Test rules (TDD)
- Jest + React Native Testing Library for components/hooks (the same rules as guardrail-vitest-rtl).
- E2E with Maestro (guardrail-maestro) on an Android emulator and iOS simulator for the key journeys.

## Automatic check
- `expo-doctor`, `tsc`, ESLint (`eslint-config-expo` + `react-native-a11y`), `jest --coverage`, `pnpm run check:mobile-bundle`, Maestro in CI (EAS Workflows or GitHub Actions with an emulator).

## Source
New (kit); input from the Expo skills and react-native-skills.
