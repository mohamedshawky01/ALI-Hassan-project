import test from 'node:test';
import assert from 'node:assert/strict';
import { IdempotencyStore, type StorageAdapter } from './IdempotencyStore';

class FakeStorage implements StorageAdapter {
  private map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
}

test('IdempotencyStore reuses key on retry with identical payload and rotates on change', () => {
  const storage = new FakeStorage();
  const store = new IdempotencyStore({ storage, disableIndexedDb: true });

  const key1 = store.getOrCreateKey('cash-sale-1', { items: ['DF-150-2026-0412'], total: 36480 }, 'بيع نقدي');
  const key2 = store.getOrCreateKey('cash-sale-1', { total: 36480, items: ['DF-150-2026-0412'] }, 'بيع نقدي');
  assert.equal(key1, key2, 'Key must be reused for identical payload regardless of key order');

  const key3 = store.getOrCreateKey('cash-sale-1', { items: ['DF-150-2026-0412', 'DF-200-2026-0118'], total: 84930 }, 'بيع نقدي');
  assert.notEqual(key3, key1, 'Key must rotate when payload changes');
});

test('IdempotencyStore preserves unknown-outcome operations across refresh and clears on resolve', () => {
  const storage = new FakeStorage();
  const storeA = new IdempotencyStore({ storage, disableIndexedDb: true });

  storeA.getOrCreateKey('mo-complete-88', { serial: 'DF-120-2026-0001' }, 'إتمام تصنيع');
  storeA.markInFlight('mo-complete-88');
  storeA.markUnknownOutcome('mo-complete-88', 'إتمام تصنيع');

  // Simulate page reload into a new store instance backed by same sessionStorage
  const storeB = new IdempotencyStore({ storage, disableIndexedDb: true });
  const unresolved = storeB.getUnresolvedOperations();
  assert.equal(unresolved.length, 1);
  assert.equal(unresolved[0].operationId, 'mo-complete-88');
  assert.equal(unresolved[0].status, 'UNKNOWN_OUTCOME');

  storeB.markResolved('mo-complete-88');
  assert.equal(storeB.getUnresolvedOperations().length, 0);
});
