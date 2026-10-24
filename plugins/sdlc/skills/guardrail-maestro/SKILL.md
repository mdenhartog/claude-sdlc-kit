---
name: guardrail-maestro
description: >
  Testing guardrail for mobile end-to-end tests with Maestro (Expo/React Native and Capacitor):
  flow structure, testID selectors, sub-flows, test accounts, cold-start stability, screenshots
  as evidence and CI on emulators. Load when writing, reviewing or debugging mobile e2e flows in a
  project whose CLAUDE.md lists guardrail-maestro as active.
---

# Guardrail: Maestro (mobile e2e)

> The kit's own guardrail (the community skill had no licence and was therefore not included).

## MUST
- Flows in `apps/mobile/.maestro/` (or `apps/web/.maestro/` for Capacitor), one file per user journey from the spec.
- Reusable sub-flows (`login.yaml`, `logout.yaml`) via `runFlow`.
- Selectors preferably on accessible text/labels; `testID`/`id` for elements without stable text. testIDs as constants in the code (`testIds.ts`).
- Every flow starts clean: `launchApp: { clearState: true }`; the pre-flight waits for the first screen with `extendedWaitUntil` instead of fixed sleeps (cold boot).
- Test accounts from seed data via env vars (`${TEST_USER}`), never real credentials.
- Assertions on outcomes (`assertVisible`), not only on performing taps.
- `takeScreenshot` at key steps (review material; evidence for GAMP 5 scenarios on mobile).

## NEVER
- Fixed `wait`/sleeps to hide flakiness.
- Flows that depend on order or on data from a previous flow.
- The production API as backend (use staging or the prod-like compose stack).

## Automatic check
- CI: an Android emulator (and an iOS simulator on a macOS runner when available) with `maestro test .maestro/ --format junit`; the report as an artifact.

## Source
New (kit).
