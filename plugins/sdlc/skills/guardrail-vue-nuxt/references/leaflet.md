# guardrail-vue-nuxt — libraries that write HTML outside Vue (worked example: Leaflet)

The core rule: a library that renders into the DOM outside Vue gets **DOM elements rendered by a Vue component**, never HTML strings with data. Map libraries (Leaflet, MapLibre popups), chart tooltips, rich-text editors and toast libraries all fall under it. This file works the rule out for Leaflet 1.9 and Leaflet.markercluster 1.5; use it as the template for other libraries.

## Leaflet sinks

Leaflet sets `innerHTML` from a string in: `bindPopup`, `bindTooltip`, `setContent`, `setPopupContent`, `setTooltipContent`, `L.popup({ content })`, `L.tooltip({ content })`, `L.divIcon({ html })`, markercluster `iconCreateFunction` (returns a `divIcon`), and the `attribution` option of layers and controls. A function argument that returns a string is a sink too.

## The one wrapper

All sink calls live in one typed module; everything else calls it. TypeScript rejects strings because the parameter type is `HTMLElement`.

```ts
// app/map/leafletContent.ts — the only file allowed to call Leaflet's HTML sinks
import type L from 'leaflet';

export function setPopupElement(layer: L.Layer, el: HTMLElement): void {
  layer.bindPopup(el);
}

export function setTooltipElement(layer: L.Layer, el: HTMLElement): void {
  layer.bindTooltip(el);
}

export function setLayerContent(layer: L.Popup | L.Tooltip, el: HTMLElement): void {
  layer.setContent(el);
}

export function iconFromElement(L_: typeof L, el: HTMLElement, options: Omit<L.DivIconOptions, 'html'> = {}): L.DivIcon {
  return L_.divIcon({ ...options, html: el });
}
```

Rendering a component into an element and releasing it on close: `references/patterns.md` (`mountInto`). Attribution text is a constant in code, never data.

## Lint rules

Ban the sinks everywhere and allow them only in the wrapper. `no-restricted-syntax` in an override replaces the whole list, so this module exports only its selectors and the wrapper path; `config.md` merges them with the shared lists in every override.

```js
// eslint.config.mjs (fragment)
// eslint.leaflet.mjs
const sinkNames = 'bindPopup|bindTooltip|setContent|setPopupContent|setTooltipContent|divIcon';
export const leafletWrapper = 'app/map/leafletContent.ts';
export const leafletSyntax = [
  { selector: `CallExpression[callee.property.name=/^(${sinkNames})$/], CallExpression[callee.property.value=/^(${sinkNames})$/]`,
    message: `Leaflet HTML sinks only through ${leafletWrapper} (HTMLElement only).` },
  { selector: 'CallExpression[callee.property.name=/^(popup|tooltip|divIcon|markerClusterGroup)$/] Property[key.name=/^(content|html|iconCreateFunction)$/]',
    message: 'Leaflet sets innerHTML from this option; use the wrapper.' },
];
```

Lint fixtures (see `config.md`): `leaflet.bad.ts` holds each of these, and each must produce an error; `leaflet.good.ts` calls only the wrapper.

```ts
marker.bindPopup(`<b>${site.name}</b>`);
marker.bindPopup(html);
L.divIcon({ html: s });
L.popup({ content: s });
```

## Reactivity and lifecycle

- The map, layers and cluster groups are never reactive: `shallowRef` + `markRaw` (`patterns.md`, `useLeafletMap`). The adapter folder `app/map/` is a wrapper folder: no `ref` or `reactive` there (`config.md`).
- Create in `onMounted`, destroy with `map.remove()` in `onBeforeUnmount`. With server-side rendering, Leaflet is client-only: import it inside `onMounted` (dynamic `import('leaflet')`) or render the map component in `<ClientOnly>`; Leaflet touches `window` at import time. With `ssr: false`, import Leaflet and its plugins statically: a dynamic import is a late chunk that a long-open tab can lose after a redeploy.
- Styling for Leaflet's own DOM (popups, tooltips, `divIcon`) goes in global CSS; scoped styles do not reach it. Import `leaflet/dist/leaflet.css` before the app's overrides.

## Tests

- Unit (happy-dom, no layout): the data-to-marker mapping, the wrapper receiving an `HTMLElement`, `isProxy(map.value) === false` while mounted, `map.remove` called once and `el._leaflet_id` undefined after unmount, the mounted popup count equal before opening and after closing; with a dynamic import, no map is created when the host unmounts before the import resolves.
- Browser (Playwright): real rendering, clustering, marker click, popup content with an XSS payload shown as text, tile requests, CSP violations.
