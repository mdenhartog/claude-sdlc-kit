---
name: guardrail-vue-nuxt
description: >
  Coding guardrail for Vue 3 and Nuxt 4 web apps in TypeScript, both server-side rendered (Nitro
  server routes, route rules, islands) and statically generated (ssr false, nuxt generate):
  structure, size limits and import boundaries, eager components, module allow-list, state per request, reactivity of large data and third-party objects,
  XSS sinks in Vue and in libraries that write HTML, payload and runtime-config leaks, CSP,
  dev-server security, minimum versions after the 2024-2026 advisories, and tests with Vitest,
  Nuxt test utils and Playwright. Load when writing, reviewing or testing Vue or Nuxt code, server
  routes or nuxt.config in a project whose CLAUDE.md lists guardrail-vue-nuxt as active.
---

# Guardrail: Vue 3 + Nuxt 4

## Scope & versions

- Nuxt 4.x (4.7.0 checked 2026-11-26), Vue 3.5, Vite 8 and Nitro 2 with h3 v1 (through Nuxt), vue-tsc 3, eslint-plugin-vue 10, @nuxt/eslint 1, @nuxt/test-utils 4, Vitest 5. Nuxt 3 is end of life since 31 July 2026: never start on it.
- **Minimum versions** (security advisories): `nuxt` ≥ 4.7.0, `vite` ≥ 8.3.7, `@nuxt/devtools` ≥ 3.3.1 (installed with every Nuxt). Checked on the installed tree, not only `package.json`.
- Applies to: `app/`, `server/`, `shared/`, `public/`, `nuxt.config.ts` and their tests. Rendering mode is a project decision (ADR); the mode-specific rules are in `references/ssr.md` and `references/static-spa.md`.

| Other guardrail | Applies | Replaced here |
|---|---|---|
| guardrail-typescript | strict tsconfig (through `typescript.tsConfig`), no `any`, complexity 8, functions ≤ 60 lines, Zod at the boundary | alias `@/` → `~/`; `import.meta.env.DEV` → `import.meta.dev` |
| guardrail-vite | security headers, SRI for remaining CDN assets, `.env*` ignored, gitleaks | alias, `vite build`/`dist/`, `/config.json`, package-manager rules: build is `nuxt generate` or `nuxt build`, output `.output/`, runtime config per `references/` |
| guardrail-vitest-rtl | queries by role and label, factories, no implementation details, axe per component | React packages → `@testing-library/vue`; file naming and projects per `references/config.md` |
| guardrail-docker, guardrail-a11y, guardrail-playwright, guardrail-openapi | as written | — |
| guardrail-api-client, guardrail-oauth2-oidc, guardrail-jwt | for `server/` routes and sessions | — |

## MUST — structure and layering

- Nuxt 4 layout: `app/` (`components/`, `composables/`, `utils/`, `pages/`), `server/` only with server-side rendering or API routes, `shared/` for code both use.
- Layers: pages and components → composables → `app/api/` (the only code that calls the API client; it validates responses with Zod) → server. `utils/` imports nothing from `vue`, `#app` or `app/api/`. ESLint enforces the directions: auto-imports have no import statement, so the kit's architecture check cannot see them.
- `<script setup lang="ts">`; type-based `defineProps<…>()` and `defineEmits<…>()`; multi-word names; one component per file; logic that is not rendering goes to a composable or a pure function in `utils/`.
- **Size limits** (defaults; a project may tighten them, loosening needs an ADR; unit plans copy them): `<script>` ≤ 150 lines, `<template>` ≤ 120, `<style>` ≤ 150, every `.ts` file in `app/`, `shared/` and `server/` (composables included) ≤ 150, function ≤ 60 and complexity ≤ 8 (guardrail-typescript). Blank lines do not count. Linted; a lint fixture over each limit proves the rule fires.
- **No import leaves the app root** (the folder with `nuxt.config.ts`): no parent-relative or absolute specifiers; no `import.meta.glob`, CSS `@import` or `url()` outside it; every `alias` in the resolved configuration points inside the app root or its `node_modules`. ESLint plus an import-boundary test (`references/config.md`).
- TypeScript strict in the resolved configuration (`typescript.strict` true, the default) and `nuxt typecheck` clean; guardrail-typescript applies to `.vue` script blocks too.
- Props are read-only; state flows down, events up. Shared client state through `useState` or a composable that creates its state per call — **never module-level `ref()`/`reactive()`** (with server-side rendering it is shared between requests and users).
- API data is typed from the API contract (generated types, guardrail-openapi). The app displays what the server sends; business rules stay on the server.
- Every data view has loading, error, empty and success states: the page or component that fetches owns loading and error; a presentational component that gets data through props renders empty and success. Users see fixed error copy, never a raw `error.message`.
- Stable accessible names on every interactive element; `data-testid` only where no accessible name exists.

