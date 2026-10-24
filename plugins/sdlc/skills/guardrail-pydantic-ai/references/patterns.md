# guardrail-pydantic-ai — patterns

> Carried over from the Ignite expert skills (see MAPPING.md in the kit root).

## Pydantic-AI Agent

```python
# app/agents/summarise_agent.py
"""Summarisation agent using Pydantic-AI."""
import logging
from dataclasses import dataclass

from pydantic import BaseModel, Field
from pydantic_ai import Agent
from pydantic_ai.models.anthropic import AnthropicModel

from langfuse.decorators import langfuse_context, observe

logger = logging.getLogger(__name__)


class SummaryResult(BaseModel):
    """Structured summary output."""

    summary: str = Field(description="Concise summary text")
    key_points: list[str] = Field(description="Extracted key points")
    confidence: float = Field(ge=0.0, le=1.0, description="Model confidence score")


@dataclass
class AgentDeps:
    """Runtime dependencies for the summarise agent."""

    user_id: str
    language: str = "nl"


summarise_agent = Agent(
    model=AnthropicModel("claude-sonnet-4-20250514"),
    result_type=SummaryResult,
    deps_type=AgentDeps,
    system_prompt=(
        "You are a professional summariser. "
        "Return structured summaries with key points."
    ),
)


@observe(name="summarise_agent.run")
async def run_summarise_agent(text: str, deps: AgentDeps) -> SummaryResult:
    """Run the summarisation agent.

    Args:
        text: Input text to summarise.
        deps: Runtime dependencies (user context).

    Returns:
        Structured summary with key points and confidence.
    """
    langfuse_context.update_current_observation(
        input={"text_length": len(text), "user_id": deps.user_id},
        metadata={"agent": "summarise_agent"},
    )
    logger.info("agent.run.start", extra={"user_id": deps.user_id})

    result = await summarise_agent.run(text, deps=deps)

    langfuse_context.update_current_observation(
        output={"summary_length": len(result.data.summary)},
    )
    logger.info("agent.run.complete", extra={"user_id": deps.user_id})
    return result.data
```

---
