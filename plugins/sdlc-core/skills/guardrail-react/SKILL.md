---
name: guardrail-react
description: >
  Coding guardrail for React components and hooks (web): component rules, hooks, state placement,
  pure setState updaters, error/loading/empty states, performance, component reuse and web
  security (XSS, token handling, redirects). Load when building, reviewing or testing React
  components in a project whose CLAUDE.md lists guardrail-react as active.
---

# Guardrail: React (web)

## MUST — componenten
- Alleen functionele componenten; één component per bestand; `PascalCase.tsx`; props-interface `ComponentNameProps` naast de component.
- Composition boven prop drilling (max. 2 niveaus); Context alleen voor kleine, gefocuste UI-state.
- Elke data-afhankelijke weergave heeft **loading (skeleton), error, empty en success**; nooit een leeg scherm.
- Error boundary per pagina; pagina's lazy via `React.lazy` + `Suspense`.
- Styling alleen via Tailwind-tokens (guardrail-tailwind); geen inline style-objecten in render.
- JSDoc met `@example` op geëxporteerde componenten.
- **Hergebruik**: controleer of een component eigen "chrome" (koppen, stapnummers, copy uit een feature-namespace) rendert. Past dat niet in de nieuwe context: headerless variant extraheren of melden — nooit stil mismatchende copy shippen.
- Een bundel van M nieuwe capabilities over N sibling-componenten: één interface voor de bundel in het consumerende shell-bestand, één prop per sibling.
- Letterlijk gespecificeerde UI-copy wordt letterlijk overgenomen; dragende woorden worden in tests vastgepind.

## MUST — hooks & state
| Situatie | Oplossing |
|---|---|
| server-state | TanStack Query (guardrail-tanstack-query) |
| lokale UI-state | `useState`/`useReducer` |
| gedeelde UI-state | kleine Context |
| URL-state | router (`useSearchParams`, `useParams`) |
| formulieren 3+ velden | eigen `use{Form}Form` hook met getypeerde state |
- Hooks bovenaan, nooit conditioneel; custom hooks beginnen met `use` en hebben een expliciet returntype.
- Effects ruimen op; geen data fetching in `useEffect`.
- **`setState`-updaters zijn puur**: geen `.push`, `ref.current.set`, promises of callbacks binnen `setState(prev => ...)` (React roept updaters meerdere keren aan). Spiegel state in een ref en doe side effects erbuiten.
- Memoisatie alleen na profiling; stabiele `key` (entity-id), nooit array-index bij dynamische lijsten.
- Een "kan niet slagen"-fout (bv. `not_found`) is een scherm-invariant: alle CTA's die dezelfde mutatie triggeren (ook in dialogen en Enter-submit) worden uitgeschakeld.

## NEVER
Class components · mutaties tijdens render · `dangerouslySetInnerHTML` zonder DOMPurify · `navigate()` met ruwe gebruikersinput · ruwe `error.message` tonen · `outline: none` zonder `:focus-visible`-vervanging.

## Security-regels (details: `references/security.md`)
- XSS: alleen gesanitiseerde HTML (DOMPurify); geen `javascript:`-URL's in `href`.
- Tokens: access-token alleen in geheugen, refresh-token in `httpOnly`-cookie; voorkeur BFF-patroon (guardrail-oauth2-oidc). Nooit tokens in `localStorage` of logs.
- CSRF-token in mutaties (interceptor) bij cookie-auth.
- Open redirect: `redirectTo` valideren tegen allowlist.
- Clickjacking via CSP `frame-ancestors` (server).

## Test-regels (TDD)
- Minimaal: render, interactie, error/loading/empty, randgevallen en a11y per component (guardrail-vitest-rtl).
- Test beide takken van conditionele mutatie-handlers, niet alleen dat ze aangeroepen zijn.

## Automatische check
- ESLint `eslint-plugin-react`, `react-hooks` (incl. `exhaustive-deps`), `jsx-a11y`, `no-danger`; complexity-regels uit guardrail-typescript.

## Referenties
`references/patterns.md` (component, custom hook, form hook, error boundary), `references/security.md`.

## Bron
react-frontend-expert §React Standards, §Non-Negotiables 3/4/5/7/9, §Patterns/Anti-patterns, §Quick Decision Rules; references/patterns.md, references/security.md (behalve env/CSP/deps → guardrail-vite).
