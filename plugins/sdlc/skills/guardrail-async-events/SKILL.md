---
name: guardrail-async-events
description: >
  Coding guardrail for asynchronous integration through events and messages (Kafka, NATS, RabbitMQ,
  cloud pub/sub): AsyncAPI 3 contracts, CloudEvents envelope, schema evolution, outbox publishing,
  idempotent consumers, retries and dead-letter queues, ordering, topic ACLs and encryption. Load
  when designing or implementing producers, consumers or event contracts in a project whose
  CLAUDE.md lists guardrail-async-events as active.
---

# Guardrail: Async events & messaging

## Scope & versions
AsyncAPI 3.x contracts in `contracts/<api>/asyncapi.yaml`; CloudEvents 1.0 envelope; schemas in JSON Schema or Protobuf with a schema registry when the broker supports it. Broker choice via decision-gate (`async-work`/`api-style`); broker operations in `integration-expert`.

## MUST
- Topic/subject naming `<domain>.<entity>.<event>` (past tense: `orders.order.placed`); one event type per topic unless an ADR says otherwise.
- CloudEvents attributes `id`, `source`, `type`, `specversion`, `time`, `datacontenttype`, plus `traceparent`; `type` carries the major version (`orders.order.placed.v1`).
- Schema compatibility **BACKWARD** (consumers upgrade first); breaking change ⇒ new event type version, both published during migration.
- Producers publish through the **transactional outbox** (DB write and event in one transaction); never "write DB then publish" without outbox.
- Consumers are **idempotent** (dedupe on `id`, processed-ids table or upsert) — at-least-once delivery is the norm.
- Bounded retries with backoff, then dead-letter queue/topic with the original payload + error; alert on DLQ depth > 0.
- Partition/ordering key chosen explicitly (e.g. aggregate id) and documented in the contract.
- Events carry facts, not commands; keep them small — reference large or sensitive data by id.

## NEVER
- PII or secrets in events unless classified, minimised and encrypted (ADR); never in headers or keys.
- Consumers that call back synchronously into the producer to complete the event (hidden coupling).
- Unbounded retries / poison messages blocking a partition.
- Sharing one consumer group between different logical subscribers.

## Security rules
- Broker authentication per service (mTLS or SASL/SCRAM/OAuth), ACLs least privilege per topic (produce vs consume).
- TLS in transit; encryption at rest per data classification; message signing when events cross trust boundaries.
- Validate every consumed message against the schema before acting on it.

## Test rules (TDD)
- Unit: handler logic with a fake envelope; idempotency test (same event twice ⇒ one effect); poison message ⇒ DLQ.
- Integration: real broker via testcontainers (Kafka/Redpanda/NATS/RabbitMQ); outbox relay test.
- Contract: producer output validated against the AsyncAPI schema; consumer tested with the contract's examples.

## Automatic check
- `asyncapi validate contracts/<api>/asyncapi.yaml` and Spectral AsyncAPI rules in CI; schema-registry compatibility check (or `buf breaking` for Protobuf payloads).

## Source
New (kit); AsyncAPI 3 spec, CloudEvents 1.0, integration-expert §Kafka Best Practices / Enterprise Integration Patterns.
