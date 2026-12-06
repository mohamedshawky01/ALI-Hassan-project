import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ADJUSTMENT_REASON_LABELS_AR,
  filterLotConsumedSerials,
  filterSerials,
  lowStockSuggestedRoute,
  parseQty,
  validateInternalTransfer,
  validateStockAdjustment,
} from '../../src/features/inventory/inventoryHelpers';
import type { LotConsumedRow } from '../../src/features/inventory/inventoryHelpers';
import {
  isPoReceivable,
  remainingQty,
  validateCreatePo,
  validateReceivePo,
} from '../../src/features/purchases/purchasesHelpers';
import { INITIAL_STOCK_ITEMS, INITIAL_SERIALS } from '../../src/services/api/mock/fixtures';
import { MockErpApiClient } from '../../src/services/api/mock/MockErpApiClient';
import { ErpApiError, isErpApiError } from '../../src/services/api/errors';

test('inventoryHelpers validateStockAdjustment enforces integer delta and mandatory reason', () => {
  assert.equal(parseQty('abc'), null);
  assert.equal(parseQty('0'), 0);
  assert.equal(parseQty('2.5'), null);
  assert.equal(parseQty('-3'), -3);

  assert.equal(validateStockAdjustment({ qtyDeltaText: 'abc', noteAr: 'x' }).valid, false);
  assert.equal(validateStockAdjustment({ qtyDeltaText: '0', noteAr: 'x' }).valid, false);
  assert.equal(validateStockAdjustment({ qtyDeltaText: '5', noteAr: '  ' }).valid, false);
  const ok = validateStockAdjustment({ qtyDeltaText: '-3', noteAr: 'جرد' });
  assert.equal(ok.valid, true);
  if (ok.valid) assert.equal(ok.qtyDelta, -3);
});

test('inventoryHelpers validateInternalTransfer rules', () => {
  const serialItem = INITIAL_STOCK_ITEMS.find((s) => s.trackingType === 'SERIAL');
  assert.ok(serialItem, 'fixture must include a serial-tracked stock item');
  assert.equal(validateInternalTransfer({ item: null, from: 'SHOWROOM', to: 'WORKSHOP', qtyText: '1', serials: [] }).valid, false);
  assert.equal(validateInternalTransfer({ item: serialItem, from: 'SHOWROOM', to: 'SHOWROOM', qtyText: '1', serials: [] }).valid, false);
  assert.equal(validateInternalTransfer({ item: serialItem, from: 'SHOWROOM', to: 'WORKSHOP', qtyText: '1', serials: [] }).valid, false);
  const serialOk = validateInternalTransfer({ item: serialItem, from: 'SHOWROOM', to: 'WORKSHOP', qtyText: '1', serials: ['DF-150-2026-0412'] });
  assert.equal(serialOk.valid, true);
  if (serialOk.valid) assert.equal(serialOk.qty, 1);
  const lotItem = INITIAL_STOCK_ITEMS.find((s) => s.trackingType === 'LOT');
  assert.ok(lotItem);
  assert.equal(validateInternalTransfer({ item: lotItem, from: 'SHOWROOM', to: 'WORKSHOP', qtyText: '999', serials: [] }).valid, false);
});

test('inventoryHelpers serial and lot trace filters', () => {
  const filtered = filterSerials(INITIAL_SERIALS.slice(0, 4), 'ALL', INITIAL_SERIALS[0].serial.slice(0, 6).toUpperCase());
  assert.ok(filtered.length > 0);
  const rows = [
    { serial: 'S1', moNumber: 'MO-1', consumedAt: 'x', currentLocation: 'SHOWROOM' },
    { serial: 'S2', moNumber: 'MO-1', consumedAt: 'x', currentLocation: 'SOLD' },
  ] as LotConsumedRow[];
  assert.equal(filterLotConsumedSerials(rows, 'ALL').length, 2);
  assert.equal(filterLotConsumedSerials(rows, 'SHOWROOM').length, 1);
  assert.equal(filterLotConsumedSerials(rows, 'SOLD').length, 1);
});

test('lowStockSuggestedRoute builds manufacturing/purchases shortcuts', () => {
  const notLow = INITIAL_STOCK_ITEMS.find((s) => !s.isLowStock);
  assert.ok(notLow);
  assert.equal(lowStockSuggestedRoute(notLow!), null);
  const lowFridge = INITIAL_STOCK_ITEMS.find((s) => s.isLowStock && s.category === 'FINISHED_FRIDGE');
  if (lowFridge) {
    const route = lowStockSuggestedRoute(lowFridge);
    assert.equal(route?.route, `/manufacturing?newMo=1&productId=${encodeURIComponent(lowFridge.productId)}`);
  }
  const lowRaw = INITIAL_STOCK_ITEMS.find((s) => s.isLowStock && s.category !== 'FINISHED_FRIDGE');
  if (lowRaw) {
    const route = lowStockSuggestedRoute(lowRaw);
    assert.equal(route?.route, `/purchases?newPo=1&productId=${encodeURIComponent(lowRaw.productId)}`);
  }
});

