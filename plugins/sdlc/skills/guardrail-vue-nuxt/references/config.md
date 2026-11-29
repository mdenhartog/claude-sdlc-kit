# guardrail-vue-nuxt — configuration and checks

Examples for Nuxt 4. Resolve the latest compatible versions with the project's package manager; the minimum versions are in `SKILL.md`. Items marked *verify* depend on Nuxt or Vite internals: confirm them against the installed version with the configuration test below before relying on them.

## Dev server (both rendering modes)

```ts
// nuxt.config.ts (fragment)
import { fileURLToPath } from 'node:url';
import { normalizePath } from 'vite';

const appRoot = fileURLToPath(new URL('.', import.meta.url));
const repoRoot = normalizePath(fileURLToPath(new URL('..', import.meta.url))); // when the app is a sub-folder

export default defineNuxtConfig({
  devtools: { enabled: process.env.NUXT_DEVTOOLS === 'on' }, // off unless a developer opts in
  workspaceDir: appRoot, // stops Nuxt widening fs.allow to the repository root (verify)
  devServer: { host: 'localhost' }, // this binds the port; vite.server.host does not (Nuxt runs Vite in middleware mode, verify)
  hooks: {
    'vite:extendConfig'(config) {
      config.server ??= {};
      config.server.fs = {
        ...config.server.fs,
        strict: true,
        allow: [appRoot], // replace, never merge with Nuxt's defaults
        deny: [...(config.server.fs?.deny ?? []), `${repoRoot}/data/**`, `${repoRoot}/secrets/**`, `${repoRoot}/.env*`],
      };
    },
  },
});
```

- `allow` is the control; `deny` is defence in depth. Anchor deny globs to the repository root: an unanchored `**/data/**` also blocks a legitimate `app/data/`.
- Setting `fs.deny` in user config replaces Vite's default list; appending in the hook keeps it. The configuration test asserts the resolved `deny` still contains every entry of the installed Vite's default list.
- With npm workspaces and a hoisted `node_modules`, add that one folder to `allow` explicitly.
- A development proxy for the API keeps the `Origin` and `Sec-Fetch-Site` headers so the backend's cross-site checks still work.

## ESLint (`eslint.config.mjs`)

ESLint replaces a rule's whole option list when a later config object sets the same rule, so the shared lists live in one module and every override spreads them.

```js
// eslint.shared.mjs — lists that overrides repeat
export const boundaryPatterns = [
  { regex: '(^|/)\.\.(/|$)', message: 'No parent-relative imports; use ~/ inside the app.' },
  { regex: '^([A-Za-z]:)?[\\/]', message: 'No absolute imports; nothing leaves the app root.' },
];
export const restrictedSyntax = [
  { selector: 'Property[key.name=/^(innerHTML|outerHTML)$/], Property[key.value=/^(innerHTML|outerHTML)$/]', message: 'No innerHTML/outerHTML in objects or h() props.' },
  { selector: "CallExpression[callee.name='defineAsyncComponent']", message: 'Components load eagerly (SKILL.md); an exception needs an ADR.' },
  { selector: 'ImportExpression[source.value=/\.vue$/]', message: 'No dynamic import of a component; import it statically.' },
  { selector: "CallExpression[callee.name='watch'] ObjectExpression > Property[key.name='deep'][value.value=true]", message: 'No deep watch; replace the whole shallowRef value.' },
  { selector: "CallExpression[callee.object.meta.name='import'][callee.property.name='glob'] Literal[value=/\.\./]", message: 'No import.meta.glob outside the app.' },
];
// wrapper folders: auto-imports have no import statement, so bare calls are banned as well
export const noReactiveCalls = { selector: 'CallExpression[callee.name=/^(ref|reactive|toRef|toRefs)$/]', message: 'Third-party objects are never reactive: shallowRef + markRaw.' };
```

```js
// eslint.config.mjs
import withNuxt from './.nuxt/eslint.config.mjs';
import nounsanitized from 'eslint-plugin-no-unsanitized';
import tseslint from 'typescript-eslint';
import { boundaryPatterns, noReactiveCalls, restrictedSyntax } from './eslint.shared.mjs';
import { leafletSyntax, leafletWrapper } from './eslint.leaflet.mjs'; // with Leaflet (references/leaflet.md); otherwise drop it and its entries

const limits = { script: 150, template: 120, style: 150, ts: 150 }; // guardrail defaults; tighten here, loosen only with an ADR
const wrapperFolders = ['app/map/**/*.{ts,vue}']; // folders that wrap a third-party library

