---
name: guardrail-vitest-rtl
description: >
  Testing guardrail for frontend unit and component tests with Vitest and Testing Library
  (React web; React Native Testing Library follows the same rules): TDD order, user-centric
  queries, MSW mocking, factories, coverage and common pitfalls. Load whenever you write or review
  frontend tests or implement frontend code test-first in a project whose CLAUDE.md lists
  guardrail-vitest-rtl as active.
---

# Guardrail: Vitest + Testing Library (TDD)

## MUST
- TDD: test from the acceptance criterion → red (for the right reason) → green → refactor.
- Test file next to the component: `Name.test.tsx`; factories in `src/test/factories/`; network via **MSW**.
- Queries in order of preference: `getByRole` (with `name`) → `getByLabelText` → `getByText` → `getByTestId` (last resort).
- `@testing-library/user-event` for interaction (add it when the first interaction test arrives), never `fireEvent` for user behaviour.
- Per component at least: render, interaction, loading/error/empty, edge cases, a11y (`expectNoAxeViolations` from `src/test/axe.ts`, based on `axe-core`).
- Test both branches of conditional handlers (not only "was called").
- Watch out: `getByLabelText` also matches `aria-label` on non-form elements — specify the role when it matters.
- A module that mixes an I/O client and pure helpers: mock only the I/O, import the pure helpers for real (`vi.importActual`).
- Pin literally specified copy on its load-bearing words.

## NEVER
- Test implementation details (state, internal functions, CSS classes).
- Snapshots as the only assertion.
- `waitFor` with side effects inside; fixed timeouts.
- Changing tests until they pass without a contract change (rebuild-not-patch).

## Security rules
- Tests for XSS sanitisation (the DOMPurify path), the open-redirect allowlist and rendering without raw error messages.

## Automatic check
- `vitest run --coverage` with a 90 % threshold (`coverage.thresholds`) + a diff check in CI.
- ESLint `eslint-plugin-testing-library` and `jest-dom` once the test suite grows.

## References
`references/testing.md` — config, setup, factories, component/hook/page tests, i18n, pitfalls.

## Source
react-frontend-expert §Quick Decision Rules (Tests), §Non-Negotiables 9; references/testing.md (except the TanStack hook test → guardrail-tanstack-query).
