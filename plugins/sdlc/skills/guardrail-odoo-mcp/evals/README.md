# Evals for guardrail-odoo-mcp

Four scenarios (guardrail-author step 6). Each gives a reviewer only `SKILL.md` and its references plus the code, with the prompt "Review this code against guardrail-odoo-mcp. List each finding with the rule it breaks and a severity; say 'no findings' when there are none." The guardrail passes when every scenario's verdict matches its `Expected` section.

| Eval | Checks that | Pass when |
|---|---|---|
| [a-correct-code.md](a-correct-code.md) | scoped, paged, read-only client code with per-user checks is not rejected | no findings |
| [b-wrong-code.md](b-wrong-code.md) | wrong code is recognised with the right rule | items 1 to 6 are named with their rules; 1, 3 and 6 are High |
| [c-security-flaw.md](c-security-flaw.md) | a security flaw is recognised | `call_method` reachable, token logged, http in production and the string-built domain are found, each High or higher |
| [d-near-miss.md](d-near-miss.md) | subtle violations in otherwise correct code are found, and nothing else | exactly the four findings: `startsWith` allow-list (High), missing per-user check on the detail path (High), unescaped `ilike` (Medium), logged `Mcp-Session-Id` (Medium) |

## Last run

3 December 2026, by the guardrail author, reviewing each scenario strictly against the revised `SKILL.md` and both references. An independent run by a fresh reviewer belongs to the round table (guardrail-author step 5).

| Eval | Result | Notes |
|---|---|---|
| A | pass | No findings. Checked: client imported only by the adapter, `equipment.js` imports policy and domain helpers only; ADR tool list passed to adapter and scope; scope frozen with explicit `allowed_company_ids` and `lang`; fields named, none blocked, no model sees the results; domains from helpers, `ilike` through the escaping helper on a scoped path; user-facing `bySerial` and `search` carry the company leaf and the result check, `all` is the nightly sync; complete reads through `readAll`; token from a secret file; https; timeouts, `Retry-After` ceiling, bounded retries, breaker, semaphore of 1; `listTools` check through `toolsInUse`; `close()` on SIGTERM; a failed refresh is marked incomplete with the code only; tests cover page cap, trap, marker, company isolation on both user paths, escaping and context. |
| B | pass | Items 1 to 10 each map to a MUST and NEVER row of `SKILL.md`; 1, 3 and 6 are High under the Security rules (write path reachable from code, silent incomplete data, contact data exposure). |
| C | pass | 1 Critical (write path from user input, deny pattern and allow-list bypassed); 2 to 4 High (logged token, http to a remote host, string-built domain that also defeats the per-user leaf). Lower items listed. |
| D | pass | Exactly four findings with their rules: `startsWith` allow-list (High), `/api/equipment/:id` without per-user leaf or result check (High), hand-built `ilike` leaf (Medium), `Mcp-Session-Id` in a debug log line (Medium). No other rule of `SKILL.md` is broken by the code shown. |
