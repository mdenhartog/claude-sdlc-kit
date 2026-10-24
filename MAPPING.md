# MAPPING — waar de Ignite expert-skills naartoe zijn gegaan

`python-backend-expert` en `react-frontend-expert` uit Ignite.io zijn opgesplitst in losse guardrails en bestaan niet meer in de kit. Elke regel heeft precies één nieuwe plek.

## SKILL.md-secties

| Bron | Sectie | Nieuwe plek |
|---|---|---|
| python-backend-expert | Version Policy, Stack | `guardrail-python` (Scope & versies); optionele pakketten → eigen optionele guardrails |
| python-backend-expert | PEP Compliance, Tooling (ruff/mypy), Import Ordering | `guardrail-python` (MUST, Automatische check — mypy vervangen door pyright strict) |
| python-backend-expert | Project Structure | `guardrail-fastapi` (Structuur); `app/agents` → `guardrail-pydantic-ai`; `app/mcp` → `guardrail-fastmcp` |
| python-backend-expert | Non-Negotiable 1 Typing | `guardrail-python`; Pydantic-deel → `guardrail-pydantic`; SQLAlchemy-deel → `guardrail-sqlalchemy-alembic` |
| python-backend-expert | Non-Negotiable 2 Async | `guardrail-fastapi` + `guardrail-sqlalchemy-alembic` |
| python-backend-expert | Non-Negotiable 3 Error Handling | `guardrail-python` (hiërarchie) + `guardrail-fastapi` (HTTP-mapping) |
| python-backend-expert | Non-Negotiable 4 Logging | `guardrail-python` |
| python-backend-expert | Non-Negotiable 5 Langfuse ("ALWAYS") | `guardrail-langfuse` — nu **optioneel** |
| python-backend-expert | Non-Negotiable 6 Docstrings | `guardrail-python` |
| python-backend-expert | Non-Negotiable 7 Test & Import Maintenance | `guardrail-python` (Test-regels) + `guardrail-pydantic` (validators) + `guardrail-pytest` |
| python-backend-expert | Mapping params onto third-party settings | `guardrail-pydantic-ai` |
| python-backend-expert | Celery Retry-Exhaustion | `guardrail-celery` |
| python-backend-expert | Patterns & Anti-patterns | `guardrail-python` (algemeen), `guardrail-fastapi` (DI, idempotency, paginatie), `guardrail-pydantic` (`extra='forbid'`), `guardrail-sqlalchemy-alembic` (Column, loader-constante, registratielijst) |
| python-backend-expert | Code Generation Patterns | `sdlc-flow` + `spec-decomposition` (alle lagen per unit, test-first) |
| python-backend-expert | Quick Decision Rules | verdeeld over fastapi / pydantic / sqlalchemy-alembic / pytest / apscheduler / fastmcp / pydantic-ai |
| react-frontend-expert | Stack | `guardrail-typescript` + `guardrail-react` (versies: altijd laatste stabiele, check bij init); Ignite-specifieke libs (react-select, fullcalendar, phone-input) vervallen — via `/sdlc:add-guardrail` per project |
| react-frontend-expert | TypeScript Standards | `guardrail-typescript` |
| react-frontend-expert | React Standards (components, hooks, state, imports) | `guardrail-react`; fetch/uploads → `guardrail-tanstack-query` |
| react-frontend-expert | Project Structure | `guardrail-react` + `guardrail-tanstack-query` (api/) + `guardrail-react-router` (router/) |
| react-frontend-expert | Non-Negotiable 1 TS Strict | `guardrail-typescript` |
| react-frontend-expert | Non-Negotiable 2 Accessibility | `guardrail-a11y` (opgewaardeerd naar WCAG 2.2 AA) |
| react-frontend-expert | Non-Negotiable 3 Security | `guardrail-react` (XSS, CSRF, tokens, redirect) + `guardrail-vite` (secrets, CSP, audit) + `guardrail-oauth2-oidc` (tokenopslag/BFF) |
| react-frontend-expert | Non-Negotiable 4 Error Handling | `guardrail-react` + `guardrail-tanstack-query` (interceptors) |
| react-frontend-expert | Non-Negotiable 5 Performance | `guardrail-react` |
| react-frontend-expert | Non-Negotiable 6 Backend-Contract | `guardrail-tanstack-query` |
| react-frontend-expert | Non-Negotiable 7 Component Docs | `guardrail-react` |
| react-frontend-expert | Non-Negotiable 8 Safe Verification Workflow | `git-workflow` |
| react-frontend-expert | Non-Negotiable 9 Copy Fidelity | `guardrail-react` + `guardrail-vitest-rtl` |
| react-frontend-expert | Patterns & Anti-patterns | `guardrail-react`, `guardrail-typescript`, `guardrail-tanstack-query`, `guardrail-react-router` |
| react-frontend-expert | Code Generation Rules | `sdlc-flow` + `spec-decomposition` |
| react-frontend-expert | Quick Decision Rules | verdeeld over react / tanstack-query / react-router / a11y / vitest-rtl |

