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
- TDD: test uit het acceptatiecriterium → rood (om de juiste reden) → groen → refactor.
- Testbestand naast de component: `Name.test.tsx`; factories in `src/test/factories/`; netwerk via **MSW**.
- Queries in volgorde van voorkeur: `getByRole` (met `name`) → `getByLabelText` → `getByText` → `getByTestId` (laatste redmiddel).
- `@testing-library/user-event` voor interactie, nooit `fireEvent` voor gebruikersgedrag.
- Per component minimaal: render, interactie, loading/error/empty, randgevallen, a11y (`expectNoAxeViolations` uit `src/test/axe.ts`, op basis van `axe-core`).
- Beide takken van conditionele handlers testen (niet alleen "is aangeroepen").
- Let op: `getByLabelText` matcht ook `aria-label` op niet-formulierelementen — specificeer de rol als het ertoe doet.
- Een module die I/O-client en pure helpers mengt: mock alleen de I/O, importeer pure helpers echt (`vi.importActual`).
- Letterlijk gespecificeerde copy vastpinnen op de dragende woorden.

## NEVER
- Implementatiedetails testen (state, interne functies, CSS-klassen).
- Snapshots als enige assertie.
- `waitFor` met side effects erin; vaste timeouts.
- Tests aanpassen tot groen zonder contractwijziging (rebuild-not-patch).

## Security-regels
- Tests voor XSS-sanitisatie (DOMPurify-pad), open-redirect-allowlist en weergave zonder ruwe foutmeldingen.

## Automatische check
- `vitest run --coverage` met drempel 90% op gewijzigde bestanden (`coverage.thresholds` + diff-check in CI).
- ESLint `eslint-plugin-testing-library` en `jest-dom`.

## Referenties
`references/testing.md` — config, setup, factories, component/hook/page-tests, i18n, valkuilen.

## Bron
react-frontend-expert §Quick Decision Rules (Tests), §Non-Negotiables 9; references/testing.md (behalve TanStack-hooktest → guardrail-tanstack-query).
