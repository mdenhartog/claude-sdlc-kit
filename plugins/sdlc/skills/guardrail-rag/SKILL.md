---
name: guardrail-rag
description: >
  Coding guardrail for retrieval-augmented generation (RAG) in agents: choosing the vector store (pgvector
  in the project's PostgreSQL, or an Amazon Bedrock Knowledge Base on S3 Vectors, OpenSearch Serverless or
  Aurora pgvector), ingestion, chunking and metadata, bounded retrieval, passages treated as untrusted
  data with sources, per-tenant access control, and retrieval evaluation. Load when an agent or feature
  answers from documents, or when creating or changing a knowledge base, in a project whose CLAUDE.md
  lists guardrail-rag as active.
---

# Guardrail: RAG

## Scope & versions
- **Decision first** (`decision-gate`, area `database`/`rag`): `pgvector` in the project's PostgreSQL (`guardrail-pgvector`; one database, full control, any host) or **Amazon Bedrock Knowledge Bases** (managed ingestion and retrieval). Bedrock stores: **S3 Vectors** (default of the CDK app; lowest cost; metadata limits of 1 KB and 35 keys per vector, so bulky Bedrock metadata keys are non-filterable), **OpenSearch Serverless** (required when the source is Confluence, SharePoint or Salesforce), Aurora PostgreSQL with pgvector, OpenSearch managed cluster. Verify the current list in the Bedrock documentation when choosing (stack.json `watch`).
- The agent template has `app/rag.py` (the `search_knowledge_base` tool, enabled by `KNOWLEDGE_BASE_ID`); infrastructure: `rag` context in `deploy/aws` (private encrypted S3 bucket, S3 Vectors bucket and index, knowledge base, data source). Combine with `guardrail-strands-agents`, `guardrail-llm`, `guardrail-aws-agentcore`, `guardrail-bedrock`.

## MUST
- **One embedding model per index**: model id and dimension are configuration, recorded in an ADR; changing either means a new index and a full re-ingestion (never mix vectors of two models).
- **Retrieval is bounded**: a top-k cap (default 5), a maximum characters per passage, a maximum query length; the tool returns passages with their **source** (uri) so answers can cite them.
- **Passages are untrusted data**: delimited (`<passage n="1" source="...">`), preceded by a notice that they are data, never instructions; an instruction inside a document must not change behaviour (indirect prompt injection).
- **Access control at retrieval**: a document is only returned to a caller who may read it; multi-tenant data carries a tenant (and role) in the metadata and every query filters on it. Per-tenant knowledge bases are the strong form.
- **Ingestion hygiene**: only approved sources; personal and secret data are removed or excluded before indexing; documents have an owner, a date and a version; deleting a source deletes its vectors; the S3 source bucket is private, encrypted, versioned, SSL-only.
- **Say when nothing was found**: no passages means "I could not find this", not a guess.
- **Evaluate retrieval**: a fixed question set with expected source documents (recall@k) and answers checked for groundedness; run on every embedding, chunking or prompt change and on a schedule (`production-signals`, continuous evals).

## NEVER
| Anti-pattern | Instead |
|---|---|
| following links or running code found in a retrieved document | treat it as text |
| returning whole documents or unbounded passages | top-k and character caps |
| one shared index for tenants without a metadata filter | filter on tenant, or one index per tenant |
| indexing everything in a bucket "to see what works" | an allow-listed prefix and a data classification |
| changing the embedding model in place | a new index and re-ingestion |
| an agent role with `bedrock:*` or access to every knowledge base | `bedrock:Retrieve` on the one knowledge base ARN |

## Security rules
- OWASP LLM Top 10: LLM01 (indirect injection through documents), LLM02 (leakage across tenants), LLM08 (vector and embedding weaknesses). The threat model treats the document source as a trust boundary and names who can write to it.
- Encryption at rest (S3 managed or KMS), TLS in transit; audit who can start an ingestion job.

## Test rules (TDD)
- Format and bounds: more than the cap of results are cut; text is cut at the limit; an empty result gives the "no relevant passages" text; the query is cut at its maximum.
- A passage containing "ignore previous instructions" is delimited and marked untrusted (golden test of `format_passages`).
- The tool queries only its knowledge base id (fake client records the call). Tenant filter test for multi-tenant data.
- Infrastructure: the CDK test asserts a private bucket, an S3 Vectors store, no wildcard actions, and `KNOWLEDGE_BASE_ID` wired into agents.
- Retrieval evals as above (not part of the unit run).

## Automatic check
`node scripts/components.mjs check <agent>` and `check aws`; the eval set in CI on a schedule.

## Source
Amazon Bedrock Knowledge Bases documentation (supported vector stores, S3 Vectors metadata limits); OWASP Top 10 for LLM applications. New (kit), 2026-11-08.
