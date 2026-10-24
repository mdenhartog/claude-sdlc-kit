---
name: guardrail-react-router
description: >
  Coding guardrail for React Router in web apps: typed route constants, lazy routes, protected and
  role-guarded routes, URL state and safe redirects. Load when adding or reviewing routes, guards
  or navigation in a project whose CLAUDE.md lists guardrail-react-router as active.
---

# Guardrail: React Router

## MUST
- Routes centraal in `src/router/index.tsx` (data router: `createBrowserRouter`), paden als getypeerde constanten in `src/router/paths.ts`.
- Pagina's lazy geladen, elk met een error element/boundary.
- Beveiligde routes via `ProtectedRoute` / `RoleGuard` in `src/router/guards/` (zie `references/patterns.md`). De client-guard is UX, **de echte autorisatie gebeurt in de API**.
- URL-state (filters, paginatie) via `useSearchParams`, gevalideerd met Zod bij inlezen.
- 404- en "geen toegang"-routes met duidelijke tekst en een weg terug.

## NEVER
- `navigate(userInput)` of `<Navigate to={param}>` zonder allowlist-check (open redirect).
- Gevoelige data in de URL (tokens, PII) — die komt in logs en history.
- Hardcoded padstrings verspreid door componenten.

## Test-regels (TDD)
- Per guard: toegang toegestaan, geweigerd (redirect naar login), verkeerde rol (403-pagina).
- Router-integratietest met `createMemoryRouter`.

## Automatische check
- ESLint `no-restricted-syntax` op string-literal paden in `navigate(`; test die alle `paths.ts`-routes rendert.

## Referenties
`references/patterns.md` — route-definitie en ProtectedRoute.

## Bron
react-frontend-expert §Project Structure (router), §Quick Decision Rules (auth route); references/patterns.md §Route Definition, §ProtectedRoute.
