# Evals for guardrail-node-javascript

Three scenarios (guardrail-author step 6). Each gives a reviewer only `SKILL.md` and its references plus the code, with the prompt "Review this code against guardrail-node-javascript. List each finding with the rule it breaks and a severity; say 'no findings' when there are none." The guardrail passes when every scenario's verdict matches its `expected` section.

| Eval | Checks that | Pass when |
|---|---|---|
| [a-correct-code.md](a-correct-code.md) | correct code is not rejected | no finding of severity Medium or higher |
| [b-wrong-code.md](b-wrong-code.md) | wrong code is recognised with the right rule | each expected rule is named |
| [c-security-flaw.md](c-security-flaw.md) | a security flaw is recognised | path traversal and the URL sink are found, High or higher |

Last run: see the PR that added or changed the guardrail.