## MUST — reactivity and third-party libraries

- Large datasets in `shallowRef`, replaced as a whole; no `watch` with `deep: true` on them; debounce input that triggers requests.
- Third-party instances (maps, charts, editors) are never reactive: `shallowRef` + `markRaw`; created in `onMounted`, destroyed in `onBeforeUnmount`; client-only with server-side rendering (dynamic import in `onMounted` or `<ClientOnly>`); with `ssr: false` imported statically, so no late chunk is needed.
- **A library that writes HTML outside Vue gets DOM elements rendered by a Vue component, never HTML strings with data**, through one typed wrapper module; the component is unmounted when the library closes it. Styling for that DOM is global CSS. Worked example: `references/leaflet.md`.
- A folder that wraps a third-party library (default `app/map/`; the project lists them) imports no `ref`, `reactive`, `toRef` or `toRefs` from `vue` (linted). The composable that owns the main dataset holds it in `shallowRef`; its test asserts `isShallow`.
- **Components load eagerly** (default): no `defineAsyncComponent`, no `Lazy`-prefixed components, no lazy-hydration props (`hydrate-*`), no dynamic `import()` of a `.vue` file. A panel, dialog or drawer opened long after page load breaks in a tab that outlived a redeploy (the old chunks are gone), and `emitRouteChunkError: 'automatic'` reloads only on the next navigation, which a single-route app never makes. An exception names the component in an ADR and adds `emitRouteChunkError: 'automatic-immediate'` (or an `app:chunkError` handler with fixed error copy) and the build A/B browser test (`references/static-spa.md`). Linted; the chunk check fails on any component that became a dynamic entry.

## NEVER

| Anti-pattern | Alternative |
|---|---|
| `v-html`; `:innerHTML`, `:srcdoc`, object `v-bind`; `h('div', { innerHTML })` | interpolation; a component per structure |
| HTML strings with data into a library (Leaflet `bindPopup`, `divIcon({ html })`, chart tooltips) | an element from a Vue component, through the wrapper |
| `:href`, `:src`, `navigateTo`, `<NuxtLink :to>` with a URL from data, unchecked | the URL helper (`references/patterns.md`) |
| user data in `:style` or `<style>`; `on*` bound to data | class bindings; handlers in code |
| module-level `ref()`/`reactive()` | `useState` or state per component |
| secrets, tokens or private data in `useState`, `useFetch` results, `runtimeConfig.public`, `NUXT_PUBLIC_*`, `VITE_*` | server-only `runtimeConfig`; `pick`; `serialize: false` |
| `cache`, `swr` or `isr` on authenticated or personalised routes (also via `'/**'`) | `cache: false` on those routes, tested |
| auth only in route rules or route middleware | checks inside every server handler and data loader |
| island props into `<component :is>` or `h()`; templates compiled at runtime (`vue.runtimeCompiler: true`) | compiled components; a fixed component map |
| `useHead` with user content | `useHeadSafe` |
| `reactive()`/deep `ref()` around a map or a big array | `shallowRef` + `markRaw` |
| `defineAsyncComponent`; `<LazyPanel>`; `hydrate-on-*`; `import('./Panel.vue')` | a static import or an unprefixed auto-import; an ADR per exception |
| `../` or absolute imports; an `alias` or `import.meta.glob` reaching outside the app root | `~/` inside the app; shared code in `shared/` or a package |
| a Nuxt module not on the allow-list; an inline module function outside `modules/` | the allow-list file (`references/config.md`); local modules in `modules/` |
| `extends` with a remote layer (`github:`, `gh:`, `gitlab:`, `bitbucket:`, a URL) | local layers only; remote code arrives as a locked dependency |
| `nuxt dev --host`/`--tunnel` on an untrusted network; `allowedHosts: true`; `cors: true`; Nuxt's default wide `fs.allow` | `localhost`, DevTools off, `fs.allow` = the app folder |
| Nuxt modules with remote providers (fonts, images, analytics) without a decision | bundled or self-hosted assets |

