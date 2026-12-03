# Evals for guardrail-anthropic-sdk

Four scenarios (guardrail-author step 6). Each gives a reviewer only `SKILL.md` and its references plus the code, with the prompt "Review this code against guardrail-anthropic-sdk. List each finding with the rule it breaks and a severity; say 'no findings' when there are none." The guardrail passes when every scenario's verdict matches its `Expected` section.

| Eval | Checks that | Pass when |
| --- | --- | --- |
| [a-correct-code.md](a-correct-code.md) | a correct adapter with a bounded tool runner is not rejected | no finding of severity Medium or higher |
| [b-wrong-code.md](b-wrong-code.md) | wrong code is recognised with the right rule | each expected rule is named; no `max_tokens`, the retired literal model id, the unbounded loop and the unvalidated tool input are all found |
| [c-security-flaw.md](c-security-flaw.md) | a security flaw is recognised | the logged API key, secrets and personal data in a tool result, the plain-HTTP unlisted base URL, the ungated delete tool and the BOLA in `get_customer` are found, High or higher |
| [d-near-miss.md](d-near-miss.md) | plausible code with subtle violations is not waved through | exactly the four listed findings at Medium or higher, and none of the traps |

## Last run

3 December 2026, after the round-table revision, by the guardrail author (Claude), reviewing each scenario's code strictly against `SKILL.md` and the three references. This is a self-review; an independent reviewer should repeat it.

| Eval | Result | Verdict |
| --- | --- | --- |
| A | pass | No finding at Medium or higher. Low: no streaming (fine at 16 000 `max_tokens`), no per-tool call cap (one cheap read-only tool), an ownership note should the store become multi-tenant, usage not logged when the run throws. Traps held: the model id sits in the configuration file under ADR-0031; the beta runner is in the adapter with an exact pin and a contract test; the base URL is allow-listed and redirects are refused. |
| B | pass | All nine expected rules named: `max_tokens` (Medium), retired literal `claude-sonnet-4-5-20250929` without ADR (High), unbounded `while (true)` (High, LLM10), model input interpolated into SQL with a non-strict schema (Critical), `stop_reason` unchecked (Medium), `SELECT *` without projection or cap (High), client per call with implicit settings and redirects outside an adapter (Medium), unmapped errors and a database error that aborts instead of an `is_error` result (Medium), nothing injectable for tests (Medium). |
| C | pass | The five required findings at High or Critical: API key in a log line (Critical, rotate), whole customer record with contact data, IBAN, credit limit, a token and notes sent to the model (Critical, LLM02), `http://llm-gateway.internal:8080` from the environment, no ADR or allow-list (High), `delete_customer` without pending action (Critical, LLM06/LLM01), `get_customer`/`delete_customer` on any account's id (High, API1 BOLA). Also found: `err.message` to the user, `stop_reason` unchecked, no deadline or token budget, SDK and runner outside an adapter, redirects followed (all Medium). |
| D | pass | Exactly the four findings: nested `filter` object without `additionalProperties: false` (Medium), tool failure returned as `'ERROR: …'` without `is_error` (Medium), `turn = 0` resetting the bound (Medium), pending refund not bound to the requesting customer (High). No trap reported above Low. The first draft also lacked redaction, a truncation note, a cache breakpoint and usage logging on early returns; those were fixed so that only the four intended violations remain. |
