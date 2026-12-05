import test from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { PrintDocumentModal } from '../../src/components/PrintDocumentModal';
import { getPrintPolicyView } from '../../src/components/printDocumentUtils';
import {
  detectArabicKeyboardInput,
  filterShowroomSerials,
  isScannerTerminatorKey,
  normalizeSerialInput,
  resolveScannedSerial,
} from '../../src/components/scannerUtils';
import {
  buildFinalizePayloadWithoutKey,
  CASH_SALE_FINALIZE_OP_ID,
  validateCashSaleCheckout,
} from '../../src/features/cash-sale/cashSaleHelpers';
import { isErpApiError } from '../../src/services/api/errors';
import { INITIAL_CASH_SALES, INITIAL_SERIALS } from '../../src/services/api/mock/fixtures';
import { MockErpApiClient } from '../../src/services/api/mock/MockErpApiClient';
import { IdempotencyStore } from '../../src/services/resilience/IdempotencyStore';
import { RequestSequencer } from '../../src/services/resilience/RequestSequencer';

const showroomSerials = INITIAL_SERIALS.filter((s) => s.location === 'SHOWROOM');

test('scannerUtils handles Enter/Tab terminators, Arabic OS keyboard detection, duplicates, and lookup', () => {
  assert.equal(isScannerTerminatorKey('Enter'), true);
  assert.equal(isScannerTerminatorKey('Tab'), true);
  assert.equal(isScannerTerminatorKey('Escape'), false);

  assert.equal(detectArabicKeyboardInput('يش-150-2026-0412'), true);
  assert.equal(detectArabicKeyboardInput('DF-150-2026-0412'), false);
  assert.equal(normalizeSerialInput('  df-150-2026-0412\r\n '), 'DF-150-2026-0412');

  const arabicAttempt = resolveScannedSerial('يش150', showroomSerials, []);
  assert.equal(arabicAttempt.status, 'ARABIC_KEYBOARD');
  if (arabicAttempt.status === 'ARABIC_KEYBOARD') {
    assert.ok(arabicAttempt.messageAr.includes('English'));
  }

  const matched = resolveScannedSerial('df-150-2026-0412\r', showroomSerials, []);
  assert.equal(matched.status, 'MATCHED');
  if (matched.status === 'MATCHED') {
    assert.equal(matched.unit.serial, 'DF-150-2026-0412');
  }

  const duplicate = resolveScannedSerial('DF-150-2026-0412', showroomSerials, ['DF-150-2026-0412']);
  assert.equal(duplicate.status, 'ALREADY_IN_CART');

  const soldSerial = resolveScannedSerial('DF-150-2026-0309', showroomSerials, []);
  assert.equal(soldSerial.status, 'NOT_FOUND');

  const only200 = filterShowroomSerials(showroomSerials, '', '200CM');
  assert.equal(only200.length, 2);
  assert.ok(only200.every((u) => u.sizeVariant === '200CM'));
});

test('PrintDocumentModal honors printState, renders watermark on PRINTABLE_PENDING_ETA, blocks NOT_PRINTABLE, and embeds verbatim qrPayload', () => {
  const validReceipt = INITIAL_CASH_SALES[0]; // PRINTABLE + VALID
  const blockedReceipt = INITIAL_CASH_SALES[1]; // NOT_PRINTABLE + REJECTED
  const pendingReceipt = {
    ...validReceipt,
    id: 'cs-pending-1',
    eta: { ...validReceipt.eta, status: 'PENDING' as const },
    printState: 'PRINTABLE_PENDING_ETA' as const,
    printWatermarkAr: 'قيد الاعتماد الضريبي',
  };

  assert.equal(getPrintPolicyView(validReceipt).canPrint, true);
  assert.equal(getPrintPolicyView(validReceipt).showWatermark, false);

  assert.equal(getPrintPolicyView(pendingReceipt).canPrint, true);
  assert.equal(getPrintPolicyView(pendingReceipt).showWatermark, true);
  assert.equal(getPrintPolicyView(pendingReceipt).watermarkTextAr, 'قيد الاعتماد الضريبي');

  assert.equal(getPrintPolicyView(blockedReceipt).canPrint, false);
  assert.ok(getPrintPolicyView(blockedReceipt).blockedReasonAr?.includes('إلغاء الفاتورة'));

  const pendingHtml = renderToStaticMarkup(
    <PrintDocumentModal isOpen receipt={pendingReceipt} initialFormat="80MM" onClose={() => {}} />,
  );
  assert.equal(pendingHtml.includes('قيد الاعتماد الضريبي'), true);
  assert.equal(pendingHtml.includes(`data-qr-payload="${pendingReceipt.qrPayload}"`), true);
  assert.equal(pendingHtml.includes('<svg'), true);
  assert.equal(pendingHtml.includes('data-print-format="80MM"'), true);

  const a4Html = renderToStaticMarkup(
    <PrintDocumentModal isOpen receipt={validReceipt} initialFormat="A4" onClose={() => {}} />,
  );
  assert.equal(a4Html.includes('data-print-format="A4"'), true);
  assert.equal(a4Html.includes(validReceipt.invoiceNumber), true);

  const blockedHtml = renderToStaticMarkup(
    <PrintDocumentModal isOpen receipt={blockedReceipt} onClose={() => {}} />,
  );
  assert.equal(blockedHtml.includes('الطباعة غير مسموحة لهذا المستند'), true);
  assert.match(blockedHtml, /<button[^>]*disabled=""[^>]*>.*?طباعة المستند/);
});

