# guardrail-react — security

> Carried over from the Ignite expert skills (see MAPPING.md in the kit root).

## 1. XSS Prevention

### Rule: Never use `dangerouslySetInnerHTML` without sanitisation

```tsx
// ❌ Never
<div dangerouslySetInnerHTML={{ __html: userContent }} />

// ✅ Always sanitise first with DOMPurify
import DOMPurify from 'dompurify';

const clean = DOMPurify.sanitize(userContent, { ALLOWED_TAGS: ['b', 'i', 'em', 'strong'] });
<div dangerouslySetInnerHTML={{ __html: clean }} />
```

### Rule: Never construct URLs from user input without encoding

```ts
// ❌ Never
const url = `/search?q=${userQuery}`;

// ✅ Always encode
const url = `/search?q=${encodeURIComponent(userQuery)}`;
```

### Rule: Validate redirect targets against an allowlist

```ts
// src/utils/navigation.ts
const ALLOWED_PATHS = ['/dashboard', '/users', '/calendar'];

export function safeRedirect(redirectTo: string | null, fallback: string): string {
  if (!redirectTo) return fallback;
  // Must start with / and not contain protocol (prevents open redirect)
  const isRelative = redirectTo.startsWith('/') && !redirectTo.startsWith('//');
  const isAllowed = ALLOWED_PATHS.some((p) => redirectTo.startsWith(p));
  return isRelative && isAllowed ? redirectTo : fallback;
}

// Usage in login success handler:
const destination = safeRedirect(location.state?.from?.pathname, PATHS.DASHBOARD);
navigate(destination, { replace: true });
```

---

## 2. CSRF Protection

### Rule: Inject CSRF token in every mutating request

The Axios client (see `references/patterns.md` → API Client) reads the `csrftoken` cookie and injects it as `X-CSRFToken` header on every request via a request interceptor.

Key points:
- Cookie must be `SameSite=Lax` or `SameSite=Strict` (set server-side)
- Never read CSRF token from `localStorage` — cookies only
- For double-submit cookie pattern: `X-CSRFToken` header value must match cookie value

---

## 3. Token Storage

### Rule: Access token in memory only; refresh token in `httpOnly` cookie

```ts
// src/context/AuthContext.tsx
// Access token: held only in React state — never written to localStorage or sessionStorage
const [accessToken, setAccessToken] = useState<string | null>(null);

// The refresh token is NOT in JavaScript at all.
// It is stored server-side in an httpOnly, Secure, SameSite=Strict cookie.
// It is sent automatically by the browser on calls to /auth/refresh.
```

Why:
- `localStorage` / `sessionStorage` are accessible by any JS on the page → XSS steals tokens
- `httpOnly` cookies are invisible to JavaScript → XSS cannot read them
- Axios interceptor (see patterns.md) handles transparent refresh on 401

### Rule: Never log tokens

```ts
// ❌ Never
console.log('token:', accessToken);

// ✅ Log only metadata
if (import.meta.env.DEV) console.debug('[auth] token refreshed');
```

---

## 7. Input Sanitisation Checklist

Before rendering any user-generated or API-sourced content:

| Data type | Rule |
|-----------|------|
| Plain text | Always render as text node (JSX `{value}`) — never as HTML |
| Rich text (HTML) | DOMPurify with strict allowed-tags allowlist |
| URLs in `href`/`src` | Validate scheme: only `https:`, `mailto:`, relative paths |
| Redirect params | Validate against path allowlist (`safeRedirect` utility) |
| File uploads | Validate MIME type + file extension client-side; enforce server-side |
| Date/number display | Use `Intl.DateTimeFormat` / `Intl.NumberFormat` — never `eval`-style parsing |

---

## 8. Clickjacking Prevention

Set server-side header:
```
X-Frame-Options: DENY
```
Or via CSP:
```
Content-Security-Policy: frame-ancestors 'none';
```

No frontend code change needed — this is enforced by the browser via the header.

---

## 9. Secure Cookie Attributes (server-side checklist)

Frontend developers must coordinate with backend to ensure:

| Cookie | Attributes |
|--------|-----------|
| refresh_token | `HttpOnly; Secure; SameSite=Strict; Path=/auth/refresh` |
| csrftoken | `SameSite=Lax; Secure` (must be readable by JS for the double-submit pattern) |
| session | `HttpOnly; Secure; SameSite=Strict` |

---

## 10. React-Specific Security Rules

| Rule | Reason |
|------|--------|
| Never pass `href={userInput}` directly | `javascript:` protocol executes JS |
| Always validate `href` scheme | Use `isValidUrl(href)` guard |
| Avoid `useRef` for auth state | Bypasses React lifecycle, can leak across renders |
| Never store auth state in URL params | Logged in server access logs, browser history |
| Error boundaries must not expose stack traces in production | Filter to generic message in `componentDidCatch` |

```ts
// src/utils/url.ts
const SAFE_SCHEMES = ['https:', 'mailto:'];

export function isSafeHref(href: string): boolean {
  try {
    const url = new URL(href, window.location.origin);
    return SAFE_SCHEMES.includes(url.protocol) || href.startsWith('/');
  } catch {
    return false; // relative path that URL constructor rejects — treat as safe
  }
}

// Usage:
<a href={isSafeHref(link.url) ? link.url : '#'}>...</a>
```
