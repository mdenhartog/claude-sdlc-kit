---
name: prototype
description: Optional phase 3a — write the design brief and create a clickable prototype (route A in Claude Desktop, route B built here), collect comments, and import the approved design to drive generation.
argument-hint: "<feature> [--route desktop|here] [--import <artifact link>]"
disable-model-invocation: true
---
Run the skill `clickable-prototype` for: $ARGUMENTS

- No `--import`: write `docs/design/<feature>-brief.md`. Then ask which route (unless `--route` is given or an ADR in area `design-process` decides it):
  - `desktop` — explain in three short steps how to make the prototype in Claude Desktop with the brief, and stop.
  - `here` — build and publish the Design artifact, have ux-critic review it, and give the user the private link.
- With `--import <link>`: read the artifact and its comments, run the moderator triage, write `docs/design/<feature>-handoff.md`, update spec, tokens and app-memory, and propose continuing with phase 4.
