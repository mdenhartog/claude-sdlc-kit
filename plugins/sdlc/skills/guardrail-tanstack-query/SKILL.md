---
name: guardrail-tanstack-query
description: >
  Coding guardrail for the frontend API layer with TanStack Query (web and React Native): typed
  HTTP client, per-domain api/queries/types files, query keys, mutations, optimistic updates,
  error handling, token refresh and backend-contract verification. Load when fetching data,
  writing query/mutation hooks or the API client in a project whose CLAUDE.md lists
  guardrail-tanstack-query as active.
---

# Guardrail: TanStack Query & API-laag

## Structuur
```
src/api/client.ts                 # HTTP-client, interceptors (auth, CSRF, 401-refresh, 5xx)
src/api/{domain}/{domain}.types.ts   # Zod-schema's + afgeleide types (of re-export uit packages/api-client)
src/api/{domain}/{domain}.api.ts     # getypeerde calls
src/api/{domain}/{domain}.queries.ts # useQuery/useMutation hooks + query keys
```

## MUST
- Nooit fetch in componenten of `useEffect`; altijd via een hook uit `*.queries.ts`.
- Query keys als factory per domein (`userKeys.detail(id)`); invalidatie na mutaties expliciet.
- Elke `useQuery`/`useMutation` behandelt `isError` in de UI; gebruikersmelding is vriendelijk, nooit ruwe `error.message`.
- Optimistic updates via `onMutate` met rollback in `onError`.
- 401 → transparante token-refresh en retry van het originele request (één keer); 5xx → toast + logging.
- Uploads: bij een client met default `Content-Type` die header voor `FormData` op `undefined` zetten (niet `'multipart/form-data'`, anders ontbreekt `boundary=`), met inline commentaar waarom.
- **Contractverificatie** vóór implementatie tegen een (parallel gebouwde) backend: (1) `git log`/diff van backend-bestanden, (2) zoek het echte model/schema op, (3) traceer de **specifieke route-handler** achter jouw call. Onzekere velden optioneel maken met `// ASSUMPTION:` en die marker grep'en vóór "klaar". Het endpoint-pad is het risicovolste veld.
- Een secundaire fetch (audit log, gerelateerde resource) heeft een eigen autorisatie: per rol controleren en anders netjes degraderen.

## NEVER
- Dezelfde server-data in lokale state kopiëren.
- Ongevalideerde response-data gebruiken (altijd Zod-parse in `*.api.ts`).
- Retries op niet-idempotente mutaties zonder idempotency-key.

## Security-regels
- Client stuurt credentials alleen naar de eigen API-origin; base-URL uit config, nooit uit gebruikersinput.
- Geen tokens in query keys, URL's of devtools-persistentie.

## Test-regels (TDD)
- Hook-tests met eigen `QueryClientProvider` per test (`retry: false`) en MSW-handlers (zie `references/testing.md`).
- Test success, error, loading en invalidatie.

## Automatische check
- ESLint `@tanstack/eslint-plugin-query`; `no-restricted-globals: fetch` buiten `src/api/`; grep-check op achtergebleven `// ASSUMPTION:` in de PR-gate.

## Referenties
`references/patterns.md` (API client, types, api-laag, query hooks), `references/testing.md` (query hook test).

## Bron
react-frontend-expert §Hook Rules (fetch, uploads), §State Management, §Non-Negotiables 4/6, §Quick Decision Rules; references/patterns.md (API-secties), references/testing.md §TanStack Query Hook Test.
