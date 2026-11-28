# guardrail-vue-nuxt — patterns

## A Leaflet map in a composable

Leaflet touches `window` when it is imported. With server-side rendering it loads on the client only, as below; with `ssr: false` import it statically and drop the `await`. The composable lives in the wrapper folder `app/map/`, so lint bans `ref` and `reactive` in it.

```ts
// app/map/useLeafletMap.ts
import type L from 'leaflet';
import { markRaw, onBeforeUnmount, onMounted, shallowRef, type Ref } from 'vue';

export function useLeafletMap(el: Ref<HTMLElement | null>, options: L.MapOptions): { map: Ref<L.Map | null> } {
  const map = shallowRef<L.Map | null>(null);
  let mounted = true; // the component may unmount while Leaflet is still loading

  onMounted(async () => {
    const leaflet = (await import('leaflet')).default; // server-side rendering only; with ssr: false import Leaflet statically
    if (!mounted || !el.value) return; // otherwise a map on a detached element would never be removed
    map.value = markRaw(leaflet.map(el.value, options)); // never a deep proxy around Leaflet objects
  });

  onBeforeUnmount(() => {
    mounted = false;
    map.value?.remove(); // removes layers, listeners and DOM
    map.value = null;
  });

  return { map };
}
```

Large datasets that feed the map:

```ts
const devices = shallowRef<readonly Device[]>([]);
devices.value = await fetchDevices(); // replace the whole value; do not push into it
```

## Rendering a Vue component into a Leaflet popup

Leaflet sets `innerHTML` when it gets a string. Give it an element instead, and unmount the Vue app when the popup closes.

```ts
// app/utils/mountInto.ts
import { createApp, type Component } from 'vue';

export function mountInto(component: Component, props: Record<string, unknown>): { el: HTMLElement; unmount: () => void } {
  const el = document.createElement('div');
  const app = createApp(component, props);
  app.mount(el);
  return { el, unmount: () => app.unmount() };
}
```

```ts
const popup = L.popup();
let mounted: { unmount: () => void } | null = null;

marker.on('popupopen', () => {
  const view = mountInto(SitePopup, { siteId });
  mounted = view;
  setLayerContent(popup, view.el); // through the wrapper (leaflet.md): an element, not a string
});
marker.on('popupclose', () => {
  mounted?.unmount(); // releases the data and the component
  mounted = null;
});
```

A test counts mounted popup apps before opening and after closing; the numbers are equal. When the component needs the app's plugins or provide/inject, use `render()` with the parent's `appContext` instead of `createApp`.

## URL helper

```ts
// app/utils/safeUrl.ts
const ALLOWED = new Set(['https:']);

/**
 * Returns the URL when its scheme (and host, if given) is allowed; otherwise undefined, so it can be
 * bound directly as :href="safeUrl(x)" and the caller renders text with v-if/v-else.
 */
export function safeUrl(value: string | null | undefined, hosts?: readonly string[]): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    if (!ALLOWED.has(url.protocol)) return undefined;
    if (hosts && !hosts.includes(url.host)) return undefined;
    return url.toString();
  } catch {
    return undefined;
  }
}
```

Extend `ALLOWED` only with schemes the product already shows as links, each with a test; never `javascript:` or `data:`. Use the same helper before `navigateTo` and `<NuxtLink :to>` with external URLs.

## Component with typed props and emits

```vue
<script setup lang="ts">
import type { components } from '~/types/api'; // generated from the OpenAPI document

type Site = components['schemas']['Site'];

const props = defineProps<{ site: Site }>();
const emit = defineEmits<{ openDetails: [siteId: number] }>();
</script>

<template>
  <section :aria-label="`Site ${props.site.name}`">
    <h3>{{ props.site.name }}</h3>
    <button type="button" @click="emit('openDetails', props.site.id)">Show details</button>
  </section>
</template>
```
