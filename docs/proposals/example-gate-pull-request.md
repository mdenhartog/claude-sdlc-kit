<!-- sdlc-gate:g-notes-spec -->
**Notes** · phase 1 Spec

## What you decide
Approve the spec for Notes?

Notes lets each user keep short private notes. This spec turns intent INT-001 into five testable acceptance criteria.

## What is in it
- A user creates a note with a title \(max 120 characters\) and text
- A user sees only their own notes, newest first
- A user can edit and delete their own notes
- Another user can never read or change them
- 5 acceptance criteria, each written as Given/When/Then

## What Claude checked
- ✅ Every criterion traces to intent INT-001
- ✅ Product owner review: fits one feature, nothing out of scope
- ✅ No open decisions left \(storage: PostgreSQL, ADR-0005\)

## What happens next
- **Approve** → Threat model and UX review (phase 2) start at the next run.
- **Request changes** → Claude revises the spec with your review and asks you again.

## How to decide
Use **Review changes** at the top of the *Files changed* tab: **Approve**, or **Request changes** and say what should change. Your review counts for the latest commit only.
@mdenhartog or @colleague decide.

## Related
- [intent](https://github.com/mdenhartog/notes/blob/main/docs/intent/INT-001-notes.md)

## Where this feature is
✓ 0 Intent · **● 1 Spec** · ○ 2 Threat model · ○ 3 Design · ○ 3a Prototype · ○ 4 Plan · ○ 5 Build · ○ 6 Challenge · ○ 7 Verify · ○ 8 Pull request · ○ 9 Release · ○ 10 Learn

<sub>Opened by the SDLC runner (skill control-room). Text from runs is shown escaped.</sub>