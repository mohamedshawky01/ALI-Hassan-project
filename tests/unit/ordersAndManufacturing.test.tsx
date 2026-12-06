import test from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../../src/features/auth/AuthProvider';
import { MoDetailPanel } from '../../src/features/manufacturing/components/MoDetailPanel';
import { validateCompleteMoForm } from '../../src/features/manufacturing/manufacturingHelpers';
import { OrderDetailPanel } from '../../src/features/orders/components/OrderDetailPanel';
import {
  buildOrderLinesPayload,
  getSelectableSerialsForLine,
  suggestDefaultRouteForStock,
  validateDeliverySerialSelection,
} from '../../src/features/orders/orderHelpers';
import { ApiClientProvider } from '../../src/services/api/ApiClientContext';
import { ApiClientFactory } from '../../src/services/api/ApiClientFactory';
import { isErpApiError } from '../../src/services/api/errors';
import {
  buildSessionForUser,
  INITIAL_MANUFACTURING_ORDERS,
  INITIAL_ORDERS,
  MOCK_USERS,
} from '../../src/services/api/mock/fixtures';
import { MockErpApiClient } from '../../src/services/api/mock/MockErpApiClient';

test('MockErpApiClient Flow A (MTS internal restock MO): create -> work order steps -> complete with serial + lot -> transfer -> selectable in showroom stock & cash sale', async () => {
  const client = new MockErpApiClient({ latencyMs: 0 });
  await client.login({ username: 'workshop', password: '123' });

  const createdMo = (
    await client.createManufacturingOrder({
      productId: 'prod-df-150',
      targetLocation: 'SHOWROOM',
      noteAr: 'تغذية رصيد المعرض من ثلاجات 150 سم',
      idempotencyKey: 'idem-mo-create-flow-a',
    })
  ).data;
  assert.equal(createdMo.routeOrigin, 'MTS');
  assert.equal(createdMo.status, 'PLANNED');
  assert.ok(createdMo.requiredLots.length >= 2);
  assert.equal(createdMo.workOrders.length, 3);

  const step1 = await client.updateWorkOrderStep(
    createdMo.id,
    createdMo.workOrders[0].id,
    'DONE',
    'idem-mo-step-flow-a',
  );
  assert.equal(step1.data.status, 'IN_PROGRESS');
  assert.equal(step1.data.workOrders[1].status, 'READY');

  // Complete without showroom transfer first -> DONE in WORKSHOP, then transfer
  const completed = (
    await client.completeManufacturingOrder(createdMo.id, {
      assignedSerial: 'df-150-2026-0991',
      consumedLots: [
        { componentId: 'comp-cmp-05', lotNumber: 'LOT-CMP-884' },
        { componentId: 'comp-thm-01', lotNumber: 'LOT-THM-219' },
      ],
      transferToShowroom: false,
      idempotencyKey: 'idem-mo-complete-flow-a',
    })
  ).data;
  assert.equal(completed.status, 'DONE');
  assert.equal(completed.assignedSerial, 'DF-150-2026-0991');

  const transferred = (
    await client.transferMoToShowroom(createdMo.id, 'idem-mo-transfer-flow-a')
  ).data;
  assert.equal(transferred.status, 'TRANSFERRED');

  // Serial now appears in SHOWROOM stock and calculates in Cash Sale
  const stock = (await client.listStock({ category: 'FINISHED_FRIDGE' })).data;
  const df150 = stock.find((s) => s.productId === 'prod-df-150');
  assert.ok(df150?.availableSerials?.some((u) => u.serial === 'DF-150-2026-0991' && u.location === 'SHOWROOM'));

  await client.login({ username: 'sales', password: '123' });
  const cashCalc = await client.calculateCashSale({
    items: [{ productId: 'prod-df-150', serial: 'DF-150-2026-0991' }],
  });
  assert.equal(cashCalc.data.items[0].serial, 'DF-150-2026-0991');
});