export default withNuxt(
  ...tseslint.configs.strictTypeChecked, // guardrail-typescript, merged into Nuxt's config
  nounsanitized.configs.recommended,
  {
    rules: {
      'vue/no-v-html': 'error',
      'vue/no-v-text-v-html-on-component': 'error',
      'vue/no-restricted-v-bind': ['error',
        { argument: '/^(innerHTML|inner-html|outerHTML|outer-html|srcdoc)$/i', message: 'HTML sink; use interpolation or a component.' },
        { argument: null, message: 'Object v-bind can carry innerHTML; bind attributes one by one.' }], // verify that null matches object v-bind
      'vue/no-restricted-syntax': ['error',
        { selector: "VAttribute[directive=true][key.name.name='bind'][key.argument.name=/^(href|src|action|formaction|xlink:href)$/] > VExpressionContainer > :not(CallExpression[callee.name='safeUrl'], Literal, TemplateLiteral[expressions.length=0])",
          message: 'URL bindings go through safeUrl().' },
        { selector: 'VElement[rawName=/^(Lazy[A-Z]|lazy-)/]', message: 'Components load eagerly; drop the Lazy prefix (SKILL.md).' },
        { selector: 'VAttribute[directive=false][key.rawName=/^hydrate-/], VAttribute[directive=true][key.argument.rawName=/^hydrate-/]',
          message: 'No lazy hydration; components load eagerly.' }],
      'vue/max-lines-per-block': ['error', { script: limits.script, template: limits.template, style: limits.style, skipBlankLines: true }],
      'vue/require-explicit-emits': 'error',
      'vue/define-macros-order': 'error',
      'vue/block-lang': ['error', { script: { lang: 'ts' } }],
      'vue/multi-word-component-names': 'error',
      'no-restricted-imports': ['error', { patterns: boundaryPatterns }],
      'no-restricted-syntax': ['error', ...restrictedSyntax, ...leafletSyntax],
    },
  },
  { files: ['app/**/*.ts', 'shared/**/*.ts', 'server/**/*.ts'], rules: { 'max-lines': ['error', { max: limits.ts, skipBlankLines: true, skipComments: true }] } },
  { files: ['app/utils/**/*.ts'], rules: { 'no-restricted-imports': ['error', { paths: ['vue', '#app', '#imports'], patterns: [...boundaryPatterns, { group: ['~/api/*'] }] }] } },
  { files: wrapperFolders,
    rules: {
      'no-restricted-imports': ['error', {
        paths: [{ name: 'vue', importNames: ['ref', 'reactive', 'toRef', 'toRefs'], message: noReactiveCalls.message }],
        patterns: boundaryPatterns }],
      'no-restricted-syntax': ['error', ...restrictedSyntax, ...leafletSyntax, noReactiveCalls],
    } },
  // the one module allowed to call the library's HTML sinks: every list except the sink ban
  { files: [leafletWrapper], rules: { 'no-restricted-syntax': ['error', ...restrictedSyntax, noReactiveCalls] } },
);
```

- Every override that sets `no-restricted-syntax` or `no-restricted-imports` spreads the shared lists; the lint fixtures prove it (a dropped list lets a bad fixture pass).
- Function size and complexity come from guardrail-typescript (`complexity` 8, `max-lines-per-function` 60). Nuxt's own Vue rules are included by `withNuxt`; the list above adds the security, size, boundary and eager-component rules.

**Lint fixtures**: `test/lint/fixtures/*.bad.{vue,ts}` hold one example per NEVER row of `SKILL.md` and one file per size limit (generated in the test with one line over the limit); `*.good.{vue,ts}` hold correct code, including `:href="safeUrl(x)"` with a `v-if`/`v-else` on the same call and a panel imported statically and opened with `v-if`, which must pass. A test runs ESLint on them: every bad fixture gives at least one error with the expected rule id, every good fixture gives none. This catches a selector that silently matches nothing and an override that silently drops a shared list.

## Vitest (`vitest.config.ts`)

```ts
import { defineConfig } from 'vitest/config';
import vue from '@vitejs/plugin-vue';
import { fileURLToPath } from 'node:url';
import { defineVitestProject } from '@nuxt/test-utils/config';

const app = fileURLToPath(new URL('./app', import.meta.url));

export default defineConfig({
  test: {
    restoreMocks: true,
    unstubGlobals: true,
    unstubEnvs: true,
    retry: 0,
    setupFiles: ['./test/setup.ts'], // sets TZ=UTC, the axe matcher, Testing Library cleanup
    projects: [
      { plugins: [vue()], resolve: { alias: { '~': app } },
        test: { name: 'unit', include: ['app/**/*.test.ts'], exclude: ['app/**/*.nuxt.test.ts'], environment: 'happy-dom' } },
      await defineVitestProject({ test: { name: 'nuxt', include: ['app/**/*.nuxt.test.ts'], environment: 'nuxt' } }),
      { test: { name: 'node', include: ['test/node/**/*.test.ts', 'server/**/*.test.ts'], environment: 'node' } },
    ],
    coverage: {
      provider: 'v8',
      include: ['app/**/*.{ts,vue}', 'server/**/*.ts'],
      exclude: ['app/types/**', '**/*.d.ts', '.nuxt/**', '.output/**', '**/*.test.ts'],
      // thresholds: from the project's coverage decision (ADR); never lower them here
    },
  },
});
```

- Naming: `Name.test.ts` next to the code runs in `unit` (plain Vue, happy-dom); `Name.nuxt.test.ts` runs in `nuxt` and is used only when the code needs Nuxt (auto-imports, `useNuxtApp`, `useFetch`, plugins). The `node` project holds configuration, build-output and server-route tests.
- The file must be ESM (`"type": "module"` or `.mts`). CI runs the suite with `--sequence.shuffle`.

## Configuration test

Reading `nuxt.config.ts` as text is not enough: defaults and hooks are invisible. Load the resolved configuration:

```ts
// test/node/nuxt-config.test.ts
import { loadNuxt } from '@nuxt/kit';
import type { ResolvedConfig } from 'vite';

