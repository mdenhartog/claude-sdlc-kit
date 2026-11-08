# Architecture

How {{PROJECT_NAME}} is put together: the parts, how they talk to each other, where data lives and where the trust boundaries are. Updated in SDLC phase 3 whenever a design changes; the reasons behind each choice are recorded as decisions in [docs/memory/decisions](../memory/index.md).

## Overview

Browser or mobile app → web (nginx) → API (FastAPI, under `/api`) → data stores. Add the diagram here (skill `archify`) once the first feature is designed.

## Components

| Component | Responsibility | Decision |
|---|---|---|
| Web app | user interface | see ADRs |
| API | business rules and data access | see ADRs |

## Trust boundaries and data

Per feature, see the threat models in `docs/security/`. Summarise here which data is stored where and which boundaries exist.
