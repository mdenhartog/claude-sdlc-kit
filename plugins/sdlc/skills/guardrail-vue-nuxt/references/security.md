# guardrail-vue-nuxt — security

OWASP ASVS 4.0.3 ids. Server-side rendering and server routes: `ssr.md`. CSP for static output: `static-spa.md`.

## 1. XSS in Vue and in libraries that write HTML

Vue escapes text interpolation (`{{ }}`) and attribute bindings. It does **not** protect:

| Sink | Why it is dangerous | Use instead | Lint |
|---|---|---|---|
| `v-html`; `:innerHTML`, `:inner-html`, `:srcdoc`; object `v-bind` | raw HTML | interpolation, components | `vue/no-v-html`, `vue/no-restricted-v-bind` |
| `h('div', { innerHTML })`, `{ 'innerHTML': x }` | raw HTML | components | `no-restricted-syntax` (both key forms) |
| `:href`, `:src`, `navigateTo(url)`, `<NuxtLink :to>` with data | Vue does not sanitise `javascript:` or `data:` URLs | the URL helper | `vue/no-restricted-syntax` on URL bindings |
| `:style` or `<style>` with user data | clickjacking, data exfiltration through CSS | class bindings; allow-listed properties | review |
| `on*` attributes bound to data | script execution | handlers in code | review |
| templates compiled at runtime | arbitrary code, needs `unsafe-eval` | compiled components | configuration test (`vue.runtimeCompiler` false) |
| library sinks (Leaflet, chart tooltips, editors) | the library sets `innerHTML` | elements through one wrapper | `leaflet.md` rules, per library |
| `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write` | DOM XSS sinks | `textContent`, DOM APIs | `no-unsanitized/property`, `no-unsanitized/method` |
| error messages built into HTML | exception text can carry markup | fixed copy or text nodes | review + XSS fixture tests |

Never mount Vue on a node that already holds server-rendered or user content. Raw HTML from users is allowed only after a recorded decision, sanitised with DOMPurify kept up to date.

Tests: the shared XSS fixture (`<img src=x onerror=window.__xss=1>`) in every string field and error message; assert the text is visible and `window.__xss` stays undefined. Browser tests run with `Content-Security-Policy-Report-Only: require-trusted-types-for 'script'` and fail on any report: it catches strings that reach HTML sinks inside libraries.

Sources: vuejs.org/guide/best-practices/security; OWASP XSS Prevention and DOM-based XSS Prevention Cheat Sheets; ASVS V5.1.5, V5.2.1, V5.2.4, V5.3.3.

## 2. Build-time and payload leaks

- `runtimeConfig.public`, `NUXT_PUBLIC_*`, `VITE_*` and any `process.env` value read in `nuxt.config.ts` can end up in the client bundle or the server build. Nothing secret goes there; private values come from `NUXT_*` variables at runtime (server-side rendering only).
- With server-side rendering, `useState` and data-fetching results are serialised into `__NUXT_DATA__` (`ssr.md`).
- Build output: no `.map` files, no `sourceMappingURL`, no `__VUE_DEVTOOLS_GLOBAL_HOOK__`; `sourcemap.client: false` for builds.
- Test: build with canary values in the environment and a canary record in the repository's data folder, then scan the output (`config.md`).

Sources: nuxt.com/docs/4.x/guide/going-further/runtime-config; ASVS V8.3.1, V14.2.2, V14.3.2.

## 3. Dev server

The developer machine usually holds secrets and data, and the dev server is reachable from every website the developer opens.

| Risk | Advisory examples (GitHub advisory database) | Rule |
|---|---|---|
| DevTools RPC reachable from a website or the LAN: command execution | CVE-2024-23657 (GHSA-rcvg-rgf7-pppv); CVE-2026-71319 (GHSA-279x-mwfv-vcqv, critical, fixed in `@nuxt/devtools` 3.3.1) | DevTools off by default; opt in per machine |
| Vite serves files outside the app (`fs.deny` bypasses with query strings, Windows paths, HTML) | CVE-2025-30208, CVE-2025-31125, CVE-2025-31486, CVE-2025-32395, CVE-2025-46565, CVE-2025-58751, CVE-2025-58752, CVE-2025-62522; CVE-2026-39364, CVE-2026-53571 | Vite ≥ 8.3.7; `fs.strict`; `fs.allow` replaced by the app folder; data and secrets folders denied |
| Code execution through a virtual module when the server listens on the network | GHSA-p4f5-76q4-ffq7 (critical, fixed in Vite 8.3.7) | never `--host` on an untrusted network |
| DNS rebinding and cross-origin reads | CVE-2025-24010 (GHSA-vg6x-rcgg-rjx6) | keep `allowedHosts` and `cors` at their defaults |
| Nuxt widens `fs.allow` to a parent folder | CVE-2026-128070 (GHSA-mjrq-cffv-q4qc, fixed in Nuxt 4.6.4) | Nuxt ≥ 4.7.0; `workspaceDir` and `fs.allow` set explicitly |
| Dev server leaks private runtime config | GHSA-648h-gw55-m2g7, GHSA-h5xj-x893-p5f7 (fixed in 4.6.3 and 4.7.0) | Nuxt ≥ 4.7.0 |

Test the dev configuration in CI: with a canary file in the repository's data folder, requests for `/_nuxt/@fs/<path>/data/canary.json` (also with `?raw??` and `?import&raw`), `/@fs/<path>/.env?raw` and the DevTools route are refused and the body holds no canary; a request with a foreign `Host` is refused; a foreign `Origin` gets no `Access-Control-Allow-Origin`.

Sources: vite.dev/config/server-options; github.com/vitejs/vite/security/advisories; github.com/nuxt/nuxt/security/advisories; api.github.com/advisories (checked 2026-11-26); ASVS V14.2.1, V14.3.2.

## 4. Client state and storage

- No customer data in `localStorage`, `sessionStorage`, IndexedDB or a service worker cache; the project lists the keys the app may write, and a test checks that nothing else appears.
- Data shown in a popup, panel or dialog is released when it closes: unmount the component, clear its refs, no `keep-alive` for it.

Source: ASVS V8.2.2.
