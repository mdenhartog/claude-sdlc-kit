# Guardrail-catalogus

`/sdlc:init` kiest uit deze lijst de **actieve guardrails** voor een project en zet alleen hun namen in de CLAUDE.md van het project. Agents laden een guardrail pas als ze aan code van dat type werken. Een nieuwe guardrail maak je met `/sdlc:add-guardrail <naam>` (skill `guardrail-author`), die hem ook hier registreert.

Type: **kern** = standaard actief voor die stack · **optioneel** = alleen als het project het gebruikt · **per keuze** = wordt aangemaakt/actief na een decision-gate-ADR.

| Guardrail | Groep | Type | Automatische check |
|---|---|---|---|
| guardrail-python | backend | kern | ruff, pyright strict, bandit, vulture, xenon |
| guardrail-fastapi | backend | kern | semgrep fastapi/owasp, route-inventaris-test, OpenAPI-diff |
| guardrail-pydantic | backend | kern | pyright pydantic-plugin, semgrep `extra=forbid` |
| guardrail-sqlalchemy-alembic | backend | kern | semgrep sqlalchemy, migratie-roundtrip, `alembic check` |
| guardrail-pytest | backend | kern | pytest-cov ≥ 90 %, diff-cover, TDD-guard-hook |
| guardrail-celery | backend | optioneel | semgrep serializer, dead-task check |
| guardrail-redis | backend | optioneel | semgrep `KEYS`/TTL |
| guardrail-langfuse | backend | optioneel | semgrep PII in traces |
| guardrail-pydantic-ai | backend | optioneel | TestModel-unit-tests, evals |
| guardrail-fastmcp | backend | optioneel | tool-tests |
| guardrail-apscheduler | backend | optioneel | registratietest |
| guardrail-llm | AI | optioneel | `guardrail_scan.py` |
| guardrail-typescript | web + mobiel | kern | tsc, typescript-eslint strict, knip |
| guardrail-react | web | kern | eslint react/hooks/jsx-a11y |
| guardrail-react-router | web | kern | eslint padregels, router-tests |
| guardrail-tanstack-query | web + mobiel | kern | eslint query-plugin, `ASSUMPTION`-grep |
| guardrail-vite | web | kern | gitleaks op dist, bundle-budget |
| guardrail-tailwind | web + mobiel | kern | tailwind-lint no-arbitrary-value |
| guardrail-vitest-rtl | web + mobiel | kern | vitest coverage, testing-library lint |
| guardrail-playwright | web | kern | playwright + axe + snapshots |
| guardrail-a11y | alle UI | kern | jsx-a11y, vitest-axe, axe-playwright |
| guardrail-expo-react-native | mobiel | per keuze (mobile-target = Expo) | expo-doctor, jest, Maestro |
| guardrail-capacitor | mobiel | per keuze (mobile-target = Capacitor) | cap doctor, platform-builds |
| guardrail-maestro | mobiel | per keuze (elk mobiel target) | maestro in CI |
| guardrail-oauth2-oidc | identity | kern zodra er login is | semgrep tokenopslag/PKCE |
| guardrail-jwt | identity | kern zodra er login is | semgrep p/jwt |
| guardrail-tls-certificates | identity/infra | kern | semgrep insecure TLS, checkov |
| guardrail-keycloak / guardrail-okta / … | identity | per keuze (IdP-ADR) | via guardrail-author |
| guardrail-openapi | integratie | per keuze (api-style = REST) | spectral + OWASP-ruleset, oasdiff breaking, schemathesis |
| guardrail-grpc | integratie | per keuze (api-style = gRPC) | buf lint/breaking/format |
| guardrail-async-events | integratie | per keuze (api-style = events) | asyncapi validate, schema-compatibiliteit |
| guardrail-webhooks | integratie | per keuze (webhooks) | signature-tests, SSRF-tests |
| guardrail-api-client | integratie | kern zodra er een upstream-API is | semgrep timeouts/TLS |
| guardrail-docker | infra | kern | hadolint, trivy, syft, cosign |
| guardrail-compose | infra | kern | `compose config`, trivy config |
| guardrail-kubernetes | infra | kern bij K8s-release | kubeconform, kube-linter, checkov, kyverno |
| guardrail-helm | infra | kern bij K8s-release | helm lint, ct, kubeconform |

Ondersteunende (geen guardrail-format): `api-integration` (procesrichtlijn voor koppelingen), `integration-expert`, `helm-chart-builder`, `monitoring-alerting-expert`, `security-reviewer`, `blackbox-pentest`, `archify`, `graphify`, `karpathy-guidelines`.
