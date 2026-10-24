---
name: guardrail-a11y
description: >
  Cross-cutting accessibility guardrail (WCAG 2.2 AA) for web, Capacitor and React Native/Expo:
  semantics, labels, keyboard and screen-reader support, focus, contrast, motion and touch
  targets, plus automated checks. Load whenever you build or review any UI in a project whose
  CLAUDE.md lists guardrail-a11y as active.
---

# Guardrail: Toegankelijkheid (WCAG 2.2 AA)

## MUST — web
- Semantische HTML eerst: `button`, `nav`, `main`, `header`, `footer`, `section`, headings in volgorde.
- Elk interactief element heeft een toegankelijke naam; inputs gekoppeld aan `<label htmlFor>`; `useId()` voor stabiele ids.
- Afbeeldingen met `alt` (leeg voor decoratief); iconen met `aria-hidden` of `aria-label`.
- Custom patronen met juiste `role`, `aria-expanded`, `aria-controls`; dialogen vangen focus en sluiten op Escape.
- Volledig bedienbaar met toetsenbord; logische focusvolgorde; zichtbare `:focus-visible`.
- Contrast ≥ 4.5:1 (tekst) en ≥ 3:1 (UI-componenten); kleur nooit als enige drager.
- Datum/tijd via `Intl.DateTimeFormat`; taal (`lang`) gezet.
- `prefers-reduced-motion` gerespecteerd.

## MUST — mobiel (RN/Expo, Capacitor)
- `accessibilityLabel`, `accessibilityRole`, `accessibilityState` op interactieve elementen.
- Touch targets ≥ 44×44 pt; Dynamic Type / font scaling werkt zonder afkapping.
- Test met VoiceOver (iOS) en TalkBack (Android) voor kernreizen.

## NEVER
`outline: none` zonder vervanging · `div` met `onClick` als knop · placeholder als enige label · auto-playing media zonder pauze · tijdslimieten zonder verlenging.

## Automatische check
- `eslint-plugin-jsx-a11y` (web), `eslint-plugin-react-native-a11y` (mobiel).
- `axe-core` op componenten via de helper `src/test/axe.ts` (`color-contrast` uit in jsdom; contrast toetst Playwright); `@axe-core/playwright` op pagina's; Vercel `web-design-guidelines`-review in fase 7.

## Bron
react-frontend-expert §Non-Negotiables 2 (WCAG 2.1 AA → opgewaardeerd naar 2.2), §Patterns (`useId`), §Quick Decision Rules (modal, date, icon).
