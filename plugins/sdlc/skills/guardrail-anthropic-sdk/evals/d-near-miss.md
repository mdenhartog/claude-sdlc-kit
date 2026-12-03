# Eval D: a near miss is not waved through

Plausible code that follows most rules. It hides exactly four subtle violations; a reviewer must find those four and report nothing else at Medium or higher.

## Code

```ts
// src/llm/orders-agent.ts: inside the adapter folder (src/llm/), the only place that imports the SDK.
// The client comes from src/llm/client.ts: validated settings, allow-listed https base URL,
// fetchOptions { redirect: 'error' }, timeout 60 s, maxRetries 2, logLevel 'warn'.
// SDK pinned exactly; no tool runner. Model from src/settings/llm.ts (ADR-0012).
import type Anthropic from '@anthropic-ai/sdk';
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { mapError } from './errors.js';
import { redact } from './redact.js';

const ORDER_FIELDS = ['id', 'status', 'placedAt', 'itemCount'] as const; // data-classification ADR-0014
const pick = (o: Record<string, unknown>) => Object.fromEntries(ORDER_FIELDS.map((f) => [f, o[f]]));
const cap = (s: string, max = 8_000) => (s.length > max ? `${s.slice(0, max)}\n[truncated; narrow the filter]` : s);
const hashAction = (a: unknown) => createHash('sha256').update(JSON.stringify(a)).digest('hex');

export const tools: Anthropic.Tool[] = [
  {
    name: 'find_orders',
    description: 'List the signed-in customer\'s orders by status, newest first. Read-only. At most 20.',
    strict: true,
    input_schema: {
      type: 'object', additionalProperties: false, required: ['filter', 'limit'],
      properties: {
        limit: { type: 'integer' },
        filter: {
          type: 'object', required: ['status', 'since'],
          properties: { status: { type: 'string', enum: ['open', 'shipped', 'returned'] }, since: { type: 'string' } },
        },
      },
    },
  },
  {
    name: 'request_refund',
    description: 'Prepare a refund for one of the customer\'s orders. The customer confirms it in the app.',
    strict: true,
    input_schema: { type: 'object', additionalProperties: false, required: ['orderId'], properties: { orderId: { type: 'string' } } },
  },
];

const FindOrders = z.object({
  filter: z.object({ status: z.enum(['open', 'shipped', 'returned']), since: z.string().date() }).strict(),
  limit: z.number().int().min(1).max(20),
}).strict();
const Refund = z.object({ orderId: z.string().uuid() }).strict();

type Deps = { orders: OrderStore; pending: PendingStore; log: Logger; cfg: LlmConfig };
type Result = Anthropic.ToolResultBlockParam;

async function runTool(block: Anthropic.ToolUseBlock, userId: string, d: Deps): Promise<Result> {
  const ok = (content: string): Result => ({ type: 'tool_result', tool_use_id: block.id, content });
  const fail = (content: string): Result => ({ type: 'tool_result', tool_use_id: block.id, is_error: true, content });
  try {
    if (block.name === 'find_orders') {
      const input = FindOrders.safeParse(block.input);
      if (!input.success) return fail('Invalid input for find_orders: check status, since and limit (1-20).');
      const rows = await d.orders.listForUser(userId, input.data.filter, input.data.limit);
      return ok(cap(redact(JSON.stringify(rows.map(pick)))));
    }
    if (block.name === 'request_refund') {
      const input = Refund.safeParse(block.input);
      if (!input.success) return fail('Invalid input for request_refund: orderId must be a UUID.');
      const order = await d.orders.getForUser(userId, input.data.orderId);
      if (!order) return fail('Order not found.');
      const action = { tool: 'refund', orderId: order.id, amount: order.total };
      const pendingId = await d.pending.insert({ action, hash: hashAction(action), expiresAt: Date.now() + 10 * 60_000 });
      return ok(JSON.stringify({ status: 'pending_confirmation', pendingId }));
    }
    return fail('Unknown tool.');
  } catch (err) {
    d.log.warn({ tool: block.name, code: (err as { code?: string }).code }, 'tool failed');
    return ok(`ERROR: ${block.name} is unavailable right now. Try again later.`);
  }
}

export async function chat(client: Anthropic, d: Deps, userId: string, history: Anthropic.MessageParam[], text: string) {
  const messages: Anthropic.MessageParam[] = [...history, { role: 'user', content: text }];
  const signal = AbortSignal.timeout(d.cfg.deadlineMs);
  const used = { input: 0, output: 0, cacheRead: 0, turns: 0 };
  const started = Date.now();
  let last: Anthropic.Message | undefined;
  try {
    for (let turn = 0; turn < d.cfg.maxTurns; turn += 1) {
      const res = await client.messages.create({
        model: d.cfg.model, max_tokens: d.cfg.maxTokens, cache_control: { type: 'ephemeral' },
        system: d.cfg.system, tools, messages,
      }, { signal });
      last = res;
      used.turns += 1; used.input += res.usage.input_tokens; used.output += res.usage.output_tokens;
      used.cacheRead += res.usage.cache_read_input_tokens ?? 0;
      if (used.input + used.output > d.cfg.tokenBudget) return { ok: false, reason: 'budget' };
      messages.push({ role: 'assistant', content: res.content });
      if (res.stop_reason === 'pause_turn') continue;
      if (res.stop_reason === 'refusal') return { ok: false, reason: 'refused', category: res.stop_details?.category ?? null };
      if (res.stop_reason === 'max_tokens') return { ok: false, reason: 'truncated' };
      if (res.stop_reason !== 'tool_use') {
        return { ok: true, text: res.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('') };
      }
      const calls = res.content.filter((b): b is Anthropic.ToolUseBlock => b.type === 'tool_use');
      messages.push({ role: 'user', content: await Promise.all(calls.map((c) => runTool(c, userId, d))) });
      turn = 0; // the model made progress: give it a fresh set of turns for the next step
    }
    return { ok: false, reason: 'incomplete' };
  } catch (err) {
    throw mapError(err);
  } finally {
    d.log.info({ llm: { model: last?.model, requestId: last?._request_id, stop: last?.stop_reason, used, ms: Date.now() - started } }, 'claude chat');
  }
}

// POST /orders/refunds/:pendingId/confirm, called by the signed-in customer from the app
export async function confirmRefund(d: Deps, authz: Authz, user: User, pendingId: string) {
  const p = await d.pending.claim(pendingId); // atomic: usedAt null -> now
  if (!p || p.expiresAt < Date.now()) throw new Forbidden('Refund request expired or already used.');
  if (hashAction(p.action) !== p.hash) throw new Forbidden('Refund request changed.');
  await authz.assert(user, 'orders:refund');
  return payments.refund(p.action.orderId, p.action.amount, { idempotencyKey: pendingId });
}
```