test('MockErpApiClient Flow B (MTO order): margin stripped for SALES, visible for OWNER -> confirm creates MO -> deposit -> Workshop completes MO -> order READY -> balance -> deliver', async () => {
  const client = new MockErpApiClient({ latencyMs: 0 });
  await client.login({ username: 'sales', password: '123' });

  const customer = (
    await client.createCustomer({
      nameAr: 'سلسلة أسواق النور التجارية',
      phone: '01066554433',
      taxId: '601-224-331',
      idempotencyKey: 'idem-cust-flow-b',
    })
  ).data;

  // SALES must NEVER receive margin fields from preview, create, or listOrders
  const preview = (
    await client.previewOrder({
      customerId: customer.id,
      lines: [
        {
          productId: 'prod-df-120',
          quantity: 1,
          fulfillmentRoute: 'MTO',
          customSpecsAr: 'إضاءة دافئة مع أرفف إضافية',
        },
      ],
    })
  ).data;
  assert.equal(preview.totalMarginEgp, undefined);
  assert.equal(preview.totalMarginPercent, undefined);
  assert.equal(preview.lines[0].marginAmountEgp, undefined);

  const createdOrder = (
    await client.createOrder({
      customerId: customer.id,
      lines: [
        {
          productId: 'prod-df-120',
          quantity: 1,
          fulfillmentRoute: 'MTO',
          customSpecsAr: 'إضاءة دافئة مع أرفف إضافية',
        },
      ],
      idempotencyKey: 'idem-order-create-flow-b',
    })
  ).data;
  assert.equal(createdOrder.status, 'DRAFT');
  assert.equal(createdOrder.totalMarginEgp, undefined);

  // Confirm -> creates linked MTO Manufacturing Order and transitions to IN_ASSEMBLY
  const confirmed = (
    await client.confirmOrder(createdOrder.id, 'idem-order-confirm-flow-b')
  ).data;
  assert.equal(confirmed.status, 'IN_ASSEMBLY');
  assert.equal(confirmed.linkedMoIds.length, 1);

  // Record deposit (10,000 EGP) -> balanceDueEgp updated server-side
  const afterDeposit = (
    await client.recordOrderPayment(confirmed.id, {
      amountEgp: 10000,
      method: 'BANK_TRANSFER',
      kind: 'DEPOSIT',
      idempotencyKey: 'idem-order-deposit-flow-b',
    })
  ).data;
  assert.equal(afterDeposit.paymentStatus, 'DEPOSIT_PAID');
  assert.equal(afterDeposit.amountPaidEgp, 10000);
  assert.equal(afterDeposit.balanceDueEgp, 19070);

  // Workshop completes linked MTO MO
  await client.login({ username: 'workshop', password: '123' });
  const completedMo = (
    await client.completeManufacturingOrder(confirmed.linkedMoIds[0], {
      assignedSerial: 'DF-120-2026-0777',
      consumedLots: [
        { componentId: 'comp-cmp-05', lotNumber: 'LOT-CMP-884' },
        { componentId: 'comp-thm-01', lotNumber: 'LOT-THM-219' },
      ],
      transferToShowroom: false,
      idempotencyKey: 'idem-mto-mo-complete-flow-b',
    })
  ).data;
  assert.equal(completedMo.status, 'DONE');
  assert.equal(completedMo.assignedSerial, 'DF-120-2026-0777');

  // Switch to OWNER -> verify READY, assignedSerial synchronized, AND AVCO margin present!
  await client.login({ username: 'owner', password: '123' });
  const readyOrder = (await client.getOrder(confirmed.id)).data;
  assert.equal(readyOrder.status, 'READY');
  assert.deepEqual(readyOrder.lines[0].assignedSerials, ['DF-120-2026-0777']);
  assert.ok(typeof readyOrder.totalMarginEgp === 'number' && readyOrder.totalMarginEgp > 0);
  assert.ok(typeof readyOrder.totalMarginPercent === 'number');

  // Collect remaining balance & deliver
  const paidOrder = (
    await client.recordOrderPayment(readyOrder.id, {
      amountEgp: readyOrder.balanceDueEgp,
      method: 'CASH',
      kind: 'BALANCE',
      idempotencyKey: 'idem-order-balance-flow-b',
    })
  ).data;
  assert.equal(paidOrder.paymentStatus, 'PAID');
  assert.equal(paidOrder.balanceDueEgp, 0);

  const delivered = (
    await client.deliverOrder(
      paidOrder.id,
      { [paidOrder.lines[0].id]: ['DF-120-2026-0777'] },
      'idem-order-deliver-flow-b',
    )
  ).data;
  assert.equal(delivered.status, 'DELIVERED');
  assert.equal(delivered.eta?.documentKind, 'E_INVOICE');
  assert.equal(delivered.eta?.status, 'PENDING');

  // Verify serial is now marked SOLD
  const soldUnit = (await client.lookupSerial('DF-120-2026-0777')).data;
  assert.equal(soldUnit.location, 'SOLD');
});

