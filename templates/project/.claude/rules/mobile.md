---
paths:
  - "apps/mobile/**"
---

# Mobiel-regels (alleen geladen bij werk in apps/mobile)

- Volg het mobile-target-ADR in `docs/memory/` en `guardrail-expo-react-native` (of `guardrail-capacitor`).
- Tokens in secure storage; login via system browser + PKCE; geen secrets in de bundle.
- Hergebruik `packages/*`; geen logica kopiëren uit `apps/web`.
- Kernreizen als Maestro-flow in `apps/mobile/.maestro/`.
