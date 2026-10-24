---
name: guardrail-a11y
description: >
  Cross-cutting accessibility guardrail (WCAG 2.2 AA) for web, Capacitor and React Native/Expo:
  semantics, labels, keyboard and screen-reader support, focus, contrast, motion and touch
  targets, plus automated checks. Load whenever you build or review any UI in a project whose
  CLAUDE.md lists guardrail-a11y as active.
---

# Guardrail: Accessibility (WCAG 2.2 AA)

## MUST — web
- Semantic HTML first: `button`, `nav`, `main`, `header`, `footer`, `section`, headings in order.
- Every interactive element has an accessible name; inputs linked to `<label htmlFor>`; `useId()` for stable ids.
- Images with `alt` (empty for decorative); icons with `aria-hidden` or `aria-label`.
- Custom patterns with the correct `role`, `aria-expanded`, `aria-controls`; dialogs trap focus and close on Escape.
- Fully operable by keyboard; logical focus order; visible `:focus-visible`.
- Contrast ≥ 4.5:1 (text) and ≥ 3:1 (UI components); colour never the only carrier.
- Dates/times via `Intl.DateTimeFormat`; the page `lang` is set.
- `prefers-reduced-motion` respected.

## MUST — mobile (RN/Expo, Capacitor)
- `accessibilityLabel`, `accessibilityRole`, `accessibilityState` on interactive elements.
- Touch targets ≥ 44×44 pt; Dynamic Type / font scaling works without truncation.
- Test the key journeys with VoiceOver (iOS) and TalkBack (Android).

## NEVER
`outline: none` without a replacement · a `div` with `onClick` as a button · a placeholder as the only label · auto-playing media without pause · time limits without extension.

## Automatic check
- `eslint-plugin-jsx-a11y` (web), `eslint-plugin-react-native-a11y` (mobile).
- `axe-core` on components via the helper `src/test/axe.ts` (`color-contrast` off in jsdom; Playwright checks contrast); `@axe-core/playwright` on pages; the Vercel `web-design-guidelines` review in phase 7; token contrast test in `packages/tokens`.

## Source
react-frontend-expert §Non-Negotiables 2 (WCAG 2.1 AA → upgraded to 2.2), §Patterns (`useId`), §Quick Decision Rules (modal, date, icon).