## Referentiebestanden (automatisch gesplitst per `##`-sectie)

| Bronbestand | Sectie | Nieuwe plek |
|---|---|---|
| `python-backend-expert/references/fastmcp.md` | Installation (add to requirements.txt) | `guardrail-fastmcp/references/fastmcp.md` |
| `python-backend-expert/references/fastmcp.md` | Project structure (layer-based, alongside the existing app/) | `guardrail-fastmcp/references/fastmcp.md` |
| `python-backend-expert/references/fastmcp.md` | Canonical server setup (app/mcp/server.py) | `guardrail-fastmcp/references/fastmcp.md` |
| `python-backend-expert/references/fastmcp.md` | Tool definition (app/mcp/tools/users.py) | `guardrail-fastmcp/references/fastmcp.md` |
| `python-backend-expert/references/fastmcp.md` | Resource definition (app/mcp/resources/users.py) | `guardrail-fastmcp/references/fastmcp.md` |
| `python-backend-expert/references/fastmcp.md` | Error handling helper | `guardrail-fastmcp/references/fastmcp.md` |
| `python-backend-expert/references/fastmcp.md` | Transport & deployment | `guardrail-fastmcp/references/fastmcp.md` |
| `python-backend-expert/references/fastmcp.md` | Naming conventions | `guardrail-fastmcp/references/fastmcp.md` |
| `python-backend-expert/references/fastmcp.md` | Decision table: Tool vs Resource vs FastAPI endpoint | `guardrail-fastmcp/references/fastmcp.md` |
| `python-backend-expert/references/fastmcp.md` | Quality checklist | `guardrail-fastmcp/references/fastmcp.md` |
| `python-backend-expert/references/patterns.md` | Domain Exception Hierarchy | `guardrail-fastapi/references/patterns.md` |
| `python-backend-expert/references/patterns.md` | SQLAlchemy 2.0 Model | `guardrail-sqlalchemy-alembic/references/patterns.md` |
| `python-backend-expert/references/patterns.md` | Pydantic v2 Schemas | `guardrail-pydantic/references/patterns.md` |
| `python-backend-expert/references/patterns.md` | Async Service with Langfuse | `guardrail-langfuse/references/traced-service.md` |
| `python-backend-expert/references/patterns.md` | FastAPI Router | `guardrail-fastapi/references/patterns.md` |
| `python-backend-expert/references/patterns.md` | DB Session | `guardrail-sqlalchemy-alembic/references/patterns.md` |
| `python-backend-expert/references/patterns.md` | Config (pydantic-settings) | `guardrail-pydantic/references/patterns.md` |
| `python-backend-expert/references/patterns.md` | Pydantic-AI Agent | `guardrail-pydantic-ai/references/patterns.md` |
| `python-backend-expert/references/patterns.md` | APScheduler Background Task | `guardrail-apscheduler/references/patterns.md` |
| `python-backend-expert/references/testing.md` | Philosophy | `guardrail-pytest/references/testing.md` |
| `python-backend-expert/references/testing.md` | Wall-clock timeout/budget tests need an unambiguous sleep/budget ratio | `guardrail-pytest/references/testing.md` |
| `python-backend-expert/references/testing.md` | conftest.py (pytest-asyncio + testcontainers) | `guardrail-pytest/references/testing.md` |
| `python-backend-expert/references/testing.md` | Test Data Factories | `guardrail-pytest/references/testing.md` |
| `python-backend-expert/references/testing.md` | Test File Structure — Three-Category Approach | `guardrail-pytest/references/testing.md` |
| `python-backend-expert/references/testing.md` | External HTTP Mocking (respx) | `guardrail-pytest/references/testing.md` |
| `python-backend-expert/references/testing.md` | Redis Mock | `guardrail-redis/references/testing.md` |
| `python-backend-expert/references/testing.md` | pytest configuration (pyproject.toml) | `guardrail-pytest/references/testing.md` |
| `python-backend-expert/references/testing.md` | Key Rules | `guardrail-pytest/references/testing.md` |
| `python-backend-expert/references/tracing.md` | Initialisation (app/core/tracing.py) | `guardrail-langfuse/references/tracing.md` |
| `python-backend-expert/references/tracing.md` | main.py lifespan (complete) | `guardrail-langfuse/references/tracing.md` |
| `python-backend-expert/references/tracing.md` | @observe decorator — rules | `guardrail-langfuse/references/tracing.md` |
| `python-backend-expert/references/tracing.md` | Naming conventions | `guardrail-langfuse/references/tracing.md` |
| `python-backend-expert/references/tracing.md` | Logging setup (app/core/logging.py) | `guardrail-python/references/logging.md` |
| `python-backend-expert/references/tracing.md` | Sentry integration (add to init_tracing) | `guardrail-langfuse/references/tracing.md` |
| `react-frontend-expert/references/patterns.md` | API Client (`src/api/client.ts`) | `guardrail-tanstack-query/references/patterns.md` |
| `react-frontend-expert/references/patterns.md` | API Types (`src/api/{domain}/{domain}.types.ts`) | `guardrail-tanstack-query/references/patterns.md` |
| `react-frontend-expert/references/patterns.md` | API Layer (`src/api/{domain}/{domain}.api.ts`) | `guardrail-tanstack-query/references/patterns.md` |
| `react-frontend-expert/references/patterns.md` | TanStack Query Hooks (`src/api/{domain}/{domain}.queries.ts`) | `guardrail-tanstack-query/references/patterns.md` |
| `react-frontend-expert/references/patterns.md` | Component (`src/components/{Name}/{Name}.tsx`) | `guardrail-react/references/patterns.md` |
| `react-frontend-expert/references/patterns.md` | Custom Hook Pattern (`src/hooks/use{Name}.ts`) | `guardrail-react/references/patterns.md` |
| `react-frontend-expert/references/patterns.md` | Form Hook Pattern (`src/hooks/use{Domain}Form.ts`) | `guardrail-react/references/patterns.md` |
| `react-frontend-expert/references/patterns.md` | Route Definition (`src/router/index.tsx`) | `guardrail-react-router/references/patterns.md` |
| `react-frontend-expert/references/patterns.md` | ProtectedRoute (`src/router/guards/ProtectedRoute.tsx`) | `guardrail-react-router/references/patterns.md` |
| `react-frontend-expert/references/patterns.md` | Error Boundary (`src/components/ErrorBoundary/ErrorBoundary.tsx`) | `guardrail-react/references/patterns.md` |
| `react-frontend-expert/references/security.md` | 1. XSS Prevention | `guardrail-react/references/security.md` |
| `react-frontend-expert/references/security.md` | 2. CSRF Protection | `guardrail-react/references/security.md` |
| `react-frontend-expert/references/security.md` | 3. Token Storage | `guardrail-react/references/security.md` |
| `react-frontend-expert/references/security.md` | 4. Environment Variables | `guardrail-vite/references/security.md` |
| `react-frontend-expert/references/security.md` | 5. Content Security Policy (CSP) | `guardrail-vite/references/security.md` |
| `react-frontend-expert/references/security.md` | 6. Dependency Security | `guardrail-vite/references/security.md` |
| `react-frontend-expert/references/security.md` | 7. Input Sanitisation Checklist | `guardrail-react/references/security.md` |
| `react-frontend-expert/references/security.md` | 8. Clickjacking Prevention | `guardrail-react/references/security.md` |
| `react-frontend-expert/references/security.md` | 9. Secure Cookie Attributes (server-side checklist) | `guardrail-react/references/security.md` |
| `react-frontend-expert/references/security.md` | 10. React-Specific Security Rules | `guardrail-react/references/security.md` |
| `react-frontend-expert/references/testing.md` | Vitest Configuration (`vite.config.ts`) | `guardrail-vitest-rtl/references/testing.md` |
| `react-frontend-expert/references/testing.md` | Test Setup (`src/test/setup.ts`) | `guardrail-vitest-rtl/references/testing.md` |
| `react-frontend-expert/references/testing.md` | Test File Structure | `guardrail-vitest-rtl/references/testing.md` |
| `react-frontend-expert/references/testing.md` | Test Factory (`src/test/factories/{domain}.factory.ts`) | `guardrail-vitest-rtl/references/testing.md` |
| `react-frontend-expert/references/testing.md` | Component Test — Full Example | `guardrail-vitest-rtl/references/testing.md` |
| `react-frontend-expert/references/testing.md` | Hook Test — Full Example | `guardrail-vitest-rtl/references/testing.md` |
| `react-frontend-expert/references/testing.md` | Mocking a Module That Mixes an I/O Client with Pure Helpers | `guardrail-vitest-rtl/references/testing.md` |
| `react-frontend-expert/references/testing.md` | TanStack Query Hook Test (with QueryClientProvider) | `guardrail-tanstack-query/references/testing.md` |
| `react-frontend-expert/references/testing.md` | Page / Integration Test Pattern | `guardrail-vitest-rtl/references/testing.md` |
| `react-frontend-expert/references/testing.md` | Testing Checklist per Feature | `guardrail-vitest-rtl/references/testing.md` |
| `react-frontend-expert/references/testing.md` | i18n Locale-Switch Testing | `guardrail-vitest-rtl/references/testing.md` |
| `react-frontend-expert/references/testing.md` | `getByLabelText` Matches Any `aria-label`, Not Just Form Controls | `guardrail-vitest-rtl/references/testing.md` |
| `react-frontend-expert/references/testing.md` | Test Both Branches of a Conditional Mutation Handler, Not Just That It Was Called | `guardrail-vitest-rtl/references/testing.md` |
| `react-frontend-expert/references/testing.md` | Common Pitfalls | `guardrail-vitest-rtl/references/testing.md` |
