# Architecture

How {{PROJECT_NAME}} is put together: the parts, what each part is responsible for, which part may depend on which, where data lives and where the trust boundaries are. The model behind this page is [model.json](model.json); `node scripts/architecture.mjs check` keeps the model, this page and the code consistent (CI and pre-commit run it). The reasons behind each choice are recorded as decisions in [docs/memory/decisions](../memory/index.md).

The start architecture (the baseline) is made at the end of the project setup (skill `architecture`, step *baseline*) from the setup decisions, and approved by the user. Every feature then answers "where is this best solved?" against this page (step *placement*) and updates it when the design changes it.

## Context

<!-- architecture:pending -->
Who uses the system, which external systems it talks to and in which direction. Filled in by the baseline, with the archify context diagram.

## Quality attributes

<!-- architecture:pending -->
The targets that shape the design: expected users and load, availability, latency, data residency, retention, accessibility, regulatory scope. One row per attribute with its target and the ADR it comes from.

## Components

<!-- architecture:components:start -->

Generated from `docs/architecture/model.json` by `node scripts/architecture.mjs render`; edit the model, not this table.

| Component | Kind | Responsibility | Owns | May depend on | Code |
|---|---|---|---|---|---|
| Web app (`web`) | frontend | User interface for browser (and the Capacitor shell): presentation, interaction and client state; talks to the API over HTTP only. | — | `api`, `tokens` | `apps/web` |
| Design tokens (`tokens`) | shared | The one source of colours, typography, spacing and motion for every user interface. | — | — | `packages/tokens` |
| API (`api`) | backend | Business rules, authorization per operation and data access; the only component that reads or writes the application database. | application data | `database` | `backend` |
| PostgreSQL (`database`) | datastore | Durable storage of the application data, reached only through the API. | — | — | — |
| Deployment (`platform`) | platform | Container images, Helm charts, GitOps environments and the local kind cluster; configuration and secrets per environment. | — | — | `deploy` |

<!-- architecture:components:end -->

## Where things are solved (placement guide)

Every new responsibility is placed with this guide; a placement that does not fit it is a decision (`decision-gate`) and an ADR, and then this guide is updated.

| Concern | Belongs in | Never in |
|---|---|---|
| Business rule, domain invariant, validation that protects data | `api` (a service module, behind the router) | only in a user interface |
| Authorization decision | `api`, per operation | only in a user interface |
| Presentation, interaction, client state | `web` (and the mobile app) | `api` |
| Colours, typography, spacing, motion | `tokens` | hard-coded values in an app |
| API client and types shared by user interfaces | generated from the API contract into a shared package | copied per app |
| Persistent data | the component that owns it; others use its API | tables shared between components |
| Calls to another system | an adapter in the component that owns the use case, behind a contract (`api-integration`) | the browser or the mobile app |
| Long-running, scheduled or retried work | a worker or scheduler component (`decision-gate`) | a request handler |
| Agent or LLM behaviour | an agent component (`agent-platform`) | ad hoc model calls in request handlers |
| Configuration and secrets per environment | `platform` (deploy) and the component's settings module | code or the repository |
| Logging, tracing, metrics | the component's core module, collected by `platform` | ad hoc per file |

## Dependency rules

A component imports code only from itself, from components nested inside it and from the components in its *May depend on* column. Over the network the same rule applies: a component calls only what it depends on, through a contract. `node scripts/architecture.mjs check` fails on an import that crosses a boundary without a declared dependency.

## Data and trust boundaries

<!-- architecture:pending -->
Which data is stored where (with its classification), and the trust boundaries between users, components and external systems. Per feature the details are in the threat models in `docs/security/`.

## Diagram

<!-- architecture:pending -->
The archify container diagram of the model (skill `archify`), regenerated when the model changes.
