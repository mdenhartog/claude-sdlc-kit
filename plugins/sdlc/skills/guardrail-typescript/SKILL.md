---
name: guardrail-typescript
description: >
  Coding guardrail for TypeScript (web and React Native): strict tsconfig, no any/non-null
  assertions/unsafe casts, explicit return types, const objects instead of enums, runtime
  validation with Zod at the boundary, import ordering. Load whenever you write, review or test
  TypeScript in a project whose CLAUDE.md lists guardrail-typescript as active.
---

# Guardrail: TypeScript

## Scope & versions
The latest stable TypeScript **that typescript-eslint supports** — check the peerDependencies at `/sdlc:init` (`npm view typescript-eslint peerDependencies`). State 2026-10: TypeScript 7 not supported yet ⇒ `typescript@~6.0`; ESLint 9 because jsx-a11y does not support ESLint 10 yet. Applies to `apps/web`, `apps/mobile` and `packages/*`.

## MUST
- tsconfig baseline (as in `apps/web/tsconfig.json`):
  ```json
  { "compilerOptions": { "target": "ES2022", "module": "ESNext", "moduleResolution": "bundler",
    "strict": true, "noUncheckedIndexedAccess": true, "noImplicitOverride": true,
    "exactOptionalPropertyTypes": true, "noFallthroughCasesInSwitch": true,
    "forceConsistentCasingInFileNames": true, "verbatimModuleSyntax": true, "skipLibCheck": true } }
  ```
- Explicit return types on exported functions; named exports (default only for lazy pages / framework conventions such as Expo Router).
- `const` objects + `typeof` instead of `enum`: `const STATUS = { ACTIVE: 'active' } as const; type Status = typeof STATUS[keyof typeof STATUS]`.
- Validate API responses and other external data at runtime with **Zod** in the API layer; derive types with `z.infer`.
- Shared contract types come from the generated client (guardrail-openapi / `packages/api-client`) — never duplicate them by hand.
- Import order: framework → third-party → internal aliases (`@/`) → relative → `import type`.
- One responsibility per function; pure utilities without side effects in `utils/`.

## NEVER
| Anti-pattern | Alternative |
|---|---|
| `any` | `unknown`, generics, precise types |
| `!` non-null assertion | type guard / optional chaining |
| `as X` to silence errors | type guard; `as` only with `as const`/`satisfies` |
| `// @ts-ignore` | fix the root cause; at most `@ts-expect-error` + reason |
| `catch (e: any)` | `catch (e) { if (e instanceof ...) }` |
| `console.log` in production | remove or guard with `import.meta.env.DEV` |

## Security rules
- Never secrets in client code or in env vars that end up in the bundle (guardrail-vite).
- Build URLs with `URL`/`encodeURIComponent`, never string concatenation with user input.

## Test rules (TDD)
- Type-level tests for critical generics (`expectTypeOf` in Vitest).
- `tsc` must be green before a commit (pre-commit hook `web-typecheck`).

## Automatic check
- ESLint flat config with `typescript-eslint` `strictTypeChecked`, rules `no-explicit-any`, `no-non-null-assertion`, `consistent-type-imports`, `complexity: ["error", 8]`, `max-lines-per-function: ["error", 60]`.
- `knip` for unused exports/files/dependencies.

## Source
react-frontend-expert §TypeScript Standards, §Non-Negotiables 1, anti-patterns (TS part), import ordering.