let vite: ResolvedConfig | undefined;
const nuxt = await loadNuxt({ cwd: process.cwd(), dev: true, ready: false });
nuxt.hook('vite:configResolved', c => { vite = c; }); // verify the hook name against the installed Nuxt
await nuxt.ready();
// Table of pinned settings: one row per setting, each Given/When/Then, e.g.
// devtools.enabled is false when NUXT_DEVTOOLS is unset; vite.server.fs.allow deep-equals [appRoot]; ...
```

Rows to cover: rendering mode (`ssr`) as the project decided; `devtools.enabled`; `vue.runtimeCompiler` false; `sourcemap.client` false; `runtimeConfig.public` keys a subset of the allow-list; `fs.strict` true; `fs.allow` equal to the app folder; `fs.deny` contains the Vite defaults and the repository's data and secrets folders; `devServer.host` localhost; `allowedHosts` and `cors` unset; `modules` a subset of the allow-list (below); `extends` empty or local paths only; every `alias` value inside the app root or its `node_modules`; `telemetry` false; `typescript.strict` true; `experimental.emitRouteChunkError` as decided (`static-spa.md`). Static mode adds the rows of `static-spa.md`.

## Import boundary

ESLint sees `import` statements in scripts only. `test/node/import-boundary.test.ts` covers the rest: it reads every `**/*.{ts,vue,css}` under the app root (without `node_modules`, `.nuxt`, `.output`), extracts static and dynamic import specifiers, `import.meta.glob` patterns, CSS `@import` and `url()` values, resolves each relative specifier and each alias (from the resolved `nuxt.options.alias`) against the file, and fails when the result lies outside the app root. It has its own good and bad fixtures, including a `<style>` block with `@import '../../x.css'`.

## Module allow-list

`nuxt-modules.json` in the app root lists the allowed modules and layers with a reason each; the project may only shorten the default list or extend it with an ADR.

```json
{ "modules": ["@nuxt/eslint", "@nuxt/test-utils/module"], "layers": [] }
```

`nuxt-security` is added with server-side rendering. `test/node/modules.test.ts` fails when: a resolved `nuxt.options.modules` entry is a name not on the list (inline functions are allowed only from files in `modules/`); an `extends` entry is not a local path (`github:`, `gh:`, `gitlab:`, `bitbucket:`, `http`, or a package not under `layers`); or `package.json` (dependencies and devDependencies) holds a `nuxt-*`, `@nuxtjs/*` or `@nuxt/*` package that is neither on the list nor one of Nuxt's own (`@nuxt/kit`, `@nuxt/schema`, `@nuxt/devtools`, `@nuxt/test-utils`, `@nuxt/eslint`). A module installs code into the build and the dev server, so a new one is a dependency decision, not a configuration line.

## Chunk check

Components load eagerly (`SKILL.md`). After the build, `scripts/check-chunks.mjs` reads the client build manifest (verify its path for the installed Nuxt, for example `.nuxt/dist/client/manifest.json`) and fails when an entry whose source is a `.vue` file outside `app/pages/` has `isDynamicEntry: true` and is not listed, with its ADR, in `lazy-components.json` (default: empty). Pages are route chunks; with a single route they load with the entry. The script has its own tests with a good and a bad manifest fixture.

## Version check

`vite` and `@nuxt/devtools` arrive through Nuxt, so `package.json` alone proves nothing.

```bash
npm ls nuxt vite @nuxt/devtools --all --json > installed.json
node scripts/check-min-versions.mjs installed.json   # fails when any installed instance is below the minimum
```

When Nuxt pins a lower transitive version, raise it with `overrides` in `package.json` and record why. Use the equivalent `pnpm why` / `yarn why` with other package managers.

## Build-output scan

`scripts/scan-output.mjs <dir>` parses every HTML file with a real HTML parser (for example `parse5`), not a regular expression, and fails on: an executable inline script outside the expected set (`static-spa.md`); `on*` attributes or `javascript:` URLs in the shell; `*.map` files and `sourceMappingURL` comments; devtools hooks (`__VUE_DEVTOOLS_GLOBAL_HOOK__`); `_payload.json` in static mode; any canary value. CI builds with canary values in the environment (for example `NUXT_PUBLIC_CANARY=canary-7f3a`) and a canary record in the repository's data folder. The scanner has its own tests with good and bad HTML fixtures.

## CI

```bash
npm ci --ignore-scripts
npx nuxt prepare
npx eslint .
npx nuxt typecheck
npx vitest run --coverage --sequence.shuffle
npx nuxt generate            # static mode; `npx nuxt build` with server-side rendering
node scripts/check-chunks.mjs # no component became a dynamic entry
node scripts/scan-output.mjs .output/public
npm ls nuxt vite @nuxt/devtools --all --json > installed.json && node scripts/check-min-versions.mjs installed.json
npm audit --audit-level=high # all dependencies; exceptions recorded with an end date
npm audit signatures
```

Use the project's package manager (`pnpm install --ignore-scripts`, `pnpm audit`). The Docker build stage follows guardrail-docker: copy only the app's manifest and lockfile, install, then copy the app folder; never the repository root.
