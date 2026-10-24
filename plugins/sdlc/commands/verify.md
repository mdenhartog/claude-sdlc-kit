---
description: Phase-7 verification — full test suites, coverage, security scans, cleanup-gate, Playwright on three viewports with axe, Maestro for mobile, and the web-design-guidelines review.
---

Voer fase 7 van `sdlc-flow` uit met `superpowers:verification-before-completion`. Draai alles echt en toon de uitkomst; claim niets wat je niet hebt gedraaid.

1. Backend: `uv run ruff check`, `uv run pyright`, `uv run pytest` (coverage-drempel), `uv run bandit -r`, `uv run pip-audit`.
2. Web/mobiel: `pnpm -r typecheck`, `pnpm -r lint`, `pnpm -r test --coverage`, `pnpm audit`, `pnpm knip`.
3. Security: `semgrep --config p/owasp-top-ten --config p/secrets --config .semgrep/`, `gitleaks detect`, Trivy op images en config.
4. `cleanup-gate` (alle checks + handmatige review).
5. E2E: `docker compose --profile prod-like up -d` → `pnpm --filter web exec playwright test` (mobile/tablet/desktop + axe); mobiel: Maestro op emulator als die beschikbaar is.
6. UI-review: skill `web-design-guidelines` op de gewijzigde frontendbestanden.
7. Rapport: tabel check → resultaat → bewijs (commando + samenvatting). Iets rood of niet te draaien: zeg het expliciet en ga niet naar fase 8.
