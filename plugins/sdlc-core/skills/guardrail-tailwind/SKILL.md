---
name: guardrail-tailwind
description: >
  Coding guardrail for Tailwind CSS (web, Capacitor and NativeWind): design tokens as the single
  source of styling, no arbitrary values, mobile-first responsive layouts, dark mode, motion and
  anti-generic-AI-look rules. Load when styling components or editing Tailwind/theme config in a
  project whose CLAUDE.md lists guardrail-tailwind as active.
---

# Guardrail: Tailwind CSS

## Scope
Laatste stabiele Tailwind. Tokens komen uit `packages/tokens` (gegenereerd door design-tokens-bridge uit het UI/UX Pro Max design-system). Tailwind v4+: tokens via `@theme` in CSS; NativeWind voor Expo gebruikt dezelfde tokenbron.

## MUST
- Alleen token-klassen (kleur, spacing, radius, typografie, schaduw, motion). Nieuwe waarde nodig ⇒ eerst token toevoegen via design-tokens-bridge.
- **Mobile-first**: basisklassen voor de kleinste viewport, daarna `sm:`/`md:`/`lg:`; elke pagina getest op mobiel, tablet, desktop (guardrail-playwright).
- Dark mode via tokens (semantische namen: `bg-surface`, `text-muted`), niet via losse `dark:`-kleuren per component.
- Interactieve elementen hebben zichtbare `focus-visible`-stijl en minimaal 44×44 px touch target.
- Motion respecteert `motion-reduce:`; animaties kort en functioneel.
- Herhaalde klassencombinaties ⇒ component, niet `@apply`-wildgroei.
- Klassen sorteren met `prettier-plugin-tailwindcss`.

## NEVER (anti-AI-look, tenzij het design-system het expliciet kiest)
- Arbitrary values (`w-[437px]`, `text-[#7c3aed]`).
- Paars-blauwe standaardgradients, glassmorphism overal, emoji als iconen, standaard shadcn-look zonder eigen tokens, alles gecentreerd in kaarten met grote schaduw, "chat-bubble"-layout voor niet-chat-functies.
- Generieke fonts als enige keuze (Inter/Roboto/Arial) zonder bewuste beslissing in het design-system.
- Kleur als enige informatiedrager (a11y).

## Security-regels
- Geen dynamisch samengestelde klassen uit gebruikersinput (CSS-injectie en purge-problemen).

## Test-regels
- Visuele snapshots per breakpoint in Playwright; axe-check op contrast (guardrail-a11y).

## Automatische check
- `eslint-plugin-tailwindcss` (of Tailwind v4-equivalent) met `no-arbitrary-value` en `no-custom-classname` behalve token-klassen; Stylelint op CSS-bestanden.

## Bron
Nieuw (kit); design-richting uit UI/UX Pro Max + frontend-design, regels a11y uit react-frontend-expert §Accessibility.
