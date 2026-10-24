---
name: design-tokens-bridge
description: >
  Converts the design system produced by the ui-ux-pro-max skill (or an approved clickable
  prototype) — style, palette, typography, spacing, radius, shadows, motion — into one token source
  in packages/tokens and generates the Tailwind theme for web/Capacitor and the NativeWind/React
  Native theme for Expo, with light and dark modes and contrast tests. Use in SDLC phase 3 after
  the design system is chosen, and whenever a token must be added or changed.
---

# Design tokens bridge

> This skill holds **no design rules of its own**. Direction and choices come from `ui-ux-pro-max` (design system), `frontend-design` (aesthetics) and an approved prototype; this skill only translates them into code.

## Way of working
1. **Choose the design system** (first feature of a project): run gstack `/design-consultation` (landscape research, a complete proposal with font and colour previews) and use `ui-ux-pro-max` as the data source for styles, palettes and font pairings; present three directions and let the user pick via the `decision-gate` (area `design-system`). Record it as an ADR. With an approved prototype (phase 3a), take the tokens from its hand-off.
2. **Write the token source**: `packages/tokens/tokens.json`:
   - `color` — semantic (`surface`, `surface-raised`, `text`, `text-muted`, `primary`, `primary-contrast`, `danger`, `success`, `focus`), each with `light` and `dark`
   - `font` — families (`sans`, `display`), `radius`, and `contrastPairs` to test
   - extend with `space`, `shadow`, `motion` and `breakpoint` when the design system needs them
3. **Generate** (`node packages/tokens/build.mjs`):
   - web: `tokens.css` with a Tailwind v4 `@theme` block and dark-mode overrides
   - mobile: `theme.native.json` for React Native / NativeWind
4. **Check**: `contrast.test.mjs` tests every pair in `contrastPairs` (≥ 4.5:1) in light and dark; `build.mjs --check` fails when the generated files are stale (pre-commit + CI).
5. **Enforce usage**: guardrail-tailwind (no arbitrary values).

## Adding or changing a token
New need ⇒ first a token in `tokens.json` (with the reason in the PR) ⇒ generate ⇒ use it. A token change that alters the look = a design ADR (supersede).
