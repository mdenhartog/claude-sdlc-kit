# guardrail-vue-nuxt — server-side rendering and Nitro server routes

Applies when `ssr` is true (the default), with hybrid `routeRules`, or when the app has a `server/` folder. Nuxt 4 runs on Nitro 2 with **h3 v1** (docs: v1.h3.dev, not h3.dev). The server is a backend with its own trust boundary: guardrail-api-client, guardrail-openapi and the identity guardrails (guardrail-oauth2-oidc, guardrail-jwt) apply to it as to any backend.

## State per request

- Never define `ref()` or `reactive()` at module level in composables, plugins or stores: on the server it is shared by every request and leaks one user's data to another. Use `useState('key', () => …)` or state created inside `setup()`.
- `useState` and `useAsyncData`/`useFetch` results are serialised into the page payload (`__NUXT_DATA__`) and readable in the browser. Never put secrets, tokens, private `runtimeConfig` values or data the user may not see into them.
- Keep the payload small and need-to-know: `pick` or `transform` on `useFetch`/`useAsyncData`; `serialize: false` (Nuxt 4.6+) keeps data out of the payload and refetches on the client.
- Calls with the same key share `data`, `error` and `status`; give keys that include every input (ids, filters), or let Nuxt derive them. Options such as `transform`, `pick` and `default` must match across calls that share a key.
- Server-side `useFetch` with a relative URL forwards the user's cookies and headers to your own API. Never forward them to external APIs; with `useRequestHeaders`, pick named headers only (never `host`, `x-forwarded-*`, `content-length`).

## Runtime configuration

- Keys outside `runtimeConfig.public` are server-only; read them with `useRuntimeConfig(event)` in server handlers, never in components. Everything in `public` reaches every browser.
- Private defaults in `nuxt.config.ts` stay empty; values come from `NUXT_*` environment variables at runtime. `process.env.X` read in `nuxt.config.ts` is written into the server build.
- `NUXT_APP_SECRET` (at least 32 characters) is set in production when sessions use it (nuxt-auth-utils).

## Server routes (`server/api`, `server/routes`, `server/middleware`)

- Validate every input with a schema (Zod, guardrail-typescript): `readValidatedBody`, `getValidatedQuery`, `getValidatedRouterParams`. Check `content-type` yourself: `readBody` also parses form-encoded bodies. `assertMethod` for the allowed method.
- Authorisation inside each handler (`requireUserSession` or the project's equivalent) and object-level checks on every id. Route rules and route middleware are **not a security boundary**: the Nuxt docs say so, and 2026 advisories showed bypasses through case and path encoding.
- Errors: `createError({ status, statusText, message, data })` — `message` and `data` are sent to the client by design, so they hold user-facing text only; internals go to the server log or `cause` (never sent in production). Unhandled errors must not carry upstream URLs or bodies (CVE-2026-128075, fixed in 4.6.4).
- CSRF: nothing is built in. Cookie-authenticated state-changing routes use SameSite cookies plus a CSRF token (nuxt-security `csrf: true`, off by default) or an origin check.
- Rate limits, body-size limits and CORS: configure them explicitly (nuxt-security `rateLimiter`, `requestSizeLimiter`, `corsHandler`, or the platform). nuxt-security's in-memory limiter is per instance and not enough for several instances.
- Client IP and host from `x-forwarded-*` only when the proxy is trusted (`getRequestIP(event, { xForwardedFor: true })` is opt-in).
- Server-side `$fetch` with a URL influenced by the user: allow-list of hosts, no redirects to internal addresses (OWASP SSRF Prevention Cheat Sheet).

## Caching and route rules

- Never put `cache`, `swr` or `isr` on authenticated or personalised pages or APIs, also not through a catch-all `'/**'` rule. A cached SSR page or payload is served to every user (CVE-2026-71316, GHSA-jxc9-w3j6-pwp2). Exclude them with a more specific `cache: false` rule and test it.
- `defineCachedHandler` keys on origin, path and method by default; cookies are stripped. Never add per-user values to `varies`; use `shouldBypassCache` for responses that must never be shared.
- `redirect` and `proxy` route rules run before server middleware and may be handled by the hosting platform: not for authorised endpoints.

## Server components (islands)

- Island props travel as GET query parameters (logs, CDN caches, `Referer`): no sensitive data in them.
- Treat island props as attacker-controlled: never pass them to `<component :is>`, `h()` or a polymorphic `as` prop (CVE-2026-71320, server-side code execution, fixed in 4.5.1).
- Remote islands (`componentIslands: 'local+remote'`) render remote HTML like `v-html`: trusted sources only.

## Head and navigation

- User-controlled head content only through `useHeadSafe`, never `useHead`.
- `navigateTo` and `<NuxtLink>` with a URL from data go through the URL helper first; `navigateTo(url, { external: true })` only to allow-listed hosts (open-redirect and XSS advisories 2024–2026, all fixed by 4.7.0).

## CSP with server-side rendering

- A per-request nonce with `strict-dynamic` (nuxt-security: `nonce: true`, on by default; for prerendered pages it uses hashes in a meta tag). Remove `'unsafe-inline'` and `https:` from nuxt-security's default `script-src` once `strict-dynamic` is in place, or document why they stay as fallback for old browsers.
- A cached HTML response replays the same nonce to every user; pages with a nonce are not cached (unconfirmed in the docs; treat it so).
- External scripts through `useScript`; no inline event handlers (`useHead` with `on*`, Nuxt Image's inline `onerror`).

## Security headers

nuxt-security sets `nosniff`, HSTS, `Referrer-Policy: no-referrer`, COOP/CORP, `X-Frame-Options` and a Permissions-Policy by default; keep them, add `frame-ancestors 'none'` to the CSP, and assert the headers in an end-to-end test. Without nuxt-security, set them in `routeRules` `headers` or at the proxy.

## Tests (server-side rendering)

- End-to-end with `@nuxt/test-utils/e2e`: `setup({ server: true })`; `fetch(url)` for status, headers and CSP; `$fetch(url)` for the rendered HTML; `createPage()` for the browser. Runtime and e2e helpers never in the same file.
- For every server route: a request without a session gets 401; another user's id gets 403 or 404; an invalid body gets 400 with no internals in the response.
- A test renders a page while two different users are signed in and asserts neither sees the other's data in the HTML or `__NUXT_DATA__` (cross-request pollution and caching).
- A test asserts that the payload of each page holds only the allow-listed fields (scan `__NUXT_DATA__` for canary values of private config and server-only fields).
- A configuration test asserts that no `cache`, `swr` or `isr` rule matches an authenticated route.

## Sources

nuxt.com/docs/4.x: state management, data fetching, `useAsyncData`, `useNuxtApp`, runtime config, error handling, rendering (route rules), `NuxtIsland`, `useHeadSafe`, testing; v1.h3.dev/utils/request; nitro.build/guide/cache; nuxt-security.vercel.app (CSP, strict CSP, CSRF, rate limiter, configuration); github.com/atinux/nuxt-auth-utils; github.com/nuxt/nuxt/security/advisories (checked 2026-11-26); OWASP SSRF Prevention and CSRF Prevention Cheat Sheets.