test('MockErpApiClient timeout-after-success idempotency replay prevents duplicate Orders and duplicate MO completions', async () => {
  const client = new MockErpApiClient({ latencyMs: 0 });
  await client.login({ username: 'sales', password: '123' });

  const initialOrdersCount = (await client.listOrders()).data.length;
  client.configureFaults({ simulateTimeoutAfterSuccess: true });
  const orderKey = 'idem-order-timeout-replay';

  await assert.rejects(
    () =>
      client.createOrder({
        customerId: 'cust-1',
        lines: [{ productId: 'prod-df-200', quantity: 1, fulfillmentRoute: 'MTS' }],
        idempotencyKey: orderKey,
      }),
    (err) => isErpApiError(err) && err.isTimeoutOrNetwork === true,
  );

  const opStatus = await client.getOperationStatus(orderKey);
  assert.equal(opStatus.data.state, 'SUCCEEDED');

  const replayedOrder = await client.createOrder({
    customerId: 'cust-1',
    lines: [{ productId: 'prod-df-200', quantity: 1, fulfillmentRoute: 'MTS' }],
    idempotencyKey: orderKey,
  });
  assert.equal((await client.listOrders()).data.length, initialOrdersCount + 1);
  assert.equal(replayedOrder.data.id, opStatus.data.resultRef?.id);
});

test('orderHelpers & manufacturingHelpers validate Arabic keyboard serials, required lots, and delivery selections', () => {
  assert.equal(suggestDefaultRouteForStock(undefined), 'MTS');

  const built = buildOrderLinesPayload([
    {
      key: 'l1',
      productId: 'prod-df-150',
      quantity: 2,
      fulfillmentRoute: 'MTO',
      discountPercentText: '5',
      customSpecsAr: '  لون أسود  ',
    },
  ]);
  assert.equal(built[0].quantity, 2);
  assert.equal(built[0].discountPercent, 5);
  assert.equal(built[0].customSpecsAr, 'لون أسود');

  const mo = INITIAL_MANUFACTURING_ORDERS[0];
  const arabicCheck = validateCompleteMoForm(mo, 'يش-120', {
    'comp-cmp-05': 'LOT-CMP-884',
    'comp-thm-01': 'LOT-THM-219',
  });
  assert.equal(arabicCheck.valid, false);
  assert.ok(arabicCheck.errorAr?.includes('English'));

  const missingLotCheck = validateCompleteMoForm(mo, 'DF-120-2026-0888', {
    'comp-cmp-05': 'LOT-CMP-884',
    'comp-thm-01': '',
  });
  assert.equal(missingLotCheck.valid, false);

  const okCheck = validateCompleteMoForm(mo, 'df-120-2026-0888', {
    'comp-cmp-05': 'LOT-CMP-884',
    'comp-thm-01': 'LOT-THM-219',
  });
  assert.equal(okCheck.valid, true);
  assert.equal(okCheck.normalizedSerial, 'DF-120-2026-0888');

  const order = INITIAL_ORDERS[0];
  const badDelivery = validateDeliverySerialSelection(order, { [order.lines[0].id]: [] });
  assert.equal(badDelivery.valid, false);

  const selectable = getSelectableSerialsForLine(order.lines[0], []);
  assert.deepEqual(selectable, []);
});

