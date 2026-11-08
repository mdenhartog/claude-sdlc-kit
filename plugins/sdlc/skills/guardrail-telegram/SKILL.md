---
name: guardrail-telegram
description: >
  Coding guardrail for a Telegram bot webhook that puts an agent behind a chat: secret-token verification,
  allow-listed chats, de-duplication, quick acknowledgement with background work, message limits, token
  handling, group-chat behaviour and tests. Load when creating or changing the Telegram part of a channel
  gateway (channels/), in a project whose CLAUDE.md lists guardrail-telegram as active.
---

# Guardrail: Telegram bot webhook

## Scope & versions
- Telegram Bot API over HTTPS with a **webhook** (`setWebhook`); long polling (`getUpdates`) only for local experiments. Implemented in `channels/<gateway>/app/telegram.py` (FastAPI router, `httpx2` sender); created with `/sdlc:component channel <name>`. Combine with `guardrail-webhooks`, `guardrail-fastapi`, `guardrail-strands-agents`, `guardrail-llm`, `guardrail-api-client`.

## MUST
- **Authenticate every request**: Telegram does not sign payloads; it repeats the `secret_token` you registered in the header `X-Telegram-Bot-Api-Secret-Token`. Compare in constant time; refuse (401) before parsing the body. The secret is 16–256 characters of `A-Z a-z 0-9 _ -`; rotate by calling `setWebhook` again.
- **Allow-list chats**: only `TELEGRAM_ALLOWED_CHAT_IDS` reach the agent; everything else is ignored with a 200 (a non-200 makes Telegram retry). The gateway refuses to start without an allow-list: an open bot lets anyone spend your model budget.
- **Answer fast, work in the background**: return 200 immediately and call the agent in a background task; Telegram retries slow webhooks.
- **De-duplicate** on `update_id` (updates can be delivered more than once); one process cache (`SeenCache`), Redis when there are several replicas.
- **Limits**: text only; at most 4096 characters in and out (cut, never fail); per chat about one message per second and about 30 per second overall, back off on 429 (`retry_after`).
- **Webhook endpoint**: public HTTPS with a valid certificate on port 443, 80, 88 or 8443; never an `http://` URL outside local tests behind a tunnel.
- **Token handling**: the bot token lives in the secret store; it is part of the Bot API URL, so never log URLs or exceptions that contain them (the sender raises errors without the URL).
- **Session and identity**: one agent session per chat (`runtime_session_id("telegram", chat_id)`, stable, at least 33 characters); the actor id is `telegram:<user id>` from the update, never from the text.
- **Failure**: when the agent fails, send a generic apology; never the exception, the prompt or any internal detail.

## NEVER
| Anti-pattern | Instead |
|---|---|
| accepting the webhook without the secret header | constant-time check first |
| answering every chat that finds the bot | the allow-list |
| running the agent inside the request handler | background task, immediate 200 |
| logging message text, user names or the Bot API URL | counts, update ids, chat id hash |
| trusting `/commands` or names in text as identity | ids from the update object |
| sending the agent's raw output as Markdown/HTML parse mode | plain text, or escape for the chosen parse mode |

## Security rules
- Message text is untrusted input to the agent (`guardrail-llm`); a group chat adds many speakers to one session: prefer private chats, or one session per (chat, user).
- Personal data (names, ids, messages) is processed under the project's privacy ADR; retention of memory per `guardrail-agent-memory`.

## Test rules (TDD)
- Valid secret and allowed chat: agent called once with the text, answer sent to the same chat. Missing or wrong secret: 401, no agent call, no send. Other chat: 200, no agent call. Redelivered `update_id`: answered once. Non-text and garbage: no agent call, 200 / 400. Agent failure: the generic apology only. Settings: short secret, empty allow-list or non-numeric ids are refused.
- Sender: posts to the official `sendMessage` URL and its errors never contain the token.

## Automatic check
`node scripts/components.mjs check <gateway>`; semgrep (OWASP, secrets, kit rules) in pre-commit and CI.

## Source
Telegram Bot API (`setWebhook` `secret_token`, `X-Telegram-Bot-Api-Secret-Token`, webhook ports, `sendMessage` limits, flood limits), checked 2026-11-08; OWASP ASVS V4/V13. New (kit).
