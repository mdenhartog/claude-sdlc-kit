---
name: guardrail-bedrock
description: >
  Coding guardrail for using Amazon Bedrock models from Python: model and inference-profile selection from
  configuration, the Converse API through the Strands SDK or boto3, least-privilege IAM, Bedrock Guardrails,
  limits and cost control, retries and timeouts, logging without content, and tests that never call AWS.
  Load when code calls a Bedrock model or Knowledge Base (bedrock-runtime, bedrock-agent-runtime,
  BedrockModel) in a project whose CLAUDE.md lists guardrail-bedrock as active.
---

# Guardrail: Amazon Bedrock

## Scope & versions
- `boto3` (`bedrock-runtime`, `bedrock-agent-runtime`) and the Strands `BedrockModel`. Models are accessed through foundation-model ids or **inference profiles** (system or cross-region); availability differs per region and account. Combine with `guardrail-llm` (prompt injection, output handling, evals), `guardrail-strands-agents`, `guardrail-rag`, `guardrail-aws-agentcore`.

## MUST
- **Model id, inference profile and region come from configuration** (`AGENT_MODEL_ID`, `AWS_REGION`), validated at start; a missing or inaccessible model is a clear startup or first-call error, not a silent fallback to another model.
- **Credentials come from the environment's role**: execution role (AgentCore), IRSA or workload identity (Kubernetes), `AWS_PROFILE` or SSO (local). No access keys in code, compose files, images, CI variables of long-lived users or logs.
- **Least privilege**: `bedrock:InvokeModel` and `InvokeModelWithResponseStream` on the foundation-model and inference-profile ARNs actually used; `bedrock:Retrieve` on one knowledge base ARN. Model access is enabled per account and region deliberately.
- **Limits on every call**: maximum output tokens, request timeout, a retry policy with exponential backoff and jitter for throttling (`ThrottlingException`) only, a maximum number of model calls per request.
- **Data handling**: prompts and answers are not logged by default; model invocation logging, when switched on for audit, goes to an encrypted, access-controlled destination and is part of the data classification (ADR). Personal data to a model needs the same ADR as any processor (`data-retention`).
- **Bedrock Guardrails** (content filters, denied topics, PII masking, contextual grounding) are considered for every user-facing agent and recorded in an ADR when switched off.
- **Cost**: budgets and alarms per account, tags per project and environment, a cheaper model for light tasks (`model-routing` principles), prompt caching where the model supports it, no model call in a loop without a bound.
- **Private networking** where required: VPC interface endpoints for `bedrock-runtime` and `bedrock-agent-runtime`; egress rules (`guardrail-kubernetes`) allow only these endpoints.

## NEVER
| Anti-pattern | Instead |
|---|---|
| a model id string literal in application code | configuration, with the id listed in the ADR |
| catching all exceptions and retrying forever | bounded retries on throttling only; surface the rest |
| logging full prompts, answers or tool arguments | counts, ids, durations |
| `bedrock:*` on `*` for an application role | named actions on named resources |
| trusting model output as code, SQL, HTML or a URL | validate and escape (`guardrail-llm`) |
| sending production personal data to a model in a region without an ADR | decide region and data class first |

## Security rules
- OWASP LLM Top 10 (all items); shared responsibility: AWS secures the service, the project secures prompts, tools, data and IAM. Model output is untrusted input to the rest of the system.

## Test rules (TDD)
- Unit tests use a scripted model or a stubbed client (`botocore.stub.Stubber`, or the fakes in `tests/`); no unit test calls AWS. One marked integration test per project calls the sandbox with a tiny prompt and runs only when `RUN_AWS_TESTS=1`.
- Throttling: a stubbed `ThrottlingException` is retried a bounded number of times and then reported; the token and timeout limits are asserted on the request that is built.
- Configuration: a missing model id or region is refused at startup.

## Automatic check
semgrep rules for hard-coded access keys and model-id literals (`.semgrep/`), `bandit`, `gitleaks`; IAM checked in `deploy/aws` tests (no wildcard actions).

## Source
Amazon Bedrock User Guide (inference profiles, Converse API, Guardrails, Knowledge Bases Retrieve); OWASP Top 10 for LLM applications; AWS Well-Architected generative AI lens. New (kit), 2026-11-08.