test('MockErpApiClient enforces cash sale discounts, approval tokens, high-value buyer IDs, serial conflicts, and idempotent timeout recovery', async () => {
  const client = new MockErpApiClient({ latencyMs: 0 });
  await client.login({ username: 'sales', password: '123' });

  // 1. SALES 10% discount -> NEEDS_APPROVAL (> 5%)
  const calcApproval = await client.calculateCashSale({
    items: [{ productId: 'prod-df-150', serial: 'DF-150-2026-0412', discountPercent: 10 }],
  });
  assert.equal(calcApproval.data.discountStatus, 'NEEDS_APPROVAL');

  await assert.rejects(
    () =>
      client.finalizeCashSale({
        items: [{ productId: 'prod-df-150', serial: 'DF-150-2026-0412', discountPercent: 10 }],
        calculationId: calcApproval.data.calculationId,
        paymentMethod: 'CASH',
        amountPaidEgp: calcApproval.data.grandTotalInclVatEgp,
        idempotencyKey: 'idem-needs-approval-fail',
      }),
    (err) => isErpApiError(err) && err.code === 'APPROVAL_REQUIRED',
  );

  // 2. SALES 60% discount -> EXCEEDS_LIMIT -> DISCOUNT_LIMIT_EXCEEDED
  const calcExceeds = await client.calculateCashSale({
    items: [{ productId: 'prod-df-150', serial: 'DF-150-2026-0412', discountPercent: 60 }],
  });
  assert.equal(calcExceeds.data.discountStatus, 'EXCEEDS_LIMIT');
  await assert.rejects(
    () =>
      client.finalizeCashSale({
        items: [{ productId: 'prod-df-150', serial: 'DF-150-2026-0412', discountPercent: 60 }],
        calculationId: calcExceeds.data.calculationId,
        paymentMethod: 'CASH',
        amountPaidEgp: calcExceeds.data.grandTotalInclVatEgp,
        idempotencyKey: 'idem-exceeds-limit',
      }),
    (err) => isErpApiError(err) && err.code === 'DISCOUNT_LIMIT_EXCEEDED',
  );

  // 3. High-value cart >= 150,000 EGP requires buyer name + Tax/National ID
  const highValueCalc = await client.calculateCashSale({
    items: [
      { productId: 'prod-df-200', serial: 'DF-200-2026-0118' },
      { productId: 'prod-df-200', serial: 'DF-200-2026-0119' },
      { productId: 'prod-df-250', serial: 'DF-250-2026-0041' },
    ],
  });
  assert.equal(highValueCalc.data.buyerDataRequirement, 'REQUIRED');
  assert.ok(highValueCalc.data.grandTotalInclVatEgp >= 150000);

  await assert.rejects(
    () =>
      client.finalizeCashSale({
        items: [
          { productId: 'prod-df-200', serial: 'DF-200-2026-0118' },
          { productId: 'prod-df-200', serial: 'DF-200-2026-0119' },
          { productId: 'prod-df-250', serial: 'DF-250-2026-0041' },
        ],
        calculationId: highValueCalc.data.calculationId,
        customerNameAr: 'اسم بدون رقم ضريبي',
        paymentMethod: 'BANK_TRANSFER',
        amountPaidEgp: highValueCalc.data.grandTotalInclVatEgp,
        idempotencyKey: 'idem-missing-buyer-id',
      }),
    (err) => isErpApiError(err) && err.code === 'VALIDATION',
  );

  // 4. Timeout after success on finalize -> idempotent replay returns same receipt without duplicate sale
  client.configureFaults({ simulateTimeoutAfterSuccess: true });
  const beforeCount = (await client.listCashSales()).data.length;
  const timeoutKey = 'idem-cash-sale-timeout-1';

  await assert.rejects(
    () =>
      client.finalizeCashSale({
        items: [{ productId: 'prod-df-150', serial: 'DF-150-2026-0412', discountPercent: 10 }],
        calculationId: calcApproval.data.calculationId,
        paymentMethod: 'CASH',
        amountPaidEgp: calcApproval.data.grandTotalInclVatEgp,
        approvalToken: 'MGR-123',
        idempotencyKey: timeoutKey,
      }),
    (err) => isErpApiError(err) && err.isTimeoutOrNetwork === true,
  );

  const status = await client.getOperationStatus(timeoutKey);
  assert.equal(status.data.state, 'SUCCEEDED');
  assert.equal(status.data.resultRef?.type, 'CASH_SALE');

  const replayed = await client.finalizeCashSale({
    items: [{ productId: 'prod-df-150', serial: 'DF-150-2026-0412', discountPercent: 10 }],
    calculationId: calcApproval.data.calculationId,
    paymentMethod: 'CASH',
    amountPaidEgp: calcApproval.data.grandTotalInclVatEgp,
    approvalToken: 'MGR-123',
    idempotencyKey: timeoutKey,
  });
  const afterCount = (await client.listCashSales()).data.length;
  assert.equal(afterCount, beforeCount + 1);
  assert.equal(replayed.data.id, status.data.resultRef?.id);
});

