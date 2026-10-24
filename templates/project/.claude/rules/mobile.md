---
paths:
  - "apps/mobile/**"
---

# Mobile rules (loaded only when working in apps/mobile)

- Follow the mobile-target ADR in `docs/memory/` and `guardrail-expo-react-native` (or `guardrail-capacitor`).
- Tokens in secure storage; login via the system browser + PKCE; no secrets in the bundle.
- Reuse `packages/*`; do not copy logic from `apps/web`.
- Key journeys as a Maestro flow in `apps/mobile/.maestro/`; `pnpm run check:mobile-bundle` must stay green.
