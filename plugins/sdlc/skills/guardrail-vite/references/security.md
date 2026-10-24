# guardrail-vite — security

> Carried over from the Ignite expert skills (see MAPPING.md in the kit root).

## 4. Environment Variables

### Rule: Only non-secret build-time config in `VITE_*` vars

```ts
// ✅ Correct — public API URL, feature flags
const baseUrl = import.meta.env.VITE_API_BASE_URL;

// ❌ Never — secrets leak into the bundle
const secret = import.meta.env.VITE_SECRET_KEY; // visible in dist/
```

All `VITE_*` variables are embedded at build time in the JS bundle and visible to anyone who downloads it. Never put API keys, signing secrets, or credentials here.

---

## 5. Content Security Policy (CSP)

Configure CSP as a server-sent HTTP header (never `<meta http-equiv>`):

```
Content-Security-Policy:
  default-src 'self';
  script-src 'self';
  style-src 'self' 'unsafe-inline';   ← only if Tailwind inline styles needed
  img-src 'self' data: https:;
  connect-src 'self' https://api.example.com;
  font-src 'self';
  frame-ancestors 'none';
  form-action 'self';
```

Frontend rules to support strict CSP:
- No inline `<script>` tags
- No `eval()`, `new Function()`, `setTimeout(string)`
- External scripts loaded via CDN must have `integrity` + `crossorigin="anonymous"`

---

## 6. Dependency Security

```bash
# Run in CI on every PR
npm audit --audit-level=high

# For production only (ignore devDeps)
npm audit --omit=dev
```

Configure in `package.json` scripts:
```json
"scripts": {
  "audit:ci": "npm audit --audit-level=high --omit=dev"
}
```

---