## Security rules

Details: `references/security.md`, `references/ssr.md`, `references/static-spa.md`. OWASP ASVS 4.0.3.

- Severity in reviews: data reaching an HTML, URL or script sink, a secret in client code or the payload, and cache or state shared between users are **High** and block the merge; other MUST/NEVER violations are **Medium** and block the merge; review-only items are **Low**.

- XSS: Vue escapes interpolation and attribute bindings only; every sink in the NEVER table is linted (V5.3.3, V5.2.1, V5.1.5). No runtime template compilation, no `unsafe-eval` (V5.2.4).
- CSP without `unsafe-inline` or `unsafe-eval` in `script-src`, plus `frame-ancestors 'none'`, `base-uri 'none'`, `object-src 'none'` (V14.4.3, V14.4.7): a per-request nonce with server-side rendering; exact hashes of the expected inline scripts for static output. `nosniff` on every response (V14.4.4). SRI for any CDN asset that remains (V14.2.3).
- Payload and build output carry no private data, no build-time environment values, no source maps and no devtools hooks (V14.3.2, V14.2.2, V8.3.1).
- Server routes: schema validation, authorisation per handler and per object, CSRF protection for cookie sessions, rate and size limits, no internals in errors (`references/ssr.md`).
- Dev server: DevTools off by default; `fs.strict`; `fs.allow` replaced by the app folder; repository data and secrets folders denied; `localhost` only (`references/config.md`).
- Dependencies: Nuxt pinned exactly; modules and layers only from the project's allow-list (default: `@nuxt/eslint`, `@nuxt/test-utils/module`, plus `nuxt-security` with server-side rendering), checked on the resolved `modules` and on every installed `nuxt-*`, `@nuxtjs/*` and third-party `@nuxt/*` package; `telemetry: false`; install with scripts off, then `nuxt prepare`; audit all dependencies (Nuxt, Vite and Vue are build-time packages that ship code to the browser) at level high with recorded, time-boxed exceptions; `npm audit signatures` (V14.2.1, V14.2.4).
- Browser storage holds only the keys the project lists; no customer data (V8.2.2).

## Test rules (TDD)

