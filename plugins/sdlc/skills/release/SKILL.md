---
name: release
description: Phase-9 release — release-please PR, signed image with SBOM, GitOps promotion to staging, ZAP and black-box pentest on staging, GAMP 5 validation package for GxP releases, then production only after explicit approval.
argument-hint: "[version; default what release-please proposes]"
disable-model-invocation: true
---
Let the `platform-engineer` run phase 9 of `sdlc-flow` for version $ARGUMENTS (empty = what release-please proposes).

1. Check that `main` is green and the release-please PR is right (CHANGELOG, SemVer). Merge only after the user approves.
2. Check the release workflow: image build with digest, SBOM (Syft), cosign signature.
3. Create the GitOps PR for **staging** with the new digest; after the merge check the Argo CD sync.
4. On staging: smoke tests, Playwright key journeys, OWASP ZAP baseline, `blackbox-pentest` (only this project's staging domain), MobSF for a mobile release.
5. GxP release: run the GxP scenarios against staging, record the IQ (environment, digests) and build the validation package (`gamp5-validation`); hand it to QA for review and signatures.
6. Report the results and **ask explicitly for approval** for production. Without approval you stop here.
7. After approval: the GitOps PR for **production** with the same digest; smoke test after the sync; update app-memory (a release note in `docs/memory/` only when a decision came out of it).
