---
name: guardrail-maestro
description: >
  Testing guardrail for mobile end-to-end tests with Maestro (Expo/React Native and Capacitor):
  flow structure, testID selectors, sub-flows, test accounts, cold-start stability and CI on
  emulators. Load when writing, reviewing or debugging mobile e2e flows in a project whose
  CLAUDE.md lists guardrail-maestro as active.
---

# Guardrail: Maestro (mobiele e2e)

> Eigen skill van de kit (de community-skill had geen licentie en is daarom niet opgenomen).

## MUST
- Flows in `apps/mobile/.maestro/` (of `apps/web/.maestro/` voor Capacitor), één bestand per gebruikersreis uit de spec.
- Herbruikbare sub-flows (`login.yaml`, `logout.yaml`) via `runFlow`.
- Selectors bij voorkeur op toegankelijke tekst/labels; `testID`/`id` voor elementen zonder stabiele tekst. testIDs als constanten in de code (`testIds.ts`).
- Elke flow start schoon: `launchApp: { clearState: true }`; pre-flight wacht op het eerste scherm met `extendedWaitUntil` i.p.v. vaste sleeps (cold boot).
- Testaccounts uit seed-data via env-vars (`${TEST_USER}`), nooit echte credentials.
- Assertions op uitkomsten (`assertVisible`), niet alleen op het uitvoeren van taps.
- Screenshots op kernstappen voor de UX-review.

## NEVER
- Vaste `wait`/sleeps om flakiness te maskeren.
- Flows die afhankelijk zijn van volgorde of van data uit een eerdere flow.
- Productie-API als backend (gebruik staging of de prod-like compose-stack).

## Automatische check
- CI: Android-emulator (en iOS-simulator op macOS-runner indien beschikbaar) met `maestro test .maestro/ --format junit`; rapport als artifact.

## Bron
Nieuw (kit).
