import test from 'node:test';
import assert from 'node:assert/strict';
import { MockErpApiClient } from '../../src/services/api/mock/MockErpApiClient';
import { ALL_PERMISSIONS, MOCK_USERS } from '../../src/services/api/mock/fixtures';
import type { Permission } from '../../src/services/api/types';

// Capability rows of the plan §4 "Role & Permission Matrix (proposed)".
// Each row lists the permissions that row requires for the role that has the capability.
const MATRIX_CAPABILITIES: Array<{ capability: string; required: Permission[] }> = [
  { capability: 'View cost (AVCO) & margin', required: ['cost.view', 'margin.view'] },
  { capability: 'Cash sale / create orders', required: ['sale.create', 'order.create'] },
  { capability: 'Discount within limit', required: ['discount.apply'] },
  { capability: 'Approve discount above limit', required: ['discount.approve'] },
  { capability: 'Record deposit / payment', required: ['payment.record'] },
  { capability: 'Confirm order', required: ['order.confirm'] },
  { capability: 'Cancel order', required: ['order.cancel'] },
  { capability: 'Create / complete / cancel MO, update steps', required: ['mo.create', 'mo.complete', 'mo.cancel'] },
  { capability: 'Stock adjustment', required: ['stock.adjust'] },
  { capability: 'Internal stock transfer', required: ['stock.transfer'] },
  { capability: 'Create PO', required: ['po.create'] },
  { capability: 'Receive PO', required: ['po.receive'] },
  { capability: 'Open repair', required: ['repair.create'] },
  { capability: 'Add lines', required: ['repair.edit'] },
  { capability: 'Close & invoice', required: ['repair.close'] },
  { capability: 'Edit warranty exclusions', required: ['warranty.exclusions.edit'] },
  { capability: 'Create return', required: ['returns.create'] },
  { capability: 'Approve return', required: ['returns.approve'] },
  { capability: 'View ETA log', required: ['eta.view'] },
  { capability: 'Retry ETA', required: ['eta.retry'] },
  { capability: 'Lot / serial traceability', required: ['lot.trace'] },
];

const expectedPermissionsForRole = (role: string): Set<Permission> => {
  if (role === 'OWNER') return new Set(ALL_PERMISSIONS);
  if (role === 'MANAGER') return new Set(ALL_PERMISSIONS.filter((p) => p !== 'warranty.exclusions.edit'));
  if (role === 'SALES') {
    return new Set(['sale.create', 'discount.apply', 'order.create', 'order.confirm', 'order.deliver', 'payment.record', 'repair.create', 'returns.create']);
  }
  if (role === 'WORKSHOP') {
    return new Set(['mo.create', 'mo.complete', 'stock.transfer', 'lot.trace', 'po.receive', 'repair.create', 'repair.edit']);
  }
  throw new Error(`unknown role ${role}`);
};

test('permissions matrix: every role exposes exactly the permissions required by the §4 matrix rows', async () => {
  for (const user of MOCK_USERS) {
    const client = new MockErpApiClient({ latencyMs: 0 });
    await client.login({ username: user.username, password: user.password });
    const session = (await client.getSession()).data;
    const actual = new Set(session.permissions);
    const expected = expectedPermissionsForRole(user.role);
    assert.deepEqual([...actual].sort(), [...expected].sort(), `role ${user.role}`);

    for (const row of MATRIX_CAPABILITIES) {
      for (const required of row.required) {
        assert.equal(actual.has(required), expected.has(required), `${user.role} / ${row.capability} -> ${required}`);
      }
    }
  }
});
