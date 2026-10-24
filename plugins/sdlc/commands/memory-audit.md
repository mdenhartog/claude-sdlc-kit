---
description: Audit the app memory — CLAUDE.md size, index consistency, duplicate or conflicting ADRs, stale references to code — and propose fixes.
---

Voer de audit uit uit de skill `app-memory`:

1. Tel de regels van de root-`CLAUDE.md` (max. 60) en de map-`CLAUDE.md`'s.
2. Controleer dat elke regel in `docs/memory/index.md` naar een bestaand, niet-gearchiveerd bestand wijst en dat elk bestand in `decisions/`, `components/`, `domain/` in de index staat.
3. Zoek geldige ADR's in dezelfde `area` met tegenstrijdige besluiten, en ADR's met `status: superseded` die nog buiten `archive/` staan.
4. Controleer of paden en namen die in memory-items genoemd worden nog bestaan in de code (grep/graphify).
5. Rapporteer de bevindingen en een voorstel per bevinding. Wijzig pas na akkoord.
