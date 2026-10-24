---
name: decision-gate
description: >
  Makes architectural and product choices pop up at the moment they are needed instead of being
  made silently: detects decision points (auth/IdP, database, hosting/cluster, mobile target,
  payments, file storage, e-mail, observability, state management, third-party services, etc.)
  in specs, plans and code, checks app-memory for an existing ADR, and otherwise stops and asks
  the user with options, a recommendation and consequences, then records the answer as an ADR.
  Use in every SDLC phase whenever a spec, plan or change touches one of these topics.
---

# Decision-gate

## Hoe het werkt
1. **Detecteer** een beslispunt: een trigger uit de catalogus hieronder verschijnt in spec, plan, code of gebruikersvraag.
2. **Recall**: zoek in `docs/memory/index.md` op de `area`-tag. Bestaat er een geldig (niet-vervangen) ADR → volg het, noem het kort ("volgens ADR-0007: Keycloak").
3. **Geen ADR** → stop het werk aan dat onderdeel en stel de vraag (AskUserQuestion) met:
   - 2–4 opties, de aanbevolen optie eerst met "(Aanbevolen)"
   - per optie: wat het is, gevolgen voor security, kosten, lock-in, complexiteit, team-skills
   - wat er nu niet hoeft te worden besloten (uitstel mag: dan ADR met status `deferred` en trigger voor later)
4. **Leg vast** via `app-memory`: nieuw ADR + indexregel; activeer/maak de bijbehorende guardrails (`/sdlc:add-guardrail` als hij nog niet bestaat).
5. Ga verder met het werk.

## Catalogus beslispunten
| Area | Triggers | Typische opties | Gevolg |
|---|---|---|---|
| identity | login, inloggen, SSO, rollen, rechten, account | via `identity-architecture` (Keycloak, Okta, Entra ID, Auth0, Zitadel; sessie/BFF vs token) | guardrail-oauth2-oidc, -jwt, guardrail-<idp> |
| database | opslaan, historie, zoeken, rapportage | Postgres (standaard), + zoekindex, + time-series | guardrail-sqlalchemy-alembic |
| mobile-target | app, iOS, Android, offline, push | via `mobile-target` (Expo / Capacitor / alleen responsive web/PWA) | guardrail-expo-react-native / -capacitor, -maestro |
| hosting | productie, cluster, cloud | AKS / EKS / GKE / on-prem K8s | guardrail-kubernetes, -helm |
| gitops | deploy, release | Argo CD (aanbevolen) / Flux | guardrail-kubernetes |
| design-process | prototype, mock-up, klikbare demo, ontwerp delen | geen prototype / prototype in Claude Desktop (route A) / prototype door Claude Code (route B) | skill `clickable-prototype` |
| api-style | koppeling, integratie, API, andere applicatie, webhook, event, gRPC | via `api-integration` (REST+OpenAPI / gRPC / events+AsyncAPI / webhooks) + auth (client-credentials / mTLS / HMAC) | guardrail-openapi / -grpc / -async-events / -webhooks + guardrail-api-client |
| registry | image, container | GHCR / ACR / ECR / Harbor | guardrail-docker |
| async-work | achtergrond, wachtrij, periodiek | in-process (APScheduler) / Celery+Redis / K8s CronJob | guardrail-apscheduler / -celery / -kubernetes |
| cache | snel, cache, sessies | geen / Redis | guardrail-redis |
| file-storage | upload, bijlage, foto | S3-compatibel object storage / DB / Azure Blob | nieuwe guardrail |
| email | mail, notificatie | SMTP-provider / transactioneel (Postmark, SES) | nieuwe guardrail |
| payments | betalen, abonnement | Stripe / Mollie / Adyen | nieuwe guardrail + threat-model-update |
| observability | monitoring, logging, tracing, alert | OTel + Grafana-stack / Langfuse (LLM) / cloud-native | guardrail-langfuse / monitoring-alerting-expert |
| llm | AI, model, chat, samenvatten | provider + model + data-locatie | guardrail-llm, guardrail-pydantic-ai |
| i18n | taal, vertaling | alleen NL / NL+EN / meer | nieuwe guardrail |
| data-retention | bewaren, verwijderen, AVG | bewaartermijnen per gegevensklasse | threat-model, ADR |
| progressive-delivery | canary, blue/green | geen / Argo Rollouts | guardrail-kubernetes |

Niet in de catalogus maar wel een keuze met gevolgen (nieuwe externe dienst, nieuwe taal, nieuw framework)? Behandel het op dezelfde manier en voeg de area toe aan deze tabel via een PR op de kit.

## Regels
- Nooit stil kiezen. Ook niet "tijdelijk".
- Eén beslissing per vraag; hangen beslissingen samen, vraag ze in één AskUserQuestion-call (max. 4).
- Een eerder besluit veranderen = nieuw ADR met `supersedes` (rebuild-regel voor besluiten).
