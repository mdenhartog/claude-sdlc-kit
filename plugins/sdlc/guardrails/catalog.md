# Guardrail catalog

`/sdlc:init` and the scaffolder pick the **active guardrails** for a project from this list and put only their names in the project's CLAUDE.md and `.sdlc/project.json`. Agents load a guardrail only when they work on code of that type. A new guardrail is created with `/sdlc:add-guardrail <name>` (skill `guardrail-author`), which also registers it here and in `deps-map.json`.

Type: **core** = active by default for that stack · **optional** = only when the project uses it · **by choice** = created/activated after a decision-gate ADR.

| Guardrail | Group | Type | Automatic check |
|---|---|---|---|
| guardrail-python | backend | core | ruff, pyright strict, bandit, vulture, xenon, deptry |
| guardrail-fastapi | backend | core | semgrep OWASP, route inventory test |
| guardrail-pydantic | backend | core | pyright, semgrep `extra=forbid` rule |
| guardrail-sqlalchemy-alembic | backend | core | semgrep sqlalchemy, migration round trip, `alembic check` |
| guardrail-pytest | backend | core | pytest-cov ≥ 90 %, diff-cover, TDD-guard hook |
| guardrail-pgvector | data | by choice (database: vector = pgvector) | migration test, index-per-vector-column test |
| guardrail-timescaledb | data | by choice (database: time series = TimescaleDB) | migration test, retention/compression policy test |
| guardrail-celery | backend | optional | semgrep serializer rule, dead-task check |
| guardrail-redis | backend | optional | semgrep `KEYS`/TTL rules |
| guardrail-langfuse | backend | optional | semgrep PII-in-traces rule |
| guardrail-node-postgres | data | by choice (database: relational = PostgreSQL in a Node.js project) | semgrep query/transaction/DDL rules, migration lint, catalog and grant tests, failure-path and lock tests |
| guardrail-valkey | backend | by choice (cache = Valkey in a Node.js project) | semgrep write-without-TTL and forbidden-command rules in the adapter, ACL parity and `NOPERM` tests |
| guardrail-opentelemetry | backend | by choice (observability: OTLP log/event export from Node.js) | semgrep exporter-import and diag-level rules, `OTEL_EXPORTER_OTLP_*` check, exact `@opentelemetry/*` versions, mock-receiver tests |
| guardrail-pydantic-ai | backend | optional | TestModel unit tests, evals |
| guardrail-fastmcp | backend | optional | tool tests |
| guardrail-apscheduler | backend | optional | registration test |
| guardrail-llm | AI | optional | `guardrail_scan.py` |
| guardrail-anthropic-sdk | AI | by choice (LLM provider = Claude API) | semgrep model-id literal and unbounded tool-runner rules, SDK-import restriction to the adapter, real-SDK tests with a fake fetch (strict schemas, `is_error`, loop bound, redirect refused), nightly retired-model check |
| guardrail-typescript | web + mobile | core | tsc, typescript-eslint strict, knip |
| guardrail-node-javascript | backend + web | by choice (runtime stack ADR: Node.js without a server framework, or plain JavaScript pages) | eslint 10 (n, security, no-unsanitized), `node --test` coverage ≥ 90 % lines and functions over the whole code, knip, jscpd, `npm audit` + `audit signatures`, Node major check |
| guardrail-react | web | core | eslint react/hooks/jsx-a11y |
| guardrail-react-router | web | core | eslint path rules, router tests |
| guardrail-tanstack-query | web + mobile | core | eslint query plugin, `ASSUMPTION` grep |
| guardrail-vite | web | core | gitleaks on dist, bundle budget |
| guardrail-tailwind | web + mobile | core | token check, no arbitrary values |
| guardrail-vitest-rtl | web + mobile | core | vitest coverage, axe |
| guardrail-playwright | web | core | playwright + axe + snapshots on 3 viewports |
| guardrail-vue-nuxt | web | by choice (web framework = Vue/Nuxt) | eslint-plugin-vue + no-unsanitized + sink, size-limit, import-boundary and eager-component rules with lint fixtures, vue-tsc, resolved-config test (module allow-list, local layers, aliases), import-boundary test, chunk check, output scan or SSR e2e, minimum-version check |
| guardrail-a11y | all UI | core | jsx-a11y, axe-core, axe-playwright, token contrast test |
| guardrail-expo-react-native | mobile | by choice (mobile target = Expo) | expo-doctor, jest, Maestro, mobile bundle check |
| guardrail-capacitor | mobile | by choice (mobile target = Capacitor) | cap doctor, platform builds |
| guardrail-maestro | mobile | by choice (any mobile target) | maestro in CI |
| guardrail-oauth2-oidc | identity | core once there is login | semgrep token storage/PKCE |
| guardrail-jwt | identity | core once there is login | semgrep p/jwt |
| guardrail-tls-certificates | identity/infra | core | semgrep insecure TLS, checkov |
| guardrail-keycloak / guardrail-okta / … | identity | by choice (IdP ADR) | via guardrail-author |
| guardrail-openapi | integration | by choice (api-style = REST) | spectral + OWASP ruleset, oasdiff breaking, schemathesis |
| guardrail-grpc | integration | by choice (api-style = gRPC) | buf lint/breaking/format |
| guardrail-async-events | integration | by choice (api-style = events) | asyncapi validate, schema compatibility |
| guardrail-webhooks | integration | by choice (webhooks) | signature tests, SSRF tests |
| guardrail-a2a | integration | by choice (api-style = A2A, agent-to-agent) | agent-card contract + signature tests, auth matrix, SSRF tests |
| guardrail-mcp-server | agents | by choice (agent-platform: MCP servers) | `components check`: ruff, pyright strict, bandit, in-memory MCP client tests, auth tests |
| guardrail-strands-agents | agents | by choice (agent-platform: agents) | `components check`: scripted-model tests, request validation, session isolation |
| guardrail-agent-memory | agents | by choice (agent-platform: agents with memory) | actor/session isolation tests, eviction tests, memory poisoning test |
| guardrail-rag | agents | by choice (agent-platform: documents as knowledge) | passage format and bound tests, tenant filter test, retrieval evals, CDK test |
| guardrail-aws-agentcore | AWS | by choice (agent-platform = aws or hybrid) | CDK synth tests (protocol, arm64, authorizer, no wildcard actions), registry checklist |
| guardrail-bedrock | AWS | by choice (agent-platform = aws or hybrid, or any Bedrock model use) | semgrep model-id literal rule, stubbed-client tests, IAM tests |
| guardrail-aws-cdk | AWS | by choice (agent-platform = aws or hybrid) | `components check aws`: ruff, `Template.from_stack` tests |
| guardrail-telegram | channels | by choice (channels: Telegram) | secret-token, allow-list, de-duplication tests |
| guardrail-whatsapp | channels | by choice (channels: WhatsApp) | raw-body HMAC, handshake, allow-list, de-duplication tests |
| guardrail-gmail | integration | by choice (integration: Gmail API) | semgrep scope/log rules, pagination test, retry test |
| guardrail-google-calendar | integration | by choice (integration: Google Calendar API) | semgrep scope/log rules, pagination test, write-confirmation test |
| guardrail-odoo-mcp | integration | by choice (integration: Odoo through an MCP server) | MCP-client import restriction to the adapter with a lint fixture, tool allow-list ADR plus write-name deny pattern, mock-MCP tests (paging, redirects, session expiry, `Retry-After`), staging write-must-fail test |
| guardrail-api-client | integration | core once there is an upstream API | semgrep timeout/TLS rules |
| guardrail-gxp-data-integrity | GxP | by choice (GxP-relevant functions) | audit-trail tests, ALCOA+ checks in GAMP 5 scenarios |
| guardrail-docker | infra | core | hadolint, trivy, syft, cosign |
| guardrail-compose | infra | core | `compose config`, trivy config |
| guardrail-kubernetes | infra | core for K8s releases | kubeconform, kube-linter, checkov, kyverno |
| guardrail-helm | infra | core for K8s releases | helm lint, ct, kubeconform |

Supporting skills (not in guardrail format): `project-setup` (setup wizard), `api-integration` (process for connecting applications), `gamp5-validation` (GxP validation track), `integration-expert`, `helm-chart-builder`, `monitoring-alerting-expert`, `security-reviewer`, `blackbox-pentest`, `archify`, `graphify`, `karpathy-guidelines`, `web-design-guidelines`, `react-native-skills`.