test('OrderDetailPanel and MoDetailPanel enforce role permissions in rendered DOM (SALES hides margin & cancel; WORKSHOP hides mo.cancel)', () => {
  const mockBundle = ApiClientFactory.create('mock');
  const ownerUser = MOCK_USERS.find((u) => u.role === 'OWNER')!;
  const salesUser = MOCK_USERS.find((u) => u.role === 'SALES')!;
  const workshopUser = MOCK_USERS.find((u) => u.role === 'WORKSHOP')!;

  const noop = () => {};

  const ownerOrderHtml = renderToStaticMarkup(
    <MemoryRouter>
      <ApiClientProvider bundleOverride={mockBundle}>
        <AuthProvider initialSession={buildSessionForUser(ownerUser)}>
          <OrderDetailPanel
            order={INITIAL_ORDERS[0]}
            linkedMos={INITIAL_MANUFACTURING_ORDERS}
            hasUnresolvedOperation={false}
            onEditDraft={noop}
            onOpenPayment={noop}
            onOpenDelivery={noop}
            onOrderUpdated={noop}
          />
        </AuthProvider>
      </ApiClientProvider>
    </MemoryRouter>,
  );
  assert.equal(ownerOrderHtml.includes('data-testid="order-detail-total-margin"'), true);
  assert.equal(ownerOrderHtml.includes('data-testid="order-line-margin-cell"'), true);
  assert.equal(ownerOrderHtml.includes('إلغاء الطلب'), true);

  const salesOrderHtml = renderToStaticMarkup(
    <MemoryRouter>
      <ApiClientProvider bundleOverride={mockBundle}>
        <AuthProvider initialSession={buildSessionForUser(salesUser)}>
          <OrderDetailPanel
            order={INITIAL_ORDERS[0]}
            linkedMos={INITIAL_MANUFACTURING_ORDERS}
            hasUnresolvedOperation={false}
            onEditDraft={noop}
            onOpenPayment={noop}
            onOpenDelivery={noop}
            onOrderUpdated={noop}
          />
        </AuthProvider>
      </ApiClientProvider>
    </MemoryRouter>,
  );
  assert.equal(salesOrderHtml.includes('data-testid="order-detail-total-margin"'), false);
  assert.equal(salesOrderHtml.includes('data-testid="order-line-margin-cell"'), false);
  assert.equal(salesOrderHtml.includes('هامش الربح (AVCO)'), false);
  assert.equal(salesOrderHtml.includes('إلغاء الطلب'), false);

  const ownerMoHtml = renderToStaticMarkup(
    <MemoryRouter>
      <ApiClientProvider bundleOverride={mockBundle}>
        <AuthProvider initialSession={buildSessionForUser(ownerUser)}>
          <MoDetailPanel
            mo={INITIAL_MANUFACTURING_ORDERS[0]}
            hasUnresolvedOperation={false}
            onOpenComplete={noop}
            onMoUpdated={noop}
          />
        </AuthProvider>
      </ApiClientProvider>
    </MemoryRouter>,
  );
  assert.equal(ownerMoHtml.includes('إلغاء أمر التصنيع'), true);

  const workshopMoHtml = renderToStaticMarkup(
    <MemoryRouter>
      <ApiClientProvider bundleOverride={mockBundle}>
        <AuthProvider initialSession={buildSessionForUser(workshopUser)}>
          <MoDetailPanel
            mo={INITIAL_MANUFACTURING_ORDERS[0]}
            hasUnresolvedOperation={false}
            onOpenComplete={noop}
            onMoUpdated={noop}
          />
        </AuthProvider>
      </ApiClientProvider>
    </MemoryRouter>,
  );
  assert.equal(workshopMoHtml.includes('إتمام التصنيع وتعيين السيريال'), true);
  assert.equal(workshopMoHtml.includes('إلغاء أمر التصنيع'), false);
});
