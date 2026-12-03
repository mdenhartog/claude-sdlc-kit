# Models: choice, retirement and the nightly check

## Choice

The kit names no default model. The project chooses the model in an ADR (task, quality bar from evals, cost, data retention, platform) and sets the id in its configuration file (`src/settings/llm.js`, `app/settings.py` or the equivalent). Application code reads it from there; a model-id literal anywhere else is a finding (Semgrep rule `anthropic-model-literal`).

- Copy the id exactly as the [models overview](https://platform.claude.com/docs/en/about-claude/models/overview) lists it; never add a guessed date suffix. A wrong id returns 404 `not_found_error`, the same answer as a model the organisation cannot use.
- A model change is a migration: a new ADR or an ADR update, the evals (guardrail-llm) and the request-shape tests run against the new model, and the tables below are checked.

## Retired and deprecated ids

State 3 December 2026, Claude API (Amazon Bedrock and Vertex AI set their own schedules). Source: the `claude-api` skill bundled with Claude Code 2.1.334 (models table cached 3 November 2026) and the [model deprecations](https://platform.claude.com/docs/en/about-claude/model-deprecations) page. Review this list monthly and on every model change.

Retired: calls fail with 404 `not_found_error`.

| Model | Id | Retired |
| --- | --- | --- |
| Claude Sonnet 4.5 | `claude-sonnet-4-5-20250929`, alias `claude-sonnet-4-5` | scheduled 30 November 2026 |
| Claude Opus 4.1 | `claude-opus-4-1-20250805` | 5 August 2026 |
| Claude Sonnet 4 | `claude-sonnet-4-20250514` | 15 June 2026 |
| Claude Opus 4 | `claude-opus-4-20250514` | 15 June 2026 |
| Claude Haiku 3 | `claude-3-haiku-20240307` | 20 April 2026 |
| Claude Sonnet 3.7 | `claude-3-7-sonnet-20250219` | 19 February 2026 |
| Claude Haiku 3.5 | `claude-3-5-haiku-20241022` | 19 February 2026 |
| Claude Opus 3 | `claude-3-opus-20240229` | 5 January 2026 |
| Claude Sonnet 3.5 | `claude-3-5-sonnet-20241022`, `claude-3-5-sonnet-20240620` | 28 October 2025 |
| Claude Sonnet 3 | `claude-3-sonnet-20240229` | 21 July 2025 |
| Claude 2.1, 2.0 | `claude-2.1`, `claude-2.0` | 21 July 2025 |

Deprecated (retirement announced; not for new work):

| Model | Id | Retires |
| --- | --- | --- |
| Claude Mythos Preview | `claude-mythos-preview` | to be announced |

The project keeps the same ids as a fixture (`test/fixtures/retired-models.json` or `tests/fixtures/retired_models.py`) that the unit test and the nightly job read.

## Request parameters that differ

Checked against the same source; the ADR records which apply to the chosen model and API version.

| Parameter | Rule |
| --- | --- |
| `temperature`, `top_p`, `top_k` | on API version `2026-10-21` a Messages request that sends any of them returns 400 on every model; several current models already reject them on earlier versions |
| `thinking.budget_tokens` | removed (400) on the Opus 4.7 and later, Sonnet 5 and later, Haiku 5.5 and Fable models; use adaptive thinking and `output_config.effort` |
| `thinking: { type: 'disabled' }` | 400 on Claude Opus 5.5 and Claude Sonnet 5.5 |
| forced `tool_choice` (`any`, `tool`) | 400 on Claude Opus 5.5, Claude Sonnet 5.5, Fable 5.1 and 5.2; use `auto` with `strict: true` tools |
| assistant prefill | 400 on the 4.6 family and later |

The integration test asserts the request shape the ADR prescribes (for example "no `temperature`"), so a change of model or SDK that alters the shape fails a test, not production.

## Nightly model check (project job)

Runs on a schedule, not in pull requests, with a CI key in a workspace without production data:

1. Read the configured model id from the configuration file, exactly as production does.
2. Fail when the id is in the retired or deprecated fixture above.
3. Call `client.models.retrieve(id)` through the adapter; fail when the API answers 404 `not_found_error` (`NotFoundError`), or with any other error after the SDK's own retries.
4. On failure, open an issue that names the id and links this file; the fix is a model migration with an ADR.

```js
// scripts/check-model.js (nightly)
const { createClient } = require('../src/llm/claude');
const { loadSettings } = require('../src/settings');
const RETIRED = require('../test/fixtures/retired-models.json');

(async () => {
  const s = loadSettings().llm;
  if (RETIRED.includes(s.model)) throw new Error(`configured model ${s.model} is retired or deprecated`);
  await createClient(s).models.retrieve(s.model); // NotFoundError fails the job
})().catch((err) => { console.error(err.name, err.status ?? ''); process.exit(1); });
```

The same unit test runs in every pull request without the network: the configured id is not in the fixture.
