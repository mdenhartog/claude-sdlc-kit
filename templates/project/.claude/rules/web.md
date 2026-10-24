---
paths:
  - "apps/web/**"
  - "packages/**"
---

# Web-regels (alleen geladen bij werk in apps/web of packages)

- Lees `apps/web/CLAUDE.md`; laad de web-guardrails die bij het bestand horen.
- Elke component: loading, error, empty en success; toetsenbord en screenreader werken.
- Alleen tokens; nieuwe waarde ⇒ eerst token in `packages/tokens/tokens.json`.
- Data alleen via hooks in `src/api/<domein>/*.queries.ts`.
