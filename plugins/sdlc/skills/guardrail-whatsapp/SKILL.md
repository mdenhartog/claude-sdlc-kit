---
name: guardrail-whatsapp
description: >
  Coding guardrail for a WhatsApp Cloud API (Meta) webhook that puts an agent behind a phone number:
  verify-token handshake, HMAC-SHA256 signature over the raw body, allow-listed numbers, de-duplication,
  quick acknowledgement, the customer-service window and templates, Graph API version, token handling and
  tests. Load when creating or changing the WhatsApp part of a channel gateway (channels/), in a project
  whose CLAUDE.md lists guardrail-whatsapp as active.
---

# Guardrail: WhatsApp Cloud API webhook

## Scope & versions
- WhatsApp Business Platform **Cloud API** via the Graph API (`https://graph.facebook.com/<version>/<phone-number-id>/messages`); the version is configuration (`WHATSAPP_API_VERSION`, default in the template) and is re-checked at every upgrade (`stack.json` `watch`). Implemented in `channels/<gateway>/app/whatsapp.py`. Combine with `guardrail-webhooks`, `guardrail-fastapi`, `guardrail-strands-agents`, `guardrail-llm`.

## MUST
- **Handshake (GET)**: answer `hub.challenge` as plain text only when `hub.mode == subscribe` and `hub.verify_token` equals your verify token (constant-time compare, 16+ characters); otherwise 403. The handshake carries no signature.
- **Verify every event (POST)**: `X-Hub-Signature-256: sha256=<hex>` is the HMAC-SHA256 of the **raw request bytes** with the Meta **app secret**. Read the raw body first, compute, compare in constant time, answer 401 on mismatch, and only then parse JSON. Re-serialised JSON never verifies.
- **Allow-list numbers**: only `WHATSAPP_ALLOWED_NUMBERS` reach the agent (digits, no `+`); others are ignored with a 200. The gateway refuses to start without an allow-list.
- **Acknowledge fast**: return 200 immediately and call the agent in a background task; Meta retries failed deliveries. **De-duplicate** on the message `id` (`wamid...`).
- **Only text** messages reach the agent; media, locations and other types are ignored or handled by a separate reviewed feature (files are scanned and size-limited before use).
- **Outbound rules**: free-form replies are allowed inside the 24-hour customer-service window after the user's last message; outside it only approved **template messages** (a separate, reviewed feature). Keep replies within 4096 characters. Respect opt-in: only people who contacted the number or opted in.
- **Tokens**: the access token (system-user token) and the app secret live in the secret store, are sent in headers only and never logged; rotate them on a schedule and on suspicion.
- **Session and identity**: one session per number (`runtime_session_id("whatsapp", number)`); actor id `whatsapp:<number>` from the event, never from the text.
- **Failure**: a generic apology to the user; details only in logs without content.

## NEVER
| Anti-pattern | Instead |
|---|---|
| skipping the signature "because it is a test" | a test signature helper that signs the raw bytes |
| verifying the signature over parsed or re-encoded JSON | the raw body |
| replying outside the 24-hour window with free text | a template message |
| answering any number that messages the line | the allow-list |
| logging phone numbers, message text or tokens | hashed ids and counts |
| hard-coding the Graph API version in several places | one setting |

## Security rules
- Phone numbers and messages are personal data: lawful basis, retention and deletion in the privacy ADR (`guardrail-agent-memory`); do not forward them to third parties without an ADR. Message text is untrusted input to the agent (`guardrail-llm`).
- Quality and rate limits of the number are monitored; a spike of blocks is a signal (`production-signals`).

## Test rules (TDD)
- Handshake: correct token echoes the challenge; wrong token, wrong mode: 403. POST: valid signature answered; missing, wrong or other-body signature: 401 with no agent call; a signature computed over reformatted JSON: 401. Non-allow-listed number and non-text: ignored. Redelivery: answered once. Malformed signed payload: 400. Settings: partly configured channel, short verify token, empty allow-list refused.
- Sender: posts to the Graph URL with a bearer header and the `messaging_product: whatsapp` body.

## Automatic check
`node scripts/components.mjs check <gateway>`.

## Source
Meta WhatsApp Cloud API documentation (webhooks: verification request, `X-Hub-Signature-256`, messages payload, customer-service window, templates), checked 2026-11-08; OWASP ASVS V4/V13. New (kit).
