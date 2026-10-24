---
name: guardrail-typescript
description: >
  Coding guardrail for TypeScript (web and React Native): strict tsconfig, no any/non-null
  assertions/unsafe casts, explicit return types, const objects instead of enums, runtime
  validation with Zod at the boundary, import ordering. Load whenever you write, review or test
  TypeScript in a project whose CLAUDE.md lists guardrail-typescript as active.
---

# Guardrail: TypeScript

## Scope & versies
Laatste stabiele TypeScript **die typescript-eslint ondersteunt** — controleer bij `/sdlc:init` de peerDependencies (`npm view typescript-eslint peerDependencies`). Stand 2026-10: TypeScript 7 nog niet ondersteund ⇒ `typescript@~6.0`; ESLint 9 omdat jsx-a11y ESLint 10 nog niet ondersteunt. Geldt voor `apps/web`, `apps/mobile` en `packages/*`.

## MUST
- tsconfig-baseline (in `packages/tsconfig/base.json`):
  ```json
  { "compilerOptions": { "target": "ES2022", "module": "ESNext", "moduleResolution": "bundler",
    "strict": true, "noUncheckedIndexedAccess": true, "noImplicitOverride": true,
    "exactOptionalPropertyTypes": true, "noFallthroughCasesInSwitch": true,
    "forceConsistentCasingInFileNames": true, "verbatimModuleSyntax": true, "skipLibCheck": true } }
  ```
- Expliciete returntypes op geëxporteerde functies; named exports (default alleen voor lazy pages / framework-conventies zoals Expo Router).
- `const` objecten + `typeof` i.p.v. `enum`: `const STATUS = { ACTIVE: 'active' } as const; type Status = typeof STATUS[keyof typeof STATUS]`.
- API-responses en andere externe data runtime-valideren met **Zod** in de API-laag; types afleiden met `z.infer`.
- Gedeelde contracttypes komen uit `packages/api-client` (gegenereerd uit FastAPI OpenAPI) — nooit handmatig dupliceren.
- Importvolgorde: framework → third-party → interne aliassen (`@/`) → relatief → `import type`.
- Eén verantwoordelijkheid per functie; pure utilities zonder side effects in `utils/`.

## NEVER
| Anti-pattern | Alternatief |
|---|---|
| `any` | `unknown`, generics, precieze types |
| `!` non-null assertion | type guard / optional chaining |
| `as X` om fouten stil te maken | type guard; `as` alleen met `as const`/`satisfies` |
| `// @ts-ignore` | root cause oplossen; uiterst geval `@ts-expect-error` + reden |
| `catch (e: any)` | `catch (e) { if (e instanceof ...) }` |
| `console.log` in productie | weg of achter `import.meta.env.DEV` |

## Security-regels
- Nooit geheimen in client-code of env-vars die in de bundle komen (guardrail-vite).
- URL's opbouwen met `URL`/`encodeURIComponent`, nooit string-concat met gebruikersinput.

## Test-regels (TDD)
- Type-level tests voor kritieke generics (`expectTypeOf` in Vitest).
- `tsc --noEmit` moet groen zijn vóór een commit.

## Automatische check
- ESLint flat config met `typescript-eslint` `strictTypeChecked`, regels `no-explicit-any`, `no-non-null-assertion`, `consistent-type-imports`, `complexity: ["error", 8]`, `max-lines-per-function: ["error", 60]`.
- `knip` voor ongebruikte exports/bestanden/dependencies.

## Bron
react-frontend-expert §TypeScript Standards, §Non-Negotiables 1, anti-patterns (TS-deel), import ordering.
