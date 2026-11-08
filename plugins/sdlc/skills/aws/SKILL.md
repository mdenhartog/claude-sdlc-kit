---
name: aws
description: Deploy agents and MCP servers to Amazon Bedrock AgentCore, enable Bedrock RAG, publish to the AWS Agent Registry, or smoke-test a deployed runtime. Sandbox first; production only through /sdlc:release.
argument-hint: "<status | deploy [rag] | smoke <component> | registry [component]>"
disable-model-invocation: true
---
Use the skills `agent-platform` and the guardrails `guardrail-aws-agentcore`, `guardrail-bedrock`, `guardrail-aws-cdk` for: $ARGUMENTS

First read the platform ADR (`agent-platform`) and `deploy/aws`; if the CDK app is missing, run `/sdlc:component aws`. Check which AWS account and region the CLI points at (`aws sts get-caller-identity`) and **say it to the user before any change**; a production account is refused here (production goes through `/sdlc:release`).

- **status**: components in `.sdlc/components.json`, the stack's runtimes and their status (`aws bedrock-agentcore-control list-agent-runtimes`, or the stack outputs), memory id, knowledge base id, and what `cdk diff` would change.
- **deploy [rag]**: `cd deploy/aws && uv run pytest` (must be green), `npx aws-cdk bootstrap` once per account and region (ask first), `uv run cdk diff` (show the user: IAM changes first), then after approval `uv run cdk deploy [-c rag=true]`. Report the runtime ARNs. Put the ARNs into the channel gateways' `AGENT_RUNTIME_ARN` through the secret store, not into files.
- **smoke <component>**: invoke the deployed runtime once with a harmless prompt (agent: `invoke_agent_runtime` with a 33+ character test session id; MCP server: list tools through the runtime) and report latency, status and the session id used. Never with production data.
- **registry [component]**: publish to the AWS Agent Registry. Read the current page https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/registry.html and `aws agent-registry-control help` first (the service is young). Create or reuse the registry for this environment (authorizer IAM or JWT: cannot be changed later, ask the user), create one record per reviewed and deployed component from its real metadata, submit for approval, and report the record ids and status. Never write secrets into records; never approve your own record when approval is manual.

Everything that changes AWS needs the user's explicit yes at that step. Costs: say what is created (runtimes, memory, S3, vector index, knowledge base) and how to delete it (`uv run cdk destroy` for a sandbox).
