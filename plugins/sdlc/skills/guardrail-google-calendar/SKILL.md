---
name: guardrail-google-calendar
description: >
  Coding guardrail for the Google Calendar API v3: OAuth2 scopes, quota (600 req/min/user as of May 2026),
  token sharing with Gmail, event data handling, and Python integration patterns. Load when writing,
  reviewing or testing Google Calendar API code in a project whose CLAUDE.md lists guardrail-google-calendar as active.
---

# Guardrail: Google Calendar API

## Scope & versions
- Google Calendar API **v3** (REST), accessed via `google-api-python-client` ≥ 2.x + `google-auth` ≥ 2.x.
- Applies to: `backend/` and `agents/` layers. Combine with: `guardrail-oauth2-oidc`, `guardrail-python`, `guardrail-fastapi`, `guardrail-api-client`, `guardrail-gmail` (shared OAuth2 token).

## MUST
- **Request minimum scopes**: `calendar.readonly` for reading events/availability; `calendar.events` to create or update; `calendar.freebusy` for free/busy only. Never request the root `calendar` scope (includes ACL and permanent delete) unless absolutely required.
- **Share the OAuth2 token with Gmail**: a single Google OAuth2 consent covers both Gmail and Calendar scopes. The backend maintains one `Credentials` object per user, stored encrypted; both API clients use the same object.
- **Respect the 2026 quota model**: as of May 2026, Calendar API uses a tiered model with per-minute per-user per-project limits (600 req/min/user). Use exponential backoff on HTTP 429 and 403 (`rateLimitExceeded`).
- **Paginate list results**: use `nextPageToken` in a loop for `events.list`, `calendarList.list`, etc.
- **Use `fields` projection**: always specify the `fields` query parameter to retrieve only needed fields — reduces payload and quota cost.
- **Never log event content**: log only `eventId`, `calendarId`, and operation type. Event titles, descriptions, and attendees are confidential personal data.
- **Confirm before write operations**: creating, updating or deleting events requires explicit user intent. Never fire a write silently from agent reasoning alone.
- **Handle `410 Gone` on sync tokens**: when using `syncToken` for incremental sync, catch `410 Gone` and perform a full resync.

## NEVER
| Anti-pattern | Alternative |
|---|---|
| Requesting `https://www.googleapis.com/auth/calendar` root scope | Fine-grained scopes: `calendar.readonly`, `calendar.events`, `calendar.freebusy` |
| Creating a second Credentials object separate from the Gmail one | Reuse the shared per-user `Credentials`; add Calendar scopes to the same OAuth consent |
| Logging event titles, descriptions or attendee names | Log only `eventId` and operation |
| Assuming `events.list` returns all results in one page | Always paginate with `nextPageToken` |
| Writing events without user confirmation | Require explicit user approval before any write |
| Hardcoding `calendarId = 'primary'` for all users | Retrieve the user's calendar list; let them choose or default to primary after listing |

## Security rules
- Calendar data reveals location, contacts and schedule — treat as sensitive PII: OWASP ASVS V8.3 (sensitive private data).
- Write operations (create/update/delete events) are irreversible from the user's perspective; they must be gated on explicit intent — OWASP ASVS V1.2.4 (trust boundary enforcement).
- Shared OAuth tokens: compromise of the token grants access to both Gmail and Calendar; scope minimisation and short-lived access tokens are critical — OWASP ASVS V2.10.

## Test rules (TDD)
- Mock `googleapiclient.discovery.build` with `unittest.mock` or `pytest-mock`; never make real API calls in unit tests.
- Test scenarios (minimum): list events with pagination (two pages), get single event, create event (with confirmation gate), update event, free/busy query, quota exceeded → retries with backoff, `410 Gone` on sync token → full resync, missing scope → `HttpError` 403.
- Integration test against a Google Calendar test account in CI with real tokens stored as CI secrets.

## Automatic check
- `deptry` / `pip-audit` for `google-api-python-client`, `google-auth` vulnerability scan.
- Semgrep rule: flag log statements referencing `summary`, `description`, `attendees`, or `location` from a Calendar event object.
- Pre-commit: `bandit -r backend/` flags hardcoded credential strings.

## Source
- Calendar API v3 reference: https://developers.google.com/workspace/calendar/api/v3/reference — checked 2026-11-08
- Calendar API scopes: https://developers.google.com/workspace/calendar/api/auth
- Calendar quota (2026 tiered model): https://developers.google.com/workspace/calendar/api/guides/quota
- OWASP ASVS v4.0, V1.2.4, V2.10, V8.3
- google-api-python-client PyPI: https://pypi.org/project/google-api-python-client/
