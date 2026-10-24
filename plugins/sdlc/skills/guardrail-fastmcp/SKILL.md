---
name: guardrail-fastmcp
description: >
  Optional coding guardrail for MCP servers built with FastMCP in Python: server setup, tools vs
  resources, input schemas, lifespan state, transports and security. Load only when the project's
  CLAUDE.md lists guardrail-fastmcp as active and you build or review an MCP server.
---

# Guardrail: FastMCP (optional)

## MUST
- Server in `app/mcp/server.py` with a lifespan for shared resources (DB, HTTP client); tools in `app/mcp/tools/`, resources in `app/mcp/resources/`.
- `@mcp.tool` with a Pydantic input schema; `@mcp.resource("entity://{id}/aspect")` only for read-only data.
- Choose tool vs resource vs FastAPI endpoint with the decision table in `references/fastmcp.md`.
- Transport: `stdio` locally; `streamable_http` for remote multi-client use (with auth).
- Errors through the shared error helper, never stack traces to the client.

## NEVER
- Tools with more rights than the calling user.
- Unbounded results (always pagination/limit).

## Security rules
- Remote transport only with OAuth2 (guardrail-oauth2-oidc) and TLS.
- Tool descriptions contain no instructions that could mislead an LLM; always validate input (tool poisoning, prompt injection via resources).

## Test rules (TDD)
- Per tool: valid input, invalid input, authorization denial; an in-memory client for tests.

## References
`references/fastmcp.md` — full setup, tools, resources, transport, naming, quality checklist.

## Source
python-backend-expert §Quick Decision Rules (MCP); references/fastmcp.md.
