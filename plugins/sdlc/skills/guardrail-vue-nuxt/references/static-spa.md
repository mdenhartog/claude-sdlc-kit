# guardrail-vue-nuxt — static single-page apps (`ssr: false`, `nuxt generate`)

## Pinned settings

```ts
// nuxt.config.ts (fragment, static mode)
export default defineNuxtConfig({
  ssr: false,
  sourcemap: { client: false, server: false },
  vue: { runtimeCompiler: false },
  runtimeConfig: { public: {} }, // empty or a written allow-list
  experimental: {
    appManifest: false, // otherwise the client fetches /_nuxt/builds/meta/* and polls /_nuxt/builds/latest.json
    entryImportMap: false, // otherwise an inline import map needs a CSP hash
    emitRouteChunkError: 'automatic-immediate', // safety net; components still load eagerly (SKILL.md)
  },
  nitro: { prerender: { crawlLinks: false, routes: ['/'] } }, // list the routes the app has
});
```

The configuration test (`config.md`) adds rows for each of these, and fails when a `server/` folder exists: a static app has no server endpoints.

- With `ssr: false`, `experimental.payloadExtraction` is forced off: there is no payload file with data.
- `nuxt generate` writes `.output/public/index.html`, `200.html` (fallback for client-side routing) and `404.html`, both empty shells. Serve `index.html` for `/`; route to `200.html` only when the app uses client-side routing; otherwise remove both or keep them unreachable.
- `app/spa-loading-template.html` holds the static shell users see before JavaScript runs (header, background, loading text). Nothing date-dependent goes in it.
- Nothing fetches data at build time; there is no server to fetch from.

## Runtime configuration

`NUXT_PUBLIC_*` overrides apply to a running Nitro server. In a static build the public values are fixed when `nuxt generate` runs (unconfirmed by the docs; treat it so). Environment-specific values (for example an API base path) come from relative URLs or a `config.json` served next to the page, never from secrets baked into the build.

## CSP with Nuxt's inline scripts

The generated `index.html` contains inline scripts; check the real output of the installed version:

- `<script type="importmap">` — present unless `experimental.entryImportMap: false`; executed, needs a hash.
- `<script type="application/json" id="__NUXT_DATA__">` — data, not executed, no hash.
- `<script>window.__NUXT__={};window.__NUXT__.config={…}</script>` — executed, needs a hash; its content changes with every build (build id).

Nuxt has no built-in hash or nonce for static output. Two ways:

1. **Build-time manifest (preferred)**: a build step lists every executable inline script, checks it against the expected set and patterns (the config script may only hold `public` keys from the allow-list and `app` with `baseURL`, `buildId`, `buildAssetsDir`, `cdnURL`), and writes the hashes to a manifest the server reads into its CSP header.
2. **Hash at serve time**: the server hashes the inline scripts of the file it serves. This trusts whatever the build put into the file, so the build-output scan must fail on any unexpected inline script, including scripts with attributes that a simple pattern would miss.

`script-src` never contains `unsafe-inline` or `unsafe-eval`. `frame-ancestors`, `base-uri 'none'` and `object-src 'none'` come from the server header, not a `<meta>` tag.

## Long-open tabs after a redeploy

Hashed chunks of the previous build disappear on redeploy. Panels, dialogs and drawers a user opens later are imported eagerly (no `Lazy` prefix, no `defineAsyncComponent`, no lazy hydration, no dynamic `import()` of a component or of a library they need); the lint rules and the chunk check (`config.md`) enforce it. `emitRouteChunkError: 'automatic'` reloads only on the next route navigation, so a single-route app sets `'automatic-immediate'` (reload at once) or `'manual'` with an `app:chunkError` handler that shows fixed error copy. `index.html` is served `no-store`; hashed `/_nuxt/` files `immutable` with a long max-age.

## Tests (static mode)

- Configuration rows above, plus "no `server/` folder".
- Build-output scan of `.output/public` (`config.md`): exact inline-script set, no payload file, no source maps, no canary values.
- A browser test loads the page from build A, switches the server to build B, and opens every panel, dialog and drawer.
