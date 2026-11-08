---
id: ADR-0003
title: Accepted risk (mitigated): node-forge GHSA-86w9-cpqp-85rv in Expo tooling
status: accepted
area: security
tags: [supply-chain, accepted-risk, mobile]
date: {{DATE}}
review: {{EXPIRES}}
guardrails: [guardrail-expo-react-native]
---
## Context

`node-forge` ≤ 1.4.0 (no patched release) accepts forged RSA PKCS#1 v1.5 signatures for low-exponent keys. It reaches this project only through the Expo CLI (`@expo/cli`, `@expo/code-signing-certificates`): iOS code-signing identity lookup and signing our own update manifests. It does not verify third-party signatures and is not part of the shipped app.

## Decision

Accept the advisory temporarily with these mitigations, enforced by `scripts/audit.mjs` and `scripts/check-mobile-bundle.mjs`:

1. Scope lock — the audit fails if node-forge appears outside the Expo tooling paths (e.g. in `apps/web`, `packages/*` or the backend).
2. Not shipped — CI exports the app bundle and fails if node-forge is in it.
3. Keys — update code-signing keys are generated with `expo-updates codesigning:generate` (RSA 2048, e=65537) and stored in the secret store; no low-exponent keys.
4. Time-boxed — the acceptance expires on {{EXPIRES}}; the audit fails as soon as a patched version exists.

## Consequences

- CI stays green for this single advisory only; any other advisory still fails.
- At expiry or when a patch appears: upgrade (pnpm override `node-forge` ≥ patched version), remove the entry from `.sdlc/accepted-advisories.json` and supersede this ADR.

## Alternatives

- Block all Expo work until upstream patches — rejected: build-time-only exposure, mitigated above.
- Ignore the advisory without scope lock or expiry — rejected: the risk could spread unnoticed.
