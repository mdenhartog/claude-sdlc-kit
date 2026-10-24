# Web

- Structuur: `src/components`, `src/pages`, `src/hooks`, `src/api/<domein>/{types,api,queries}.ts`, `src/router`.
- Styling alleen met tokens uit `packages/tokens` (geen arbitrary values); mobile-first, getest op mobiel, tablet en desktop.
- Tests: `pnpm test` (Vitest + Testing Library + axe), `pnpm e2e` (Playwright tegen `docker compose --profile prod-like`).
- Guardrails: guardrail-typescript, guardrail-react, guardrail-react-router, guardrail-tanstack-query, guardrail-vite, guardrail-tailwind, guardrail-vitest-rtl, guardrail-playwright, guardrail-a11y.