test('purchasesHelpers receive validation requires lot for LOT lines and bounded quantities', () => {
  assert.equal(remainingQty({ orderedQty: 5, receivedQty: 2 }), 3);
  const po = {
    id: 'po-1',
    poNumber: 'PO-2026-0001',
    supplierId: 'sup-1',
    supplierNameAr: 'مورد',
    status: 'SENT' as const,
    expectedDate: '',
    totalAmountEgp: 0,
    lines: [
      { lineId: 'l1', productId: 'comp-cmp-05', productNameAr: 'مضاد', trackingType: 'LOT' as const, orderedQty: 5, receivedQty: 0, unitCostEgp: 100, lineTotalEgp: 500 },
      { lineId: 'l2', productId: 'prod-df-150', productNameAr: 'ثلاجة', trackingType: 'NONE' as const, orderedQty: 2, receivedQty: 0, unitCostEgp: 900, lineTotalEgp: 1800 },
    ],
  };
  const noLot = validateReceivePo(po, { l1: { qtyText: '2', lotNumber: '' } });
  assert.equal(noLot.valid, false);
  assert.ok(noLot.errorAr?.includes('رقم اللوط'));
  const arabicLot = validateReceivePo(po, { l1: { qtyText: '2', lotNumber: 'لوط-1' } });
  assert.equal(arabicLot.valid, false);
  const overQty = validateReceivePo(po, { l1: { qtyText: '9', lotNumber: 'LOT-1' }, l2: { qtyText: '9', lotNumber: '' } });
  assert.equal(overQty.valid, false);
  const ok = validateReceivePo(po, { l1: { qtyText: '2', lotNumber: 'LOT-CMP-005' }, l2: { qtyText: '1', lotNumber: '' } });
  assert.equal(ok.valid, true);
  if (ok.valid) assert.equal(ok.lines?.length, 2);
  assert.equal(ok && ok.lines ? ok.lines[0].lotNumber : undefined, 'LOT-CMP-005');
  assert.equal(validateReceivePo(po, {}).valid, false);
  assert.equal(validateCreatePo('', [{ key: 'k', productId: 'p', qtyText: '1' }]).valid, false);
  assert.equal(validateCreatePo('sup-1', []).valid, false);
  assert.equal(isPoReceivable({ ...po, status: 'RECEIVED' }), false);
  assert.equal(isPoReceivable({ ...po, status: 'SENT' }), true);
  assert.equal(ADJUSTMENT_REASON_LABELS_AR.COUNT_CORRECTION, 'تصحيح جرد');
});

test('MockErpApiClient M4: receive PO with lots, then MO requiredLots expose received lots; transfer serial moves location; adjustStock requires reason', async () => {
  const client = new MockErpApiClient({ latencyMs: 0 });
  await client.login({ username: 'owner', password: '123' });

  const poList = (await client.listPurchases()).data;
  const po = poList.find((p) => p.poNumber === 'PO-2026-0031');
  assert.ok(po, 'PO-2026-0031 must exist');
  const lotLines = po.lines.filter((l) => l.trackingType === 'LOT');
  assert.ok(lotLines.length > 0);
  const received = await client.receivePurchaseOrder(po.id, {
    idempotencyKey: 'idem-po-receive-m4',
    lines: lotLines.map((l) => ({
      lineId: l.lineId,
      qtyToReceive: l.orderedQty - l.receivedQty,
      lotNumber: l.productId === 'comp-cmp-05' ? 'LOT-CMP-005' : 'LOT-THM-005',
    })),
  });
  assert.equal(received.data.status, 'RECEIVED');

  // Create an MO and confirm requiredLots for raw components expose the received lots
  const createdMo = (await client.createManufacturingOrder({
    productId: 'prod-df-150',
    targetLocation: 'SHOWROOM',
    noteAr: 'تحديث المخزون',
    idempotencyKey: 'idem-mo-create-m4',
  })).data;
  const mls = (await client.listManufacturingOrders()).data;
  const mo = mls.find((m) => m.id === createdMo.id);
  assert.ok(mo, 'MO must be listed');
  const cmpReq = mo.requiredLots.find((r) => r.componentId === 'comp-cmp-05');
  assert.ok(cmpReq, 'requiredLots must include comp-cmp-05');
  assert.ok(cmpReq.availableLots.some((l) => l.lotNumber === 'LOT-CMP-005'));

  // transferStock with serials moves them to the destination location
  const serial = INITIAL_SERIALS.find((s) => s.location === 'SHOWROOM')!;
  const stockBefore = (await client.listStock({})).data.find((s) => s.productId === serial.productId);
  assert.ok(stockBefore);
  const moved = await client.transferStock({
    productId: serial.productId,
    from: 'SHOWROOM',
    to: 'WORKSHOP',
    serials: [serial.serial],
    idempotencyKey: 'idem-transfer-m4',
  });
  assert.equal(moved.data.qtyShowroom + moved.data.qtyWorkshop, stockBefore.qtyTotal);
  const stockAfter = (await client.listStock({})).data.find((s) => s.productId === serial.productId);
  assert.ok(stockAfter?.availableSerials?.some((u) => u.serial === serial.serial && u.location === 'WORKSHOP'));

  // adjustStock without reason must throw
  await assert.rejects(
    () =>
      client.adjustStock({
        productId: serial.productId,
        location: 'SHOWROOM',
        qtyDelta: 1,
        reasonCode: 'OTHER',
        noteAr: '',
        idempotencyKey: 'idem-adjust-m4',
      }),
    (err: unknown) => isErpApiError(err) && (err as ErpApiError).code === 'VALIDATION',
  );
});
