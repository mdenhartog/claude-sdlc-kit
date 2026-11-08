---
name: guardrail-gmail
description: >
  Coding guardrail for the Gmail API v1 (Google Workspace): OAuth2 scopes, token storage,
  quota / retry, sensitive data handling, and Python integration patterns. Load when writing,
  reviewing or testing Gmail API code in a project whose CLAUDE.md lists guardrail-gmail as active.
---

# Guardrail: Gmail API

## Scope & versions
- Gmail API **v1** (REST), accessed via `google-api-python-client` ≥ 2.x + `google-auth` ≥ 2.x.
- Applies to: `backend/` and `agents/` layers. Combine with: `guardrail-oauth2-oidc`, `guardrail-python`, `guardrail-fastapi`, `guardrail-api-client`.

## MUST
- **Request minimum scopes**: prefer the narrowest scope that satisfies the use case — `gmail.readonly` for reading, `gmail.send` for sending, `gmail.modify` for label/thread changes. Never request `mail.google.com` (full access) unless unavoidable.
- **Store tokens encrypted**: access tokens live in memory only; refresh tokens are stored server-side in the database, encrypted at rest (AES-256-GCM or KMS). Never in cookies, localStorage, or logs.
- **Refresh transparently**: use `google.oauth2.credentials.Credentials` with `google.auth.transport.requests.Request()` for automatic refresh; never ask the user to re-authenticate for a valid refresh token.
- **Respect quota**: as of May 2026, the Gmail API has a per-minute per-user per-project quota. Use exponential backoff on HTTP 429 and 403 (`rateLimitExceeded`); `tenacity` or `google-api-core` retries.
- **Paginate all list calls**: always pass `pageToken` in a loop — never assume one page is the full result set.
- **Never log message content**: log only message IDs, thread IDs, and label names. Full message bodies and headers are confidential personal data.
- **Validate `From` before acting**: when the agent acts on an email (e.g. sends a reply), verify that the authenticated user's address matches the requested sender.

## NEVER
| Anti-pattern | Alternative |
|---|---|
| Requesting `https://mail.google.com/` scope | Use fine-grained scopes (`gmail.readonly`, `gmail.send`, `gmail.modify`) |
| Logging full message body or headers | Log only `messageId` / `threadId` |
| Storing refresh tokens in env vars or config files | Encrypt in the database; use a secret manager |
| Catching all exceptions with `pass` around API calls | Log the error type and retry with backoff |
| Fetching all messages without a filter | Always apply a `q=` query or `labelIds` filter |
| Sending emails without user confirmation | Always require explicit user action or approval gate |
| Parsing email HTML with `BeautifulSoup` for display | Sanitise with `bleach` before rendering |

## Security rules
- Tokens are credentials; treat as secrets — OWASP ASVS V2.10 (service authentication secrets).
- Refresh token compromise allows long-lived access; rotate on suspicious activity and provide a revoke-access flow — OWASP ASVS V2.10.3.
- Email bodies may contain malicious links or HTML; never render unsanitised content in the web UI — OWASP ASVS V5.3.3.
- Personal email data is confidential PII; apply data-minimisation: only retrieve fields needed for the task (use `fields` parameter in the API request).

## Test rules (TDD)
- Mock `googleapiclient.discovery.build` with `unittest.mock` or `pytest-mock`; never make real API calls in unit tests.
- Test scenarios (minimum): list messages with pagination (two pages), get message by ID, send message, apply label, quota exceeded → retries with backoff, expired token → auto-refresh, missing scope → raises `HttpError` 403.
- Integration test against a Gmail test account (sandbox) in CI with real tokens stored as CI secrets.

## Automatic check
- `deptry` / `pip-audit` for `google-api-python-client`, `google-auth` vulnerability scan.
- Semgrep rule: flag any log statement that references `payload.body`, `headers`, or `snippet` from a Gmail message object.
- Pre-commit: `bandit -r backend/` flags hardcoded credential strings.

## Source
- Gmail API v1 reference: https://developers.google.com/gmail/api/reference/rest — checked 2026-11-08
- Google OAuth2 scopes: https://developers.google.com/identity/protocols/oauth2/scopes#gmail
- OWASP ASVS v4.0, V2.10, V5.3.3
- google-api-python-client PyPI: https://pypi.org/project/google-api-python-client/
