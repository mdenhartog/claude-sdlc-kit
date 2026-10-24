---
name: guardrail-react
description: >
  Coding guardrail for React components and hooks (web): component rules, hooks, state placement,
  pure setState updaters, error/loading/empty states, performance, component reuse and web
  security (XSS, token handling, redirects). Load when building, reviewing or testing React
  components in a project whose CLAUDE.md lists guardrail-react as active.
---

# Guardrail: React (web)

## MUST — components
- Function components only; one component per file; `PascalCase.tsx`; a `ComponentNameProps` interface next to the component.
- Composition over prop drilling (max. 2 levels); Context only for small, focused UI state.
- Every data-dependent view has **loading (skeleton), error, empty and success**; never a blank screen.
- An error boundary per page; pages lazy via `React.lazy` + `Suspense`.
- Styling only with Tailwind tokens (guardrail-tailwind); no inline style objects in render.
- JSDoc with `@example` on exported components.
- **Reuse**: check whether a component renders its own "chrome" (headings, step numbers, copy from a feature namespace). If that does not fit the new context: extract a headerless variant or flag it — never ship mismatching copy silently.
- A bundle of M new capabilities across N sibling components: one interface for the bundle in the consuming shell file, one prop per sibling.
- Literally specified UI copy is used literally; the load-bearing words are pinned in tests.
- Stable, accessible names (roles/labels) on every interactive element — e2e tests and GAMP 5 evidence rely on them.

## MUST — hooks & state
| Situation | Solution |
|---|---|
| server state | TanStack Query (guardrail-tanstack-query) |
| local UI state | `useState`/`useReducer` |
| shared UI state | small Context |
| URL state | router (`useSearchParams`, `useParams`) |
| forms with 3+ fields | a dedicated `use{Form}Form` hook with typed state |
- Hooks at the top level, never conditional; custom hooks start with `use` and have an explicit return type.
- Effects clean up; no data fetching in `useEffect`.
- **`setState` updaters are pure**: no `.push`, `ref.current.set`, promises or callbacks inside `setState(prev => ...)` (React calls updaters more than once). Mirror the state in a ref and do side effects outside.
- Memoisation only after profiling; stable `key` (entity id), never the array index for dynamic lists.
- A "cannot succeed" error (e.g. `not_found`) is a screen invariant: every CTA that triggers the same mutation (also in dialogs and Enter-submit) is disabled.

## NEVER
Class components · mutations during render · `dangerouslySetInnerHTML` without DOMPurify · `navigate()` with raw user input · showing raw `error.message` · `outline: none` without a `:focus-visible` replacement.

## Security rules (details: `references/security.md`)
- XSS: only sanitised HTML (DOMPurify); no `javascript:` URLs in `href`.
- Tokens: access token only in memory, refresh token in an `httpOnly` cookie; preferably the BFF pattern (guardrail-oauth2-oidc). Never tokens in `localStorage` or logs.
- CSRF token in mutations (interceptor) with cookie auth.
- Open redirect: validate `redirectTo` against an allowlist.
- Clickjacking via CSP `frame-ancestors` (server).

## Test rules (TDD)
- At least: render, interaction, error/loading/empty, edge cases and a11y per component (guardrail-vitest-rtl).
- Test both branches of conditional mutation handlers, not only that they were called.

## Automatic check
- ESLint `eslint-plugin-react`, `react-hooks` (incl. `exhaustive-deps`), `jsx-a11y`, `react/no-danger`; complexity rules from guardrail-typescript.

## References
`references/patterns.md` (component, custom hook, form hook, error boundary), `references/security.md`.

## Source
react-frontend-expert §React Standards, §Non-Negotiables 3/4/5/7/9, §Patterns/Anti-patterns, §Quick Decision Rules; references/patterns.md, references/security.md (except env/CSP/deps → guardrail-vite).
