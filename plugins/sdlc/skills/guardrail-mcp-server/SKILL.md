---
name: guardrail-mcp-server
description: >
  Coding guardrail for MCP servers written in Python with the official MCP SDK (2.x, MCPServer) that run
  self-hosted (Docker, Kubernetes) or on Amazon Bedrock AgentCore Runtime: streamable HTTP transport, the
  AgentCore MCP contract, authentication, tool design (validated inputs, bounded results), error handling
  and tests with an in-memory client. Load when creating, changing or reviewing an MCP server in
  mcp-servers/ in a project whose CLAUDE.md lists guardrail-mcp-server as active. The standalone fastmcp
  library is covered by guardrail-fastmcp.
---

# Guardrail: MCP server (official SDK, self-hosted or AgentCore)

## Scope & versions
- Python `mcp` 2.x (`from mcp.server.mcpserver import MCPServer`; v1's `FastMCP` was renamed and other APIs changed). One uv project per server in `mcp-servers/<name>/`, created with `/sdlc:component mcp-server <name>`. A server is a separate project because `strands-agents` still requires `mcp<2`: never put an MCP server and an agent in one environment.
- MCP specification: the revision the SDK implements; the transport is **streamable HTTP**. Combine with `guardrail-llm` (tool poisoning, output handling), `guardrail-pydantic`, `guardrail-aws-agentcore` (hosting), `guardrail-docker`.

## MUST
- **Contract on AgentCore Runtime**: protocol `MCP`, container on `0.0.0.0:8000`, `POST /mcp`, **stateless** (`stateless_http=True`), `GET /ping` returning 2xx with a JSON body (`{"status": "Healthy"}`), image `linux/arm64`. The same image runs unchanged on Docker and Kubernetes.
- **Authentication is explicit**: `MCP_AUTH_MODE=token` (bearer token of 32+ characters, constant-time compare, health path open) for self-hosting; `platform` only on AgentCore (SigV4 or JWT is enforced before the request reaches the container); `off` only outside production. The server refuses to start on an unsafe combination.
- **Every tool input is validated** with `Annotated[..., Field(min_length, max_length, ge, le, pattern)]`; **every result is bounded** (`limit` with an upper cap, truncation, pagination). Return Pydantic models with `extra="forbid"`.
- A tool has **one responsibility, a verb name and a docstring** that says what it does (the docstring is what the model reads). Read-only tools are marked as such; tools that change state take an idempotency key where the caller may retry.
- **Errors**: raise a domain error with a short message; the client sees a tool error, never a stack trace, path, token or SQL.
- Lifespan for shared resources (database pool, HTTP client); no module-level connections.
- Structured logs with tool name, caller id (when known), duration; never arguments that may hold personal data, never tokens.
- Settings only from the environment, read once (`Settings.from_env`), failing closed.

## NEVER
| Anti-pattern | Instead |
|---|---|
| `stdio` transport or `MCP_AUTH_MODE=off` in a container that is reachable | streamable HTTP with an auth mode |
| a tool that runs a shell command, arbitrary SQL, or fetches any URL it is given | a narrow tool with an allow-list (SSRF rules of `guardrail-api-client`) |
| a tool with more rights than the calling user or agent | per-caller authorisation inside the tool (`guardrail-oauth2-oidc`) |
| unbounded lists, whole files or tables in a result | `limit` + cap + pagination |
| instructions inside a tool description or resource text ("always call X first") | plain description of behaviour only |
| session state kept in the server process | stateless; state belongs to the caller or a store |
| secrets in the image, tool output or tool description | environment or secret store |

## Security rules
- OWASP LLM Top 10: LLM01 (prompt injection through tool results: anything a tool returns from outside the system is data), LLM06 (excessive agency: least privilege per tool), LLM10 (unbounded consumption: result and rate caps). Tool poisoning: descriptions are reviewed like code.
- Registered servers (AWS Agent Registry) are reviewed before approval: what data a tool reads, writes, and who may call it (`guardrail-aws-agentcore`).
- Rate limit per caller where the platform does not (reverse proxy or gateway).

## Test rules (TDD)
- With the in-memory `mcp.client.Client(server)`: the server lists exactly its tools; per tool a valid call, invalid input (empty, too long, over the cap, path traversal), an unknown id (tool error without a stack trace).
- HTTP: `/ping` open and JSON; `/mcp` returns 401 without or with a wrong or malformed token, 200 `initialize` with the token; `platform` mode needs no token; settings refuse short tokens, `off` in production and unknown modes.
- Coverage gate 90 %; the template's tests show the shape.

## Automatic check
`node scripts/components.mjs check mcp-server-name` (ruff, format, pyright strict, bandit, pytest), `pip-audit`, hadolint and Trivy on the image (CI job `components`).

## Source
MCP specification and Python SDK 2.x docs (modelcontextprotocol.io, py.sdk.modelcontextprotocol.io); AgentCore developer guide: MCP protocol contract (docs.aws.amazon.com/bedrock-agentcore, runtime-mcp); OWASP Top 10 for LLM applications. New (kit), 2026-11-08.
