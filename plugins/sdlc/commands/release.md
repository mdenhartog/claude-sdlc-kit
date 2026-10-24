---
description: Phase-9 release — release-please PR, signed image with SBOM, GitOps promotion to staging, ZAP and black-box pentest on staging, then production only after explicit approval.
argument-hint: "[versie; standaard wat release-please voorstelt]"
---

Laat de `platform-engineer` fase 9 van `sdlc-flow` uitvoeren voor versie $ARGUMENTS (leeg = wat release-please voorstelt).

1. Controleer dat `main` groen is en de release-please-PR klopt (CHANGELOG, SemVer). Mergen alleen na akkoord van de gebruiker.
2. Controleer de release-workflow: image build met digest, SBOM (Syft), cosign-handtekening.
3. Maak de GitOps-PR voor **staging** met het nieuwe digest; na merge: Argo CD-sync controleren.
4. Op staging: smoke-tests, Playwright-kernreizen, OWASP ZAP baseline, `blackbox-pentest` (alleen staging-domein van dit project), MobSF bij een mobiele release.
5. Rapporteer de resultaten en **vraag expliciet akkoord** voor productie. Zonder akkoord stop je hier.
6. Na akkoord: GitOps-PR voor **productie** met hetzelfde digest; na sync smoke-test; app-memory bijwerken (release-notitie in `docs/memory/` alleen als er een besluit uit voortkwam).
