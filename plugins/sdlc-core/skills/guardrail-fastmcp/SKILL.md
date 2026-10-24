---
name: guardrail-fastmcp
description: >
  Optional coding guardrail for MCP servers built with FastMCP in Python: server setup, tools vs
  resources, input schemas, lifespan state, transports and security. Load only when the project's
  CLAUDE.md lists guardrail-fastmcp as active and you build or review an MCP server.
---

# Guardrail: FastMCP (optioneel)

## MUST
- Server in `app/mcp/server.py` met lifespan voor gedeelde resources (DB, http-client); tools in `app/mcp/tools/`, resources in `app/mcp/resources/`.
- `@mcp.tool` met Pydantic input-schema; `@mcp.resource("entity://{id}/aspect")` alleen voor read-only data.
- Keuze tool vs resource vs FastAPI-endpoint volgens de beslistabel in `references/fastmcp.md`.
- Transport: `stdio` lokaal; `streamable_http` voor remote multi-client (met auth).
- Fouten via de gedeelde error-helper, nooit stacktraces naar de client.

## NEVER
- Tools die meer rechten hebben dan de aanroepende gebruiker.
- Onbegrensde resultaten (altijd paginatie/limiet).

## Security-regels
- Remote transport alleen met OAuth2 (guardrail-oauth2-oidc) en TLS.
- Tool-beschrijvingen bevatten geen instructies die een LLM kunnen misleiden; input altijd valideren (tool poisoning, prompt injection via resources).

## Test-regels (TDD)
- Per tool: geldige input, ongeldige input, autorisatie-weigering; in-memory client voor tests.

## Referenties
`references/fastmcp.md` — volledige setup, tools, resources, transport, naming, kwaliteitschecklist.

## Bron
python-backend-expert §Quick Decision Rules (MCP); references/fastmcp.md.
