# Tutorials

Short screen recordings that show how {{PROJECT_NAME}} works, for new users and for demos. They are recorded from the real application by Playwright (skill `tutorial`, `/sdlc:tutorial`), with on-screen captions instead of audio.

| Video | Shows | Source |
|---|---|---|
| Application tour | the main flow from start to finish | `apps/web/e2e/docs/tutorial.docs.spec.ts` |

Record with `pnpm --filter web docs:tutorial` against the running prod-like stack. Videos are written to `docs/tutorials/videos/`, which is not committed (they are large): the `docs-media` workflow builds them for every release and attaches them as an artifact.
