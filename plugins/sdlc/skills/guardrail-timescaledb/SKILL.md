---
name: guardrail-timescaledb
description: >
  Coding guardrail for time-series data with TimescaleDB on PostgreSQL: hypertables, chunk
  intervals, timestamps, ingestion, continuous aggregates, retention and compression policies,
  query patterns and testing. Load when storing or querying measurements, events or metrics in a
  project whose CLAUDE.md lists guardrail-timescaledb as active.
---

# Guardrail: TimescaleDB

## Scope & versions
TimescaleDB extension in the project's PostgreSQL (compose image `timescale/timescaledb:latest-pg18` pinned to a digest by Renovate, or a managed service); SQLAlchemy for access. Combine with guardrail-sqlalchemy-alembic. Node.js projects: guardrail-node-postgres, with the same objects in node-pg-migrate SQL migrations instead of Alembic.

## MUST
- Extension, hypertables (`create_hypertable`), compression, retention and continuous aggregates are created in Alembic migrations.
- Time column `timestamptz` in UTC, never naive; a chunk interval chosen from the expected ingest rate (document it in the migration).
- Batch ingestion (COPY / multi-row insert) with idempotency on (series id, time) where duplicates are possible.
- Retention and compression policies set explicitly per hypertable and recorded in the data-retention ADR.
- Dashboards and APIs read from continuous aggregates for long ranges; raw data only for short windows.
- Every query has a time-range predicate and a limit.

## NEVER
- Updates of historical measurements without an audit trail (GxP: guardrail-gxp-data-integrity).
- Unbounded scans over the full history from an API endpoint.
- Client-supplied timestamps without validation and a source marker.

## Security rules
- Per-tenant/device filtering in the query; ingestion endpoints authenticated and rate limited.

## Test rules (TDD)
- Integration tests on real TimescaleDB (testcontainers): hypertable created, aggregate correctness on a fixed fixture, retention policy present, out-of-order and duplicate ingestion behaviour.

## Automatic check
- Migration round trip; a test that each hypertable has retention and (where agreed) compression policies.

## Source
New (kit); TimescaleDB documentation (hypertables, policies, continuous aggregates).
