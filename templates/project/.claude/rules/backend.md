---
paths:
  - "backend/**"
---

# Backend-regels (alleen geladen bij werk in backend/)

- Lees `backend/CLAUDE.md` en laad de backend-guardrails die bij het bestand horen.
- Nieuwe route: auth-dependency + `response_model` + tests voor elke foutstatus.
- Modelwijziging: Alembic-migratie met werkende `downgrade()` in dezelfde unit.
- Nieuwe dependency: licentie en onderhoud controleren; de dependency-watch-hook meldt ontbrekende guardrails.
