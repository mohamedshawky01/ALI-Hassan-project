import test from 'node:test';
import assert from 'node:assert/strict';
import { checkPermissions } from './permissions';

test('checkPermissions enforces single, any, and all permission checks', () => {
  assert.equal(checkPermissions(['sale.create', 'order.create'], 'sale.create'), true);
  assert.equal(checkPermissions(['sale.create'], 'cost.view'), false);
  assert.equal(checkPermissions(['sale.create'], ['cost.view', 'sale.create'], false), true);
  assert.equal(checkPermissions(['sale.create'], ['cost.view', 'sale.create'], true), false);
  assert.equal(checkPermissions(undefined, 'sale.create'), false);
});
