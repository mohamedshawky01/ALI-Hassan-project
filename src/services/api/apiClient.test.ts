import test from 'node:test';
import assert from 'node:assert/strict';
import { isErpApiError } from './errors';
import { HttpOdooBffClient } from './http/HttpOdooBffClient';
import { MockErpApiClient } from './mock/MockErpApiClient';

test('MockErpApiClient strips cost and margin DTO fields when role lacks permission', async () => {
  const client = new MockErpApiClient({ latencyMs: 0 });

  await client.login({ username: 'owner', password: '123' });
  const ownerStock = await client.listStock({ category: 'FINISHED_FRIDGE' });
  const ownerOrders = await client.listOrders();
  assert.ok(ownerStock.data[0].unitCostAvcoEgp !== undefined);
  assert.ok(ownerOrders.data[0].totalMarginEgp !== undefined);
  assert.ok(ownerOrders.data[0].lines[0].marginAmountEgp !== undefined);

  await client.login({ username: 'sales', password: '123' });
  const salesStock = await client.listStock({ category: 'FINISHED_FRIDGE' });
  const salesOrders = await client.listOrders();
  assert.equal(salesStock.data[0].unitCostAvcoEgp, undefined);
  assert.equal(salesOrders.data[0].totalMarginEgp, undefined);
  assert.equal(salesOrders.data[0].lines[0].marginAmountEgp, undefined);

  await client.login({ username: 'workshop', password: '123' });
  const workshopStock = await client.listStock({ category: 'FINISHED_FRIDGE' });
  assert.equal(workshopStock.data[0].unitCostAvcoEgp, undefined);
  await assert.rejects(
    () => client.calculateCashSale({ items: [{ productId: 'prod-df-150', serial: 'DF-150-2026-0412' }] }),
    (err) => isErpApiError(err) && err.code === 'FORBIDDEN',
  );
});

test('MockErpApiClient fault toggles simulate timeout-after-success and recover via getOperationStatus', async () => {
  const client = new MockErpApiClient({ latencyMs: 0, simulateTimeoutAfterSuccess: true });
  await client.login({ username: 'owner', password: '123' });

  const idemKey = 'idem-test-timeout-1';
  await assert.rejects(
    () => client.confirmOrder('ord-143', idemKey),
    (err) => isErpApiError(err) && err.isTimeoutOrNetwork === true,
  );

  const statusRes = await client.getOperationStatus(idemKey);
  assert.equal(statusRes.data.state, 'SUCCEEDED');
  assert.equal(statusRes.data.resultRef?.id, 'ord-143');
});

test('HttpOdooBffClient stub throws not implemented', async () => {
  const httpClient = new HttpOdooBffClient();
  await assert.rejects(() => httpClient.getDashboard(), /not implemented/);
});
