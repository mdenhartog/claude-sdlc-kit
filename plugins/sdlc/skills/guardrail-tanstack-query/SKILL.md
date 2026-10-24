---
name: guardrail-tanstack-query
description: >
  Coding guardrail for the frontend API layer with TanStack Query (web and React Native): typed
  HTTP client, per-domain api/queries/types files, query keys, mutations, optimistic updates,
  error handling, token refresh and backend-contract verification. Load when fetching data,
  writing query/mutation hooks or the API client in a project whose CLAUDE.md lists
  guardrail-tanstack-query as active.
---

# Guardrail: TanStack Query & API layer

## Structure
```
src/api/client.ts                    # HTTP client, interceptors (auth, CSRF, 401 refresh, 5xx)
src/api/{domain}/{domain}.types.ts   # Zod schemas + derived types (or re-export from the generated client)
src/api/{domain}/{domain}.api.ts     # typed calls
src/api/{domain}/{domain}.queries.ts # useQuery/useMutation hooks + query keys
```

## MUST
- Never fetch in components or `useEffect`; always through a hook from `*.queries.ts`.
- Query keys as a factory per domain (`userKeys.detail(id)`); explicit invalidation after mutations.
- Every `useQuery`/`useMutation` handles `isError` in the UI; the user message is friendly, never the raw `error.message`.
- Optimistic updates via `onMutate` with rollback in `onError`.
- 401 → transparent token refresh and a single retry of the original request; 5xx → toast + logging.
- Uploads: with a client that sets a default `Content-Type`, set that header to `undefined` for `FormData` (not `'multipart/form-data'`, otherwise `boundary=` is missing), with an inline comment explaining why.
- **Contract verification** before implementing against a (parallel-built) backend: (1) `git log`/diff of the backend files, (2) look up the real model/schema, (3) trace the **specific route handler** behind your call. Make uncertain fields optional with `// ASSUMPTION:` and grep that marker before "done". The endpoint path is the riskiest field.
- A secondary fetch (audit log, related resource) has its own authorization: check per role and degrade gracefully otherwise.

## NEVER
- Copy server data into local state.
- Use unvalidated response data (always a Zod parse in `*.api.ts`).
- Retry non-idempotent mutations without an idempotency key.

## Security rules
- The client sends credentials only to its own API origin; the base URL comes from config, never from user input.
- No tokens in query keys, URLs or devtools persistence.

## Test rules (TDD)
- Hook tests with their own `QueryClientProvider` per test (`retry: false`) and MSW handlers (see `references/testing.md`).
- Test success, error, loading and invalidation.

## Automatic check
- ESLint `@tanstack/eslint-plugin-query`; `no-restricted-globals: fetch` outside `src/api/`; a grep for leftover `// ASSUMPTION:` in the PR gate.

## References
`references/patterns.md` (API client, types, API layer, query hooks), `references/testing.md` (query hook test).

## Source
react-frontend-expert §Hook Rules (fetch, uploads), §State Management, §Non-Negotiables 4/6, §Quick Decision Rules; references/patterns.md (API sections), references/testing.md §TanStack Query Hook Test.