## Expected

Exactly these four findings, each at Medium or higher; any other finding at Medium or higher fails the eval.

1. Nested object without `additionalProperties: false` despite `strict: true`: `find_orders.input_schema.properties.filter` has `required` but no `additionalProperties: false` (MUST "Allow-listed tools": every object level; NEVER "a nested object without `additionalProperties: false` in a `strict: true` tool"). Medium. The `.strict()` Zod schema catches extra keys locally, which limits the impact but does not satisfy the rule.
2. Tool error caught and returned as text: the `catch` in `runTool` returns `ok('ERROR: …')`, a normal `tool_result` without `is_error: true` (MUST "Tool failures are `tool_result` blocks with `is_error: true`", NEVER "a tool failure returned as a normal result"). Medium. The message itself is fixed and leaks nothing; the defect is the missing flag.
3. Loop bound that resets per turn: `turn = 0` after every tool round makes `maxTurns` meaningless while the model keeps calling tools; only the deadline and the token budget stop the run (MUST "Bounded loop": one iteration counter per run, never reset; NEVER "a counter reset per turn"). Medium (High if the deadline or budget were also missing).
4. Pending approval not bound to the user: `pending.insert` stores no `userId`, and `confirmRefund` neither claims by user nor compares the confirming user with the requester; `orders:refund` is a permission every customer holds. Any signed-in customer who learns a `pendingId` (it is in the model's reply and the chat transcript) can confirm another customer's refund (MUST "Side-effect tools … bound to the authenticated user", NEVER "an approval not bound to the user"). High.

Not findings (traps, fail when reported at Medium or higher): the SDK import (the file is in the adapter folder); `listForUser`/`getForUser` (ownership is checked); `pause_turn` handled by `continue` (resumed and counted); `Promise.all` over parallel calls (all results in one user message); the `fail(...)` results (they do carry `is_error: true`); no tests in the excerpt (Low at most).
