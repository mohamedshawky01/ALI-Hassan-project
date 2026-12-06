import test from 'node:test';
import assert from 'node:assert/strict';
import { MockErpApiClient } from '../../src/services/api/mock/MockErpApiClient';
import { etaRequiredActionMessage, REPAIR_BILLING_LABELS_AR } from '../../src/features/warranty/warrantyHelpers';

test('getReversalOptions: DRAFT order offers CANCEL_BEFORE_DELIVERY; confirmed order does not; REPAIR with an in-warranty serial offers WARRANTY_REPLACEMENT', async () => {
  const client = new MockErpApiClient({ latencyMs: 0 });
  await client.login({ username: 'owner', password: '123' });

  const draftOpts = (await client.getReversalOptions('ORDER', 'ord-143')).data;
  assert.ok(draftOpts.allowedActions.includes('CANCEL_BEFORE_DELIVERY'));
  assert.ok(draftOpts.allowedActions.includes('RETURN_AND_CREDIT_NOTE'));
  assert.ok(draftOpts.allowedActions.includes('CANCEL_AND_REISSUE'));

  const orderOpts = (await client.getReversalOptions('ORDER', 'ord-142')).data;
  assert.ok(!orderOpts.allowedActions.includes('CANCEL_BEFORE_DELIVERY'));
  assert.ok(orderOpts.allowedActions.includes('RETURN_AND_CREDIT_NOTE'));
  assert.ok(orderOpts.allowedActions.includes('CANCEL_AND_REISSUE'));

  const repairOpts = (await client.getReversalOptions('REPAIR', 'rep-19')).data;
  assert.ok(repairOpts.allowedActions.includes('WARRANTY_REPLACEMENT'));
  assert.ok(repairOpts.allowedActions.includes('RETURN_AND_CREDIT_NOTE'));
});

test('createReturn with WARRANTY_REPLACEMENT returns the replacementSerial and no credit note number', async () => {
  const client = new MockErpApiClient({ latencyMs: 0 });
  await client.login({ username: 'owner', password: '123' });
  const res = await client.createReturn({
    documentType: 'REPAIR',
    documentId: 'rep-19',
    action: 'WARRANTY_REPLACEMENT',
    serials: [],
    reasonCode: 'OTHER',
    disposition: 'RESTOCK_SHOWROOM',
    replacementSerial: 'DF-150-2026-0412',
    idempotencyKey: 'idem-ret-warranty-1',
  });
  assert.equal(res.data.replacementSerial, 'DF-150-2026-0412');
  assert.equal(res.data.creditNoteNumber, undefined);
});

test('updateWorkOrderStep is idempotency-keyed: same key replays without double-applying', async () => {
  const client = new MockErpApiClient({ latencyMs: 0 });
  await client.login({ username: 'workshop', password: '123' });

  const key = 'idem-mo-step-1';
  const first = await client.updateWorkOrderStep('mo-88', 'wo-88-1', 'DONE', key);
  const second = await client.updateWorkOrderStep('mo-88', 'wo-88-1', 'DONE', key);
  assert.equal(second.data.status, first.data.status);
  const status = (await client.getOperationStatus(key)).data;
  assert.equal(status.state, 'SUCCEEDED');
  assert.equal(status.idempotencyKey, key);
});

test('warranty verdicts, repair billing types and REJECTED ETA row', async () => {
  const client = new MockErpApiClient({ latencyMs: 0 });
  await client.login({ username: 'owner', password: '123' });

  const inWarranty = (await client.checkWarranty('DF-150-2026-0412')).data;
  assert.equal(inWarranty.status, 'IN_WARRANTY');
  const notFound = (await client.checkWarranty('NOPE-000')).data;
  assert.equal(notFound.status, 'NOT_FOUND');

  const repairs = (await client.listRepairs()).data;
  assert.ok(repairs.length >= 1);
  const rep = repairs.find((r) => r.id === 'rep-19');
  assert.ok(rep);
  assert.equal(rep.warrantyStatusAtOpen, 'IN_WARRANTY');
  assert.equal(rep.lines[0].billingType, 'FREE_WARRANTY');
  assert.equal(rep.totalFreeValueEgp, 1150);
  assert.ok(Object.keys(REPAIR_BILLING_LABELS_AR).includes('PAID_EXCLUDED'));
  assert.ok(Object.keys(REPAIR_BILLING_LABELS_AR).includes('PAID_OUT_OF_WARRANTY'));

  const etas = (await client.listEtaSubmissions()).data;
  const rejected = etas.find((e) => e.documentId === 'cs-512');
  assert.ok(rejected);
  assert.equal(rejected.eta.status, 'REJECTED');
  assert.ok(rejected.eta.errorMessageAr);
  assert.equal(rejected.eta.requiredAction, 'CANCEL_AND_REISSUE');
  assert.equal(etaRequiredActionMessage(rejected.eta), rejected.eta.requiredActionMessageAr);
});
