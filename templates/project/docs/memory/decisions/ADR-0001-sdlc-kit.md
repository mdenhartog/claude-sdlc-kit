---
id: ADR-0001
title: Ontwikkelproces: claude-sdlc-kit
status: accepted
area: process
tags: [sdlc, tdd, security]
date: {{DATE}}
guardrails: []
---
## Context
Het project wordt gebouwd met Claude Code en moet test-driven, secure by design en onderhoudbaar zijn, met besluiten die vastgelegd en terugvindbaar zijn.

## Besluit
We volgen de SDLC van de claude-sdlc-kit (plugin `sdlc`, versie {{KIT_VERSION}}): spec → threat-model → ontwerp → units → TDD → challenge → verify → PR → release, met de guardrails uit de root-CLAUDE.md.

## Gevolgen
- Elke feature heeft een spec, threat-model en plan in `docs/`.
- Hooks dwingen TDD, branch-werk en dependency-guardrails af.
- Afwijken van een fase of guardrail vraagt een nieuw ADR.

## Alternatieven
- Ad-hoc werken met losse prompts — afgewezen: niet herhaalbaar, geen borging van security en tests.
