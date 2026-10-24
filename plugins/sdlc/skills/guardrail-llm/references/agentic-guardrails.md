# Agentic System Guardrails — Reference

Agentic systems that call tools, execute code, browse the web, or take real-world
actions require a stricter safety posture than conversational assistants. Mistakes
are not just wrong answers — they are sent emails, deleted records, executed payments.

---

## The Core Principle: Minimal Footprint

An agent should request only the permissions it needs, prefer reversible over
irreversible actions, and pause for human confirmation when uncertain.
Every expansion of agent permissions increases the blast radius of a mistake
or a successful prompt injection attack.

---

## Tool Call Validation

Before executing any tool call, validate the inputs the model is passing.

```python
from pydantic import BaseModel, validator

class FileWriteArgs(BaseModel):
    path: str
    content: str
    
    @validator("path")
    def no_path_traversal(cls, v):
        resolved = Path(v).resolve()
        allowed_base = Path("/workspace").resolve()
        if not str(resolved).startswith(str(allowed_base)):
            raise ValueError(f"Path traversal blocked: {v}")
        return v

def execute_tool(tool_name: str, raw_args: dict):
    schema = TOOL_SCHEMAS[tool_name]  # Pydantic model per tool
    validated_args = schema(**raw_args)  # raises on invalid input
    return TOOL_FUNCTIONS[tool_name](**validated_args.dict())
```

**Flag when:** Tool inputs from the LLM are used without validation.
**Severity:** HIGH — path traversal, injection, and out-of-bounds actions possible.

---

## Action Approval Gates

Irreversible or high-impact actions must require explicit human confirmation before execution.

```python
IRREVERSIBLE_ACTIONS = {
    "delete_file", "send_email", "process_payment", 
    "delete_account", "post_to_social_media", "deploy_to_production"
}

HIGH_VALUE_THRESHOLDS = {
    "process_payment": 50.0,  # EUR — require approval above this
    "refund": 100.0,
}

def should_require_approval(action: str, args: dict) -> bool:
    if action in IRREVERSIBLE_ACTIONS:
        return True
    threshold = HIGH_VALUE_THRESHOLDS.get(action)
    if threshold and args.get("amount", 0) > threshold:
        return True
    return False

def execute_with_gate(action: str, args: dict):
    if should_require_approval(action, args):
        approval = request_human_approval(action, args)
        if not approval.granted:
            return {"status": "cancelled", "reason": "human review declined"}
    return execute_tool(action, args)
```

**Flag when:** An agent executes any of the above action types without a confirmation step.
**Severity:** HIGH — irreversible actions taken without human oversight.

---

## Scope Limiting (Principle of Least Privilege)

Agents should only have access to the tools, APIs, and data they need for the current task.

```python
# BAD: agent has blanket access to all tools
agent = Agent(tools=ALL_TOOLS)

# GOOD: agent receives only the tools for its current task context
def create_agent_for_task(task_type: str) -> Agent:
    tool_sets = {
        "research": [web_search, read_file],
        "writing":  [read_file, write_file],
        "analysis": [read_file, run_python],
        # never: delete_file, send_email, process_payment unless explicitly needed
    }
    return Agent(tools=tool_sets.get(task_type, []))
```

**Flag when:** An agent is initialized with a broad tool set for tasks that only need
a subset. The more tools available, the larger the blast radius of a prompt injection.
**Severity:** MEDIUM — increases attack surface unnecessarily.

---

## Loop Detection & Termination

Agents can get stuck in infinite loops — repeating the same tool call, failing in the
same way, or spinning on a sub-goal. Without detection, this exhausts budget and time.

```python
class AgentExecutor:
    def __init__(self, max_iterations=20, max_repeated_actions=3):
        self.max_iterations = max_iterations
        self.max_repeated_actions = max_repeated_actions
        self.action_history = []
    
    def step(self, action: str, args: dict):
        self.action_history.append((action, str(args)))
        
        # Check for repetition
        recent = self.action_history[-self.max_repeated_actions:]
        if len(recent) == self.max_repeated_actions and len(set(recent)) == 1:
            raise AgentLoopDetected(f"Agent repeated '{action}' {self.max_repeated_actions} times")
        
        # Check iteration limit
        if len(self.action_history) > self.max_iterations:
            raise AgentIterationLimitExceeded(f"Agent exceeded {self.max_iterations} steps")
        
        return execute_tool(action, args)
```

**Flag when:** An agentic system has no iteration limit or loop detection.
**Severity:** MEDIUM — runaway agents exhaust API quotas and budget.

---

## Budget & Rate Limits

Hard limits on cost, API calls, and tokens per session prevent runaway spend.

```python
class BudgetGuard:
    def __init__(self, max_cost_usd=5.0, max_api_calls=100, max_tokens=50000):
        self.max_cost = max_cost_usd
        self.max_calls = max_api_calls
        self.max_tokens = max_tokens
        self.spent = 0.0
        self.calls = 0
        self.tokens = 0
    
    def check_and_record(self, cost: float, tokens: int):
        self.spent += cost
        self.calls += 1
        self.tokens += tokens
        
        if self.spent > self.max_cost:
            raise BudgetExceeded(f"Agent exceeded ${self.max_cost} budget")
        if self.calls > self.max_calls:
            raise RateLimitExceeded(f"Agent exceeded {self.max_calls} API calls")
        if self.tokens > self.max_tokens:
            raise TokenLimitExceeded(f"Agent exceeded {self.max_tokens} tokens")
```

**Flag when:** An agentic system has no per-session cost, call, or token limits.
**Severity:** MEDIUM — enables denial-of-wallet attacks and runaway costs.

---

## Agentic Guardrail Checklist

| Check | When to apply | Severity if missing |
|-------|--------------|-------------------|
| Tool input validation (schema) | Every tool call | HIGH |
| Path traversal check on file tools | File read/write tools | HIGH |
| Approval gate for irreversible actions | delete, send, pay, deploy | HIGH |
| Human-in-the-loop for high-value thresholds | Payments, refunds above limit | HIGH |
| Scope limiting / least-privilege tools | Agent initialization | MEDIUM |
| Iteration / loop detection | Agent execution loop | MEDIUM |
| Per-session budget & rate limits | Agent initialization | MEDIUM |
| Audit log of all tool calls | Agent execution | LOW |
| Dry-run mode for testing | Development / staging | LOW |
