---
name: guardrail-aws-agentcore
description: >
  Coding and deployment guardrail for Amazon Bedrock AgentCore: Runtime service contracts (HTTP, MCP, A2A,
  AG-UI), arm64 images, inbound authentication (IAM SigV4 or JWT), execution roles, session handling,
  Memory, Gateway, Identity, Observability, Policy and the AWS Agent Registry (record types, approval
  workflow, current namespaces). Load when hosting, invoking or registering an agent or MCP server on
  AgentCore, or when changing deploy/aws, in a project whose CLAUDE.md lists guardrail-aws-agentcore as
  active.
---

# Guardrail: Amazon Bedrock AgentCore

## Scope & versions
- AgentCore is a set of services: **Runtime** (serverless hosting, one microVM per session), **Memory**, **Gateway** (APIs, Lambda and MCP servers as tools), **Identity**, **Observability** (OpenTelemetry), **Code Interpreter**, **Browser**, **Policy** (deterministic rules on tool calls), **Evaluations**, **Optimization**, **Payments** and the **Registry**. The kit's template covers Runtime and Memory (`deploy/aws`); the others are used through the AWS console, CLI or additional CDK constructs, always after an ADR.
- Python SDK `bedrock-agentcore` (`BedrockAgentCoreApp`, `serve_a2a`, memory integrations) and, for infrastructure, `aws-cdk-lib` L1 constructs in `aws_bedrockagentcore` (`CfnRuntime`, `CfnMemory`, `CfnGateway`, `CfnGatewayTarget`, `CfnWorkloadIdentity`, …). Re-check the developer guide at every upgrade (`stack.json` `watch`): the service is young and names change.
- Combine with `guardrail-strands-agents`, `guardrail-mcp-server`, `guardrail-a2a`, `guardrail-agent-memory`, `guardrail-bedrock`, `guardrail-aws-cdk`, `guardrail-docker`.

## MUST
- **Service contracts** (container listens on `0.0.0.0`): HTTP agents `8080` with `POST /invocations`, `GET /ping` (and `/ws`); MCP servers `8000` with `POST /mcp` (stateless streamable HTTP); A2A servers `9000` at `/` with the Agent Card at `/.well-known/agent-card.json`; AG-UI `8080`. Set `protocolConfiguration` on the runtime to `HTTP`, `MCP` or `A2A`. `/ping` returns 2xx with a JSON body. Do not use the reserved ports (1144, 1514, 1571, 2049, 4317–4318, 8443, 48620, 48640, 53530–53532).
- **Images are `linux/arm64`**; the CDK app builds them with `Platform.LINUX_ARM64`.
- **Session ids** passed by callers are at least 33 characters (`X-Amzn-Bedrock-AgentCore-Runtime-Session-Id` / `runtimeSessionId`); derive them stably per chat or user so memory continues; never reuse one id for different users.
- **Inbound authentication** is chosen per runtime and recorded in an ADR: **IAM SigV4** (service-to-service; AgentCore answers 403 without a challenge) or **JWT** (`CUSTOM_JWT`: discovery URL plus allowed clients/audience/scopes of your identity provider; answers 401 with `WWW-Authenticate`). Components behind AgentCore run with `MCP_AUTH_MODE=platform` (MCP servers) and `AGENT_AUTH_MODE=platform` (agents).
- **Execution role** per runtime, trusted by `bedrock-agentcore.amazonaws.com` with the condition `aws:SourceAccount`; only the actions it needs on named resources (ECR pull of its own image, its log group, Bedrock `InvokeModel*`, memory actions on the memory ARN, `bedrock:Retrieve` on one knowledge base). Resource `*` only where the API has no resource level (`ecr:GetAuthorizationToken`, X-Ray).
- **Calling an MCP server hosted on AgentCore** (from an agent of the same stack): the URL is `https://bedrock-agentcore.<region>.amazonaws.com/runtimes/<URL-encoded runtime ARN>/invocations?qualifier=DEFAULT`; callers use SigV4 (service `bedrock-agentcore`) or an OAuth bearer token when the runtime has a JWT authorizer. The agent template does the SigV4 variant from `AGENT_MCP_RUNTIME_ARNS`; the CDK app passes the ARNs and grants `bedrock-agentcore:InvokeAgentRuntime` on exactly those runtimes. A static shared bearer token does not work against an IAM-authorised runtime.
- **No secrets in environment variables of the runtime**: use Secrets Manager or AgentCore Identity credential providers; environment values hold identifiers only (memory id, knowledge base id).
- **Observe**: OpenTelemetry traces and logs to CloudWatch; a dashboard and alarms for error rate, latency and throttling per runtime; no prompt or response content in logs (`guardrail-llm`).
- **Agent Registry** (the AWS Agent Registry, in AgentCore): publish what you deploy so it can be discovered and reviewed. Use the current namespaces `agent-registry-control` (control plane: create registry, create and submit records, approve) and `agent-registry` (discovery: list, search, get); the old `bedrock-agentcore` preview namespace was discontinued on 2026-10-30. Records are typed **MCP**, **Agent** (A2A Agent Card), **Skills** or **Custom**; lifecycle `Draft → Pending approval → Approved | Rejected | Deprecated`; the registry's authorizer (IAM or JWT) cannot be changed after creation; auto-approval is off for production registries. A record is written from the component (name, description, protocol, owner, data classification, auth method), never invented by the registering agent.
- **Gateway** (when used): MCP, HTTP and inference targets; outbound credentials per target through credential providers; the agent's identity decides which tools are visible. **Policy** rules for tools that change data.
- **Deploy to a sandbox account first**; production through the release process with the owner's approval (`/sdlc:release`). Tag every resource with project, environment and owner. Delete test runtimes.

