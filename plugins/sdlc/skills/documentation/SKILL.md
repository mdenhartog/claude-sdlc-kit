---
name: documentation
argument-hint: "[readme | api | user-guide <feature> | technical | architecture | all]"
description: >
  Documentation as part of the flow: every project gets a README, a user guide (one page per feature,
  with screenshots), an API guide and a generated API reference from the OpenAPI document (including
  authentication and per-operation authorization), a technical guide and an architecture overview.
  Pages are written when their feature is finished (phase 8) from the spec, the code and the tests, the
  generated parts are rebuilt from the code, and `node scripts/docs.mjs check` is a gate. Use when a
  feature is finished, when the user runs /sdlc:documentation or asks for a README, user guide, manual, API
  documentation or architecture description, and in phase 3 when a design changes the architecture.
---

# Documentation: `/sdlc:documentation`

Documentation is an output of the flow, not an afterthought: a feature is not finished (phase 8) until its documentation exists and is current. The agent `tech-writer` does the work; you review it.

## The documentation set (all in the repo, all English)

| Document | Location | Audience | How it is made | When |
|---|---|---|---|---|
| README | `README.md` | everyone | written; template from the kit | phase 1 (purpose), phase 8 (keep current) |
| User guide, one page per feature | `docs/user-guide/<feature>.md`, indexed in `docs/user-guide/README.md` | end users | written from the spec's criteria and personas; screenshots generated | phase 8, per feature |
| API guide | `docs/api/README.md` | developers who call the API | written: base URL, errors, how to obtain a token, roles and scopes | phase 3 (contract), phase 8 |
| API reference | `docs/api/openapi.json`, `docs/api/reference.md` | developers | **generated** from the code: `node scripts/docs.mjs api` | every change to a route |
| Technical guide | `docs/technical/README.md` | developers, operators | written: run, configure, test, deploy, extend | phase 8 when something changes |
| Architecture | `docs/architecture/README.md` + `model.json` | developers, reviewers | written with an archify diagram; the component table is **generated** from the model (`node scripts/architecture.mjs render`); links the ADRs (skill `architecture`) | baseline at setup, phase 3 when a design changes, reconciled in phase 8 |
| Tutorials (video) | `docs/tutorials/README.md`, videos as CI artifact | new users, demos | recorded by Playwright, see skill `tutorial` | end of the project or a large feature |

## When: per phase

| Phase | Documentation step |
|---|---|
| 1 Spec | the spec's frontmatter gets `docs: <path of the user-guide page>` (or `docs: "none: <reason>"` for work with no visible change). The README purpose line is written or checked. |
| 3 Design | the main session writes the `architect`'s approved proposal to the architecture model and `docs/architecture/README.md` (placement, diagram with `archify`, components, trust boundaries, links to the ADRs; skill `architecture`). The API contract (skill `api-integration`) fixes the shape that the reference will later show; its authentication choice goes into `docs/api/README.md`. |
| 5 Build | routes carry what the reference needs: `summary`, a docstring description, `response_model`, `responses` for the error cases, an auth dependency (and `security` once an identity provider exists, so scopes appear). A route without these produces a poor reference. |
| 7 Verify | `node scripts/docs.mjs check` and `node scripts/architecture.mjs check` are part of the checks (also in CI). |
| 8 Finish | `tech-writer` writes the user-guide page and updates API guide, technical guide and README; the architecture is reconciled with what was built (skill `architecture`, step *reconcile*); the spec gets `status: done`; `node scripts/docs.mjs api` regenerates the reference; `pnpm --filter web docs:screenshots` produces the screenshots. The review record links the documentation. |
| 9 Release | for a large feature or the whole application: `/sdlc:tutorial` records the video (skill `tutorial`). |

## The user-guide page of a feature
`docs/user-guide/<feature>.md`, written for the personas in the spec, task by task:
1. Title in the user's words and one sentence on what they achieve.
2. Before you start: roles or permissions needed, data needed.
3. One section per task: numbered steps, each one action, the screenshot (`![alt text](images/<feature>-<step>.png)`) where the screen matters, and what the user sees afterwards.
4. Errors and edge cases from the spec's criteria, in plain words, with what to do.
5. Related pages.

Every statement must trace to an acceptance criterion or an e2e test; if it cannot, leave it out and tell the user. Add the page to the list between the `features:start`/`features:end` markers in `docs/user-guide/README.md`.

Screenshots: write `apps/web/e2e/docs/<feature>.docs.spec.ts` that walks the feature with demo data and calls `shot(page, "<feature>", "<step>")` (helper in `e2e/docs/media.ts`); run with `pnpm --filter web docs:screenshots` against the prod-like stack. Screenshots contain demo data only, never real people, tokens or secrets. Mobile-specific features also get a mobile shot.

## The API documentation
- The reference is generated; never edit `reference.md` or `openapi.json`. `node scripts/docs.mjs api` exports the OpenAPI document (`app.export_openapi`) and renders the Markdown; the pre-commit hook `api-docs` and the CI (`export_openapi --check` + `docs.mjs check`) fail when it is stale.
- **Authorization section.** The reference lists the `securitySchemes` (type, how it is sent, scopes) and, per operation, the required scheme and scope, or "Public". Make this true in the code: declare the scheme in FastAPI (`OAuth2AuthorizationCodeBearer`, `HTTPBearer` or `APIKeyHeader`, with `scopes`) and use `Security(dependency, scopes=[...])` on protected routes (guardrails `guardrail-fastapi`, `guardrail-openapi`, `guardrail-oauth2-oidc`, `guardrail-jwt`). A protected route that shows "Public" in the reference is a bug.
- `docs/api/README.md` (written) explains what the generated reference cannot: how a caller obtains a token, token lifetime, role-to-scope mapping, rate limits, pagination, error format (RFC 9457), versioning and deprecation policy.
- Webhooks and events (skills `api-integration`, `guardrail-webhooks`, `guardrail-async-events`) are documented in the same guide with their contract file linked (AsyncAPI or Protobuf).

## Technical guide and architecture
Technical guide: how to run, configure (every environment variable), test, deploy and extend, and operational notes (health probes, logs, backups). Architecture: the overview diagram, components and responsibilities, data and where it lives, trust boundaries (from the threat models), and a link to the ADR behind each choice. Update by editing, not by appending history; superseded designs live in the ADR archive.

## Rules
- Documentation says what the software does today. Never document planned or unbuilt behaviour.
- Generated content is regenerated, written content is reviewed; a stale document is a failed gate, not a TODO.
- No secrets, tokens, real personal data or internal hostnames in examples or screenshots.
- All files pass markdownlint (`npx markdownlint-cli2 --fix`).
- GxP projects (skill `gamp5-validation`): the user guide and the API reference are inputs of the validation package; a change to them after approval is a controlled change recorded in the review record.

## Gate
`node scripts/docs.mjs check` passes: README exists without placeholders; `reference.md` matches `openapi.json`; every spec with `status: done` has a `docs:` page that exists and is indexed (or a reason for none); no broken relative links or images in README and `docs/{user-guide,technical,architecture,api,tutorials}`. The generated `openapi.json` itself is current when `uv run python -m app.export_openapi --check` passes.
