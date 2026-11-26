# ESLint flat config

ESLint 10 reads only `eslint.config.{js,mjs,cjs}`; globs use forward slashes on every OS. Install as dev dependencies without pinning, commit the lockfile, and let Renovate keep them current: `npm install --save-dev eslint @eslint/js eslint-plugin-n eslint-plugin-security eslint-plugin-no-unsanitized globals`.

```js
// eslint.config.mjs
import { defineConfig } from 'eslint/config';
import js from '@eslint/js';
import n from 'eslint-plugin-n';
import security from 'eslint-plugin-security';
import nounsanitized from 'eslint-plugin-no-unsanitized';
import globals from 'globals';

// Entry points: the files named in package.json "main", "bin" and "scripts".
const ENTRY_POINTS = ['server.js'];
const SETTINGS_MODULE = ['src/config.js'];
const BROWSER = ['public/**/*.js'];

const shared = {
  'no-eval': 'error',
  'no-implied-eval': 'error',
  'no-new-func': 'error',
  eqeqeq: ['error', 'always'],
  complexity: ['error', 8],
  'max-lines-per-function': ['error', 60],
  'max-depth': ['error', 3],
};

export default defineConfig([
  // kit-maintained scripts and generated output are not project code
  { ignores: ['node_modules/**', 'coverage/**', 'data/**', 'scripts/architecture.mjs', 'scripts/feature.mjs', 'scripts/status.mjs', 'scripts/lib/**'] },
  {
    files: ['**/*.{js,cjs,mjs}'],
    ignores: BROWSER,
    plugins: { js },
    // CommonJS package; use n.configs['flat/recommended-module'] when package.json has "type": "module"
    extends: ['js/recommended', n.configs['flat/recommended-script'], security.configs.recommended],
    rules: { ...shared, 'n/prefer-node-protocol': 'error', 'n/no-process-env': 'error', 'n/no-process-exit': 'error' },
  },
  // .mjs files are ES modules even in a CommonJS package
  { files: ['**/*.mjs'], languageOptions: { sourceType: 'module' } },
  { files: SETTINGS_MODULE, rules: { 'n/no-process-env': 'off' } },
  // tests write only to their own fs.mkdtemp directories
  { files: ['test/**'], rules: { 'security/detect-non-literal-fs-filename': 'off' } },
  { files: ENTRY_POINTS, rules: { 'n/no-process-exit': 'off' } },
  {
    files: BROWSER,
    plugins: { js },
    extends: ['js/recommended', nounsanitized.configs.recommended],
    languageOptions: { globals: globals.browser, sourceType: 'module' },
    rules: {
      ...shared,
      'no-restricted-properties': ['error',
        { object: 'document', property: 'write', message: 'Build the DOM with createElement.' },
        { property: 'outerHTML', message: 'Use textContent or DOM nodes.' },
        { property: 'insertAdjacentHTML', message: 'Use DOM nodes.' }],
    },
  },
]);
```

`eslint-plugin-no-unsanitized` reports `innerHTML` and `outerHTML` assignments and `insertAdjacentHTML` with non-literal input; the extra `no-restricted-properties` rules also catch reads that are later reused.

Check once in CI that the config loads: `npx eslint --print-config server.js`.

A justified exception stays on its line:

```js
// eslint-disable-next-line security/detect-object-injection -- key comes from the fixed RULES list
const rule = RULES[id];
```

Adopting the guardrail in existing code: `npx eslint --suppress-all` once, commit `eslint-suppressions.json`, and run `npx eslint --prune-suppressions` in CI so fixed suppressions disappear.
