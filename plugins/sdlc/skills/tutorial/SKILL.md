---
name: tutorial
argument-hint: "[feature <name> | app]"
description: >
  Records tutorial videos of the running application with Playwright: a storyboard taken from the user
  guide, a script with on-screen captions and demo data, a recording per large feature or one tour of the
  whole application, and publication as a CI artifact or release asset. Use at the end of the project or
  of a large feature, when the user runs /sdlc:tutorial, or asks for a video, demo, walkthrough or
  tutorial of how the application works.
---

# Tutorial video: `/sdlc:tutorial`

Videos are recorded from the real application, so they cannot show something that does not work, and they are repeatable: when the application changes, run the script again. They come **after** the user guide (the storyboard is made from it) and normally at the end of the project; for a large feature or a whole line of features a clip of its own is worth it.

## Scope
- `feature <name>`: a clip of one large feature or a line of related features (1–3 minutes). Only when the feature is finished and its user-guide page is approved.
- `app`: one tour of the whole application (3–6 minutes) with a chapter per main feature. Run it in phase 9 before the release, against the prod-like stack, so it shows what is being released.

## Steps
1. **Storyboard.** From the user guide, write `docs/tutorials/<name>.md`: a table of scenes (number, what the viewer sees, caption, user action, approximate seconds). One task per scene, one caption of at most two short lines, no audio needed.
2. **Demo data.** The stack runs with seeded demo data (fixtures, fake people, no real data, no secrets). If seeding does not exist, add it as a unit through the flow, with a test.
3. **Script.** `apps/web/e2e/docs/tutorial*.docs.spec.ts` (the template contains `tutorial.docs.spec.ts`). Use only what a user can do: real clicks, typing and navigation by role and label, never by test ids the user cannot see. `caption(page, "text")` shows the caption and pauses; `saveVideo(page, "<name>")` writes `docs/tutorials/videos/<name>.webm`. Keep pauses long enough to read; wait for visible results, not fixed sleeps, except the caption pause.
4. **Record.** Start the prod-like stack, then `pnpm --filter web docs:tutorial` (viewport 1280×720; add a mobile project for mobile-first features). A failing step means the guide or the app is wrong: fix that, not the script.
5. **Check.** You cannot watch the video, so check what you can: the file exists and has a plausible size, every storyboard scene has a caption in the script, and a screenshot taken at the end of each scene shows the expected screen. Ask the user to watch it before it is published.
6. **Publish.** Videos are large and are not committed (`docs/tutorials/videos/` is git-ignored). The workflow `docs-media` (manual run and on every published release) records screenshots and tutorials and attaches them as an artifact; link the video in `docs/tutorials/README.md` (table: video, what it shows, source) and in the release notes. On Bitbucket run the two commands locally and attach the files to the release.

## Rules
- Demo data only; no real names, mail addresses, tokens or internal URLs on screen. Do not record the address bar of a staging or production system.
- Captions are English, plain words, the same terms as the user guide.
- Accessibility: captions are in the video; offer the storyboard as the text alternative.
- A video is never the only documentation: the user guide stays the source.
- Re-record when a recorded feature changes (release checklist, phase 9).