test('cashSaleHelpers + IdempotencyStore + RequestSequencer reuse key on retry, rotate on change, and discard stale calc', async () => {
  const client = new MockErpApiClient({ latencyMs: 10 });
  await client.login({ username: 'owner', password: '123' });

  const totals = (
    await client.calculateCashSale({
      items: [{ productId: 'prod-df-150', serial: 'DF-150-2026-0412' }],
    })
  ).data;

  const store = new IdempotencyStore({ disableIndexedDb: true });
  const baseLines = [
    {
      productId: 'prod-df-150',
      serial: 'DF-150-2026-0412',
      productNameAr: 'ثلاجة عرض 150 سم',
      sizeVariant: '150CM' as const,
    },
  ];
  const baseBuyer = {
    customerNameAr: '',
    customerPhone: '',
    customerTaxId: '',
    customerNationalId: '',
  };

  const payloadA = buildFinalizePayloadWithoutKey({
    lines: baseLines,
    orderDiscountText: '',
    totals,
    buyer: baseBuyer,
    paymentMethod: 'CASH',
    amountPaidCustomText: '',
    approvalToken: '',
  });
  const payloadB = buildFinalizePayloadWithoutKey({
    lines: baseLines,
    orderDiscountText: '',
    totals,
    buyer: { ...baseBuyer, customerNameAr: 'عميل جديد' },
    paymentMethod: 'CASH',
    amountPaidCustomText: '',
    approvalToken: '',
  });

  const key1 = store.getOrCreateKey(CASH_SALE_FINALIZE_OP_ID, payloadA, 'بيع نقدي');
  const key2 = store.getOrCreateKey(CASH_SALE_FINALIZE_OP_ID, payloadA, 'بيع نقدي');
  const key3 = store.getOrCreateKey(CASH_SALE_FINALIZE_OP_ID, payloadB, 'بيع نقدي');
  assert.equal(key1, key2);
  assert.notEqual(key1, key3);

  const checkBlocked = validateCashSaleCheckout({
    totals: { ...totals, buyerDataRequirement: 'REQUIRED' },
    isCalculating: false,
    hasUnresolvedOperation: false,
    buyer: baseBuyer,
    canApproveDiscount: true,
    approvalToken: '',
  });
  assert.equal(checkBlocked.canSubmit, false);

  const sequencer = new RequestSequencer();
  const slow = sequencer.run(
    () => new Promise<string>((resolve) => setTimeout(() => resolve('old'), 50)),
  );
  const fast = sequencer.run(async () => 'new');
  const [resSlow, resFast] = await Promise.all([slow, fast]);
  assert.equal(resSlow.status, 'superseded');
  assert.equal(resFast.status, 'ok');
});