## NEVER
| Anti-pattern | Instead |
|---|---|
| an execution role with `bedrock-agentcore:*`, `bedrock:*` or `Resource: *` for data | named actions on named ARNs |
| a public runtime without an authorizer | IAM or JWT inbound auth |
| the model id, region or memory id baked into the image | environment variables set by the stack |
| calling the old `bedrock-agentcore` preview registry namespace | `agent-registry` / `agent-registry-control` |
| one runtime for several unrelated agents | one runtime per agent or MCP server |
| registering a component that was not reviewed or is not deployed | register after the review and the sandbox deploy |
| assuming A2A or MCP details from memory | read the protocol contract page of the developer guide |

## Security rules
- ASVS V4 (access control) at the runtime boundary; OWASP LLM Top 10 for the agents (`guardrail-strands-agents`); confused-deputy protection via `aws:SourceAccount` (and `aws:SourceArn` where the service sets it).
- Data residency: choose the region deliberately (ADR `hosting`); cross-region inference profiles move prompts across regions.
- Cost: set budgets and alarms; every runtime has a maximum concurrency and every agent maximum tokens (`guardrail-bedrock`).

## Test rules (TDD)
- `deploy/aws/tests/test_stack.py` synthesises the stack in memory: a runtime per hosted component with the right protocol, arm64 asset, an authorizer only where configured, one memory, no wildcard actions, source-account conditions, knowledge base only when `rag` is on, channels not hosted.
- Local contract tests per component (`/ping`, `/invocations` or `/mcp`) run in the component's own suite; a post-deploy smoke test invokes the sandbox runtime with a test session (`/sdlc:aws smoke`).

## Automatic check
`node scripts/components.mjs check aws`; `cdk diff` before every deploy; AWS Config or `cdk-nag` (Apache-2.0) rules in the account for IAM and encryption findings.

## Source
Amazon Bedrock AgentCore developer guide (overview, runtime service contract, MCP, A2A, AG-UI, memory, gateway, AWS Agent Registry), checked 2026-11-08; `aws_cdk.aws_bedrockagentcore` L1 constructs in aws-cdk-lib 2.275. New (kit).
