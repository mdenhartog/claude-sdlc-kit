"""A2A entry point (Agent2Agent protocol): other agents call this one. Served on port 9000 by AgentCore's helper."""

from __future__ import annotations

from typing import TYPE_CHECKING

from bedrock_agentcore.runtime import serve_a2a
from strands.multiagent.a2a.executor import StrandsA2AExecutor

from app.agent import build_agent

if TYPE_CHECKING:
    from app.settings import Settings


def create_executor(settings: Settings) -> StrandsA2AExecutor:
    """One agent per A2A context id, so callers never share a conversation."""
    return StrandsA2AExecutor(agent_factory=lambda context_id: build_agent(settings, context_id, "a2a-caller"))


def main(settings: Settings) -> None:
    """Serve the agent card at /.well-known/agent-card.json and the JSON-RPC endpoint at /."""
    serve_a2a(create_executor(settings), port=settings.port)
