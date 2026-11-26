---
name: guardrail-pgvector
description: >
  Coding guardrail for vector search with pgvector in PostgreSQL: extension and image, embedding
  columns and dimensions, HNSW/IVFFlat indexes, distance operators, filtering, embedding model
  versioning, access control on retrieved content and testing. Load when building embeddings,
  similarity search or RAG storage in a project whose CLAUDE.md lists guardrail-pgvector as active.
---

# Guardrail: pgvector

## Scope & versions
pgvector extension in the project's PostgreSQL (compose image `pgvector/pgvector:pg18` or an equivalent managed offering); Python via SQLAlchemy + `pgvector` package. Combine with guardrail-sqlalchemy-alembic and, for RAG, guardrail-llm. Node.js projects: guardrail-node-postgres, with the extension and indexes in node-pg-migrate SQL migrations instead of Alembic.

## MUST
- `CREATE EXTENSION IF NOT EXISTS vector` in an Alembic migration, not by hand.
- Fixed dimension per column (`Vector(1536)`), matching the embedding model; store `embedding_model` and `embedding_version` next to every vector.
- Changing the model or dimension = a new column/table and a re-embedding job (rebuild-not-patch), never mixed vectors in one column.
- An index per query pattern: HNSW (`vector_cosine_ops` etc.) by default; IVFFlat only for very large sets with a tuned `lists`; the distance operator in queries matches the index ops class.
- Filter by tenant/owner/permission **in the same query** (`WHERE … ORDER BY embedding <=> :q LIMIT :k`), with a hard `LIMIT`.
- Embeddings are created asynchronously and idempotently (content hash), with retries and timeouts toward the embedding provider (guardrail-api-client).

## NEVER
- Returning retrieved chunks the user is not authorised to see (filter after search leaks via ranking and counts).
- Unbounded `k` or similarity search without an index on large tables.
- Embedding secrets or special-category personal data without an ADR.

## Security rules
- Retrieved content is untrusted input for an LLM (prompt injection) — see guardrail-llm.
- Data classification of embedded text follows the threat model; deletions also delete the vectors (GDPR).

## Test rules (TDD)
- Integration tests against real Postgres with pgvector (testcontainers): nearest neighbours for a fixed small fixture, tenant isolation, deletion removes the vector, model-version mismatch is rejected.

## Automatic check
- Migration round trip incl. the extension; a test that every vector column has a matching index.

## Source
New (kit); pgvector README (indexing, operators), OWASP LLM Top 10 (retrieval).
