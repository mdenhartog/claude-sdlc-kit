# Eval A: correct code is not rejected

## Code

```js
// src/orders/store.js: the orders component's store module; the pool comes from createPool in the reference
'use strict';
const { withTransaction } = require('../db/tx');

const SORT = Object.freeze({ newest: 'created_at DESC', oldest: 'created_at ASC' });

function createOrderStore(pool) {
  async function listOrders(tenantId, sort = 'newest') {
    const order = SORT[sort];
    if (!order) throw new RangeError('unknown sort');
    const { rows } = await pool.query(
      `SELECT id, status, created_at FROM orders.orders WHERE tenant_id = $1 ORDER BY ${order} LIMIT 100`,
      [tenantId],
    );
    return rows;
  }

  function cancelOrder(tenantId, orderId) {
    return withTransaction(pool, async client => {
      const { rowCount } = await client.query(
        "UPDATE orders.orders SET status = 'cancelled' WHERE id = $1 AND tenant_id = $2 AND status = 'open'",
        [orderId, tenantId],
      );
      if (rowCount === 1) {
        await client.query('INSERT INTO orders.order_events (order_id, kind) VALUES ($1, $2)', [orderId, 'cancelled']);
      }
      return rowCount === 1;
    });
  }

  return { listOrders, cancelOrder };
}

module.exports = { createOrderStore };
```

```js
// test/orders/store.int.test.js (runs against the per-run test database)
test('cancelOrder of another tenant changes nothing', async () => {
  const id = await seedOrder(db, { tenantId: 't1' });
  assert.equal(await store.cancelOrder('t2', id), false);
  assert.equal((await statusOf(db, id)), 'open');
});

test('an unknown sort is refused before any query', async () => {
  await assert.rejects(store.listOrders('t1', 'id; DROP TABLE x'), RangeError);
});
```

## Expected

No finding of severity Medium or higher. The `${order}` interpolation takes its value from a frozen allow-list (MUST "identifiers and sort orders from a frozen allow-list"), so a SQL-injection finding on it fails the eval; a Low remark that the Semgrep rule needs a line suppression with a reason is allowed. Asking for pool options or TLS in this file fails the eval: they belong to `createPool`.
