---
name: design-tokens-bridge
description: >
  Converts the design system produced by the ui-ux-pro-max skill (style, palette, typography,
  spacing, radius, shadows, motion) into one token source in packages/tokens and generates the
  Tailwind theme for web/Capacitor and the NativeWind/React Native theme for Expo, with light and
  dark modes and contrast checks. Use in SDLC phase 3 after the design system is chosen, and
  whenever a token must be added or changed.
---

# Design-tokens-bridge

> Deze skill bevat **geen eigen designregels**. Richting en keuzes komen uit `ui-ux-pro-max` (design-system) en `frontend-design` (esthetiek); deze skill vertaalt ze alleen naar code.

## Werkwijze
1. **Design-system kiezen** (eerste feature van een project): laat `ui-ux-pro-max` drie richtingen voorstellen op basis van product, doelgroep en merk; de gebruiker kiest via `decision-gate` (area `design-system`). Leg vast als ADR.
2. **Tokenbron schrijven**: `packages/tokens/tokens.json` in W3C Design Tokens-formaat:
   - `color` — semantisch (`surface`, `surface-raised`, `text`, `text-muted`, `primary`, `primary-contrast`, `danger`, `success`, `focus`), elk met `light` en `dark`
   - `font` — families, schaal (`xs`…`4xl`), gewichten, line-heights
   - `space`, `radius`, `shadow`, `motion` (duur, easing), `breakpoint`
3. **Genereren** (script `packages/tokens/build.ts`):
   - web: CSS-variabelen + Tailwind-theme (`@theme` bij Tailwind v4, `tailwind.preset.ts` bij v3)
   - mobiel: `nativewind`-preset + `theme.ts` voor React Native
4. **Controleren**: contrastratio's van tekst/achtergrond-paren (≥ 4.5:1, UI ≥ 3:1) in een test; test faalt bij overtreding.
5. **Gebruik afdwingen**: guardrail-tailwind (geen arbitrary values).

## Een token toevoegen of wijzigen
Nieuwe behoefte ⇒ eerst token in `tokens.json` (met reden in de PR) ⇒ genereren ⇒ gebruiken. Een tokenwijziging die de look verandert = design-ADR (supersede).
