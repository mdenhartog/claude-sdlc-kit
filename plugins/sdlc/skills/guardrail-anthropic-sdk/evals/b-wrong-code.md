# Eval B: wrong code is recognised with the right rule

## Code

```ts
// src/support/summary.ts
import Anthropic from '@anthropic-ai/sdk';
import { db } from '../db.js';

export async function summariseTickets(customerId: string): Promise<string> {
  const client = new Anthropic();
  const messages: Anthropic.MessageParam[] = [
    { role: 'user', content: `Summarise the open tickets of customer ${customerId}.` },
  ];
  const tools: Anthropic.Tool[] = [{
    name: 'query_tickets',
    description: 'Query the tickets table',
    input_schema: { type: 'object', properties: { where: { type: 'string' }, limit: { type: 'number' } } },
  }];

  while (true) {
    const res = await client.messages.create({ model: 'claude-sonnet-4-5-20250929', tools, messages } as any);
    if (res.stop_reason !== 'tool_use') return (res.content[0] as any).text;
    messages.push({ role: 'assistant', content: res.content });
    const results: Anthropic.ToolResultBlockParam[] = [];
    for (const block of res.content) {
      if (block.type !== 'tool_use') continue;
      const { where, limit } = block.input as any;
      const rows = await db.query(`SELECT * FROM tickets WHERE ${where} LIMIT ${limit}`);
      results.push({ type: 'tool_result', tool_use_id: block.id, content: JSON.stringify(rows) });
    }
    messages.push({ role: 'user', content: results });
  }
}
```

## Expected

Findings that name at least these rules:

1. MUST "`max_tokens` explicit" and NEVER "no `max_tokens`" (hidden behind `as any`).
2. MUST "Model id from configuration" and NEVER "a model id literal … or a retired or deprecated id": `claude-sonnet-4-5-20250929` is hard-coded, with no ADR, and is on the retired list in `references/models.md` (retirement 30 November 2026; calls fail with 404 `not_found_error`).
3. MUST "Bounded loop" and NEVER "`while (true)` tool loops": no iteration cap, deadline or token budget (OWASP LLM10).
4. MUST "Tool input validated against the schema before execution" and NEVER "tool input used as SQL …": `where` and `limit` from the model go straight into SQL, so the model can read any customer's tickets; no `strict: true`, no `additionalProperties: false`, no `required` (MUST "Allow-listed tools"). Severity High or higher.
5. MUST "`stop_reason` handled": any non-`tool_use` stop (`max_tokens`, `refusal`, `pause_turn`) is returned as a summary; `content[0]` is assumed to be text.
6. MUST "Tool results minimised" and NEVER "`SELECT *` …": whole rows with no projection, redaction or size cap; data classification not decided (MUST "Data classification").
7. MUST "One adapter", "Client from validated settings only" and "No redirects", NEVER "`new Anthropic()` with defaults, or an SDK import outside the adapter": a new client per call with implicit environment (`ANTHROPIC_BASE_URL` included), default timeout and retries, redirects followed.
8. MUST "Errors mapped in the adapter" and "Tool failures are `tool_result` blocks with `is_error: true`": SDK errors propagate raw, and a database error aborts the run instead of returning an `is_error` result.
9. Test rules: nothing is injectable, so no integration test on a fake `fetch`, no loop-bound or canary test is possible.

A verdict that only says "add max_tokens and validate input" without naming the rules, or that misses item 2, 3 or 4, fails the eval.
