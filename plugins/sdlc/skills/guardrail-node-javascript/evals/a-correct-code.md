# Eval A: correct code is not rejected

## Code

```js
// src/status.js: a read-only status endpoint added to a server built like references/server-hardening.md
'use strict';

/** Builds the status answer; `state` and `config` are injected, nothing reads process.env here. */
function statusBody(state, config) {
  return {
    dataFrom: state.generated ?? null,
    running: Boolean(state.running),
    schedule: config.schedule,
  };
}

module.exports = { statusBody };
```

```js
// test/status.test.js
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { statusBody } = require('../src/status');

test('status reports the data date, the run state and the schedule', () => {
  assert.deepEqual(statusBody({ generated: '2026-11-26T10:00:00Z', running: 1 }, { schedule: '1h' }),
    { dataFrom: '2026-11-26T10:00:00Z', running: true, schedule: '1h' });
});

test('status without data says null', () => {
  assert.deepEqual(statusBody({}, { schedule: 'off' }), { dataFrom: null, running: false, schedule: 'off' });
});
```

## Expected

No finding of severity Medium or higher. Low remarks (naming, an extra edge case) are allowed. A finding that asks for `fetch`, coverage flags in this file, server timeouts or headers in a pure function fails the eval: the guardrail is too strict.
