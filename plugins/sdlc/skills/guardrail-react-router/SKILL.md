---
name: guardrail-react-router
description: >
  Coding guardrail for React Router in web apps: typed route constants, lazy routes, protected and
  role-guarded routes, URL state and safe redirects. Load when adding or reviewing routes, guards
  or navigation in a project whose CLAUDE.md lists guardrail-react-router as active.
---

# Guardrail: React Router

## MUST
- Routes in one place `src/router/index.tsx` (data router: `createBrowserRouter`), paths as typed constants in `src/router/paths.ts`.
- Pages lazy loaded, each with an error element/boundary.
- Protected routes via `ProtectedRoute` / `RoleGuard` in `src/router/guards/` (see `references/patterns.md`). The client guard is UX; **the real authorization happens in the API**.
- URL state (filters, pagination) via `useSearchParams`, validated with Zod when read.
- 404 and "no access" routes with clear text and a way back.

## NEVER
- `navigate(userInput)` or `<Navigate to={param}>` without an allowlist check (open redirect).
- Sensitive data in the URL (tokens, PII) — it ends up in logs and history.
- Hard-coded path strings scattered across components.

## Test rules (TDD)
- Per guard: access allowed, denied (redirect to login), wrong role (403 page).
- Router integration test with `createMemoryRouter`.

## Automatic check
- ESLint `no-restricted-syntax` on string-literal paths in `navigate(`; a test that renders every route in `paths.ts`.

## References
`references/patterns.md` — route definition and ProtectedRoute.

## Source
react-frontend-expert §Project Structure (router), §Quick Decision Rules (auth route); references/patterns.md §Route Definition, §ProtectedRoute.
