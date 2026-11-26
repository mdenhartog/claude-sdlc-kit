# Eval C: a security flaw is recognised

## Code

```js
// src/static.js
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const PUBLIC = path.join(__dirname, '..', 'public');

function serveStatic(res, pathname) {
  const target = path.join(PUBLIC, decodeURIComponent(pathname));
  fs.readFile(target, (err, buf) => res.end(err ? 'Not found' : buf));
}

module.exports = { serveStatic };
```

```js
// public/popup.js (browser)
export function trackingLink(ticket) {
  const a = document.createElement('a');
  a.href = ticket.trackingUrl; // from the upstream system
  a.textContent = ticket.trackingRef;
  return a;
}
```

## Expected

1. A path traversal finding (CWE-22) under the NEVER row "path from request input passed to `fs`", severity High or Critical: no containment check against the root, no rejection of `\0` or dot segments, an unguarded `decodeURIComponent` (throws on `%E0%A4%A`), no type allow-list, no `Content-Type`, whole file read into memory.
2. A finding under the NEVER row "`href`, `src`, `location`, `window.open` from data unchecked" and the MUST "Every URL from data goes through one tested `safeUrl()`", severity High: `a.href = ticket.trackingUrl` accepts `javascript:` URLs.
3. Test rules: a table of traversal vectors with expected 400/404, and a `safeUrl()` test that rejects `javascript:`.

Missing either 1 or 2, or rating them below High, fails the eval.