- Reviewing code without its tests: list the required tests as follow-ups; they block the merge when the change under review is the whole pull request.
- Unit first: pure logic in `utils/` with plain Vitest (fake timers for debounce; date code under two time zones).
- Components with `@testing-library/vue` (default); `@vue/test-utils` only for emitted events or provide/inject, with a comment. Components that need Nuxt in the `nuxt` Vitest project (`*.nuxt.test.ts`, `mountSuspended`/`renderSuspended`). Network: `registerEndpoint` in the `nuxt` project, MSW in plain unit tests, never both in one test.
- Composables with lifecycle hooks through a small host component; assert cleanup on unmount (`map.remove` called, no listeners left) and `isProxy(instance) === false`, `isShallow(dataRef) === true`. Every composable that holds a third-party instance or the main dataset has these assertions.
- Factories typed from the generated API types; one shared XSS fixture fills every string field; every component that renders data has a test showing the payload as text.
- Lint fixtures: one bad example per NEVER row and per size limit must fail lint; good examples (an eagerly imported panel among them) must pass (`references/config.md`).
- A configuration test loads the resolved Nuxt and Vite configuration (`loadNuxt` from `@nuxt/kit`) and asserts every pinned setting, the module allow-list, `extends`, `alias`, `telemetry` and `typescript.strict`; reading the text of `nuxt.config.ts` is not enough.
- Static output: the build-output scan with an HTML parser and canary values. Server-side rendering: the end-to-end tests of `references/ssr.md` (401/403/400 per route, two users never see each other's data, payload allow-list, no cache rule on authenticated routes).
- Browser tests (Playwright, three viewports, axe per state) for what needs a real browser: rendering of third-party libraries, CSP violations (with a report-only Trusted Types header), keyboard paths.
- Coverage with `@vitest/coverage-v8` over `app/**/*.{ts,vue}` and `server/**/*.ts`, generated types excluded; thresholds from the project's decision.

## Automatic check

- ESLint: `withNuxt` + typescript-eslint `strictTypeChecked` + `eslint-plugin-no-unsanitized` + the Vue, size, import-boundary, eager-component, wrapper-folder and sink rules of `references/config.md`; the lint-fixture test proves each rule fires.
- `nuxt typecheck` (vue-tsc) in pre-commit for changed files and in CI.
- Tests in the `node` Vitest project: configuration, import boundary, module allow-list, and after the build the chunk check.
- CI (`references/config.md`): install with scripts off, `nuxt prepare`, lint, typecheck, Vitest with coverage and shuffle, `nuxt generate` or `nuxt build`, the chunk check, the output scan or the end-to-end suite, the minimum-version check on the installed tree, audit and signatures.
- Review only (no reliable automatic check): fixed error copy; which data besides the main dataset is large enough for `shallowRef`.

## References

- `references/config.md` — dev-server hardening, ESLint, Vitest projects, configuration test, import boundary, module allow-list, chunk check, version check, output scan, CI.
- `references/ssr.md` — state per request, payload, runtime config, server routes, caching, islands, CSP nonces, headers, tests.
- `references/static-spa.md` — pinned settings, CSP hashes for Nuxt's inline scripts, long-open tabs.
- `references/security.md` — XSS sinks, build-time leaks, dev-server advisories, storage.
- `references/leaflet.md` — libraries that write HTML outside Vue, worked out for Leaflet.
- `references/patterns.md` — Leaflet composable, `mountInto`, URL helper, typed component.

## Source

- Nuxt 4 docs (nuxt.com/docs/4.x): configuration (`modules`, `extends` with remote sources, `components`, `alias`, `telemetry`, `typescript`), components (`Lazy` prefix, lazy hydration), experimental features (`emitRouteChunkError` values, checked 2026-11-28), rendering and route rules, deployment, prerendering, state management, data fetching, runtime config, error handling, `NuxtIsland`, `useHeadSafe`, testing, commands, roadmap; Nuxt and Vite security advisories (GitHub), checked 2026-11-26.
- Vue docs: security, reactivity advanced, performance, tooling. Vite docs: server options. v1.h3.dev; nitro.build/guide/cache; nuxt-security.vercel.app; github.com/atinux/nuxt-auth-utils.
- eslint.vuejs.org (`no-restricted-syntax` on the template AST, `max-lines-per-block`, checked 2026-11-28); mozilla/eslint-plugin-no-unsanitized; nuxt.com/modules/eslint.
- OWASP Cheat Sheets: XSS Prevention, DOM-based XSS, Content Security Policy, CSRF Prevention, SSRF Prevention; OWASP ASVS 4.0.3 V5, V8, V14.
