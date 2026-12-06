import test from 'node:test';
import assert from 'node:assert/strict';
import {
  REPAIR_BILLING_LABELS_AR,
  validateAddRepairLineInput,
  validateCreateRepairInput,
  validateExclusionInput,
  validateSerialCheckInput,
  etaRequiredActionMessage,
} from '../../src/features/warranty/warrantyHelpers';
import { INITIAL_SERIALS } from '../../src/services/api/mock/fixtures';
import { MockErpApiClient } from '../../src/services/api/mock/MockErpApiClient';
import { isErpApiError } from '../../src/services/api/errors';

test('warrantyHelpers validators', () => {
  assert.equal(validateSerialCheckInput('').valid, false);
  assert.equal(validateSerialCheckInput('DF-1').valid, true);

  assert.equal(validateCreateRepairInput({ serial: '', customerPhone: '010', complaintAr: 'x' }).valid, false);
  assert.equal(validateCreateRepairInput({ serial: 'DF-1', customerPhone: ' ', complaintAr: 'x' }).valid, false);
  assert.equal(validateCreateRepairInput({ serial: 'DF-1', customerPhone: '010', complaintAr: '' }).valid, false);
  assert.equal(validateCreateRepairInput({ serial: 'DF-1', customerPhone: '010', complaintAr: 'صيانة' }).valid, true);

  assert.equal(validateAddRepairLineInput({ lineType: 'SPARE_PART', descriptionAr: 'x', quantity: 1 }).valid, false);
  assert.equal(validateAddRepairLineInput({ lineType: 'SPARE_PART', productId: 'p', descriptionAr: 'x', quantity: 1 }).valid, true);
  assert.equal(validateAddRepairLineInput({ lineType: 'SPARE_PART', productId: 'p', descriptionAr: 'x', quantity: 0 }).valid, false);
  assert.equal(validateAddRepairLineInput({ lineType: 'LABOR', descriptionAr: 'x', quantity: 1 }).valid, true);

  assert.equal(validateExclusionInput({ productOrCategoryId: '', nameAr: 'x', reasonAr: 'y', isActive: true }).valid, false);
  assert.equal(validateExclusionInput({ productOrCategoryId: 'p', nameAr: 'x', reasonAr: 'y', isActive: true }).valid, true);
});

test('etaRequiredActionMessage falls back to mapping when backend message absent', () => {
  assert.equal(etaRequiredActionMessage({ requiredAction: 'RETRY' }), 'الإرسال كان مرفوضاً — أعد إرسال المستند.');
  assert.equal(etaRequiredActionMessage({ requiredAction: 'FIX_DATA' }), 'الإرسال كان مرفوضاً — صحّح بيانات المستند ثم أعد الإرسال.');
  assert.equal(etaRequiredActionMessage({ requiredAction: 'CANCEL_AND_REISSUE' }), 'الإرسال كان مرفوضاً — ألغِ المستند وأصدر مستنداً جديداً.');
  assert.equal(etaRequiredActionMessage({ requiredAction: 'NONE' }), 'لا حاجة لإجراء إضافي.');
  assert.equal(
    etaRequiredActionMessage({ requiredAction: 'RETRY', requiredActionMessageAr: 'راجع الحالة.' }),
    'راجع الحالة.',
  );
});

test('REPAIR_BILLING_LABELS_AR exposes free vs paid labels', () => {
  assert.equal(REPAIR_BILLING_LABELS_AR.FREE_WARRANTY, 'مجانية (ضمان)');
  assert.equal(REPAIR_BILLING_LABELS_AR.PAID_OUT_OF_WARRANTY, 'مدفوع — خارج الضمان');
});

test('MockErpApiClient M5 warranty check, repair order lifecycle and ETA retry', async () => {
  const client = new MockErpApiClient({ latencyMs: 0 });
  await client.login({ username: 'owner', password: '123' });

  const checkRes = await client.checkWarranty(INITIAL_SERIALS[0].serial);
  assert.ok(checkRes.data.found, 'serial must be found');
  const serial = INITIAL_SERIALS[0].serial;

  const createRepairRes = await client.createRepairOrder({
    serial,
    customerPhone: '0100000000',
    complaintAr: 'عطل تشغيل',
    idempotencyKey: 'rep-key-1',
  });
  assert.ok(createRepairRes.data.status === 'OPEN');
  const repair = createRepairRes.data;

  // Add a labor line while the serial is in warranty -> FREE_WARRANTY
  const addLineRes = await client.addRepairLine(repair.id, {
    lineType: 'LABOR',
    descriptionAr: 'عمل الصيانة',
    quantity: 1,
  });
  assert.equal(addLineRes.data.lines[0].billingType, 'FREE_WARRANTY');
  assert.equal(addLineRes.data.totalFreeValueEgp > 0, true);

  // Add a spare part line for an excluded product -> PAID_EXCLUDED (not free)
  const excludedProduct = 'comp-cmp-05';
  const addPartRes2 = await client.addRepairLine(repair.id, {
    lineType: 'SPARE_PART',
    productId: excludedProduct,
    descriptionAr: 'جزء مخصص',
    quantity: 1,
  });
  assert.equal(addPartRes2.data.lines[1].billingType, 'PAID_EXCLUDED');

  // Close the repair: has payable lines -> INVOICED
  const closeRes = await client.closeRepairOrder(repair.id, 'rep-key-close-1');
  assert.equal(closeRes.data.status, 'INVOICED');

  // Exclusions list works for owner; update requires warranty.exclusions.edit (owner has it)
  const exclRes = await client.listWarrantyExclusions();
  assert.ok(Array.isArray(exclRes.data));

  // ETA submissions and retry
  const etaRes = await client.listEtaSubmissions();
  assert.ok(Array.isArray(etaRes.data));
  if (etaRes.data.length > 0) {
    const row = etaRes.data[0];
    const retryRes = await client.retryEtaSubmission(row.documentType, row.documentId, 'eta-key-1');
    assert.equal(retryRes.data.status, 'SENT');
  }

  // Reversal options + preview + create return (owner has returns.approve)
  const reversalRes = await client.getReversalOptions('ORDER', 'ord-142');
  assert.ok(reversalRes.data.allowedActions.includes('RETURN_AND_CREDIT_NOTE'));
  const previewRes = await client.previewReturn({
    documentType: 'ORDER',
    documentId: 'so-1',
    action: 'RETURN_AND_CREDIT_NOTE',
    serials: [],
    reasonCode: 'OTHER',
  });
  assert.ok(previewRes.data);
  const returnRes = await client.createReturn({
    documentType: 'ORDER',
    documentId: 'so-1',
    action: 'RETURN_AND_CREDIT_NOTE',
    serials: [],
    reasonCode: 'OTHER',
    disposition: 'RESTOCK_SHOWROOM',
    idempotencyKey: 'ret-key-1',
  });
  assert.ok(returnRes.data.returnId);
});

test('MockErpApiClient M5 updateWarrantyExclusion requires warranty.exclusions.edit', async () => {
  const client = new MockErpApiClient({ latencyMs: 0 });
  await client.login({ username: 'manager', password: '123' });
  await assert.rejects(
    () => client.updateWarrantyExclusion(null, { productOrCategoryId: 'p', nameAr: 'n', reasonAr: 'r', isActive: true }),
    (err: unknown) => isErpApiError(err),
  );
});
