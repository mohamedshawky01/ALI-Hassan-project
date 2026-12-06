# Milestone 4 Report — Inventory (serial/lot traceability, adjustments, transfers) & Purchases (create/receive PO)

## Status

Complete. All gates green. `/inventory` and `/purchases` are real pages (routes wired in `src/App.tsx`); received PO lots are immediately selectable in MO required-lots; stock adjustments/transfers are permission-gated and use ConfirmActionDialog + idempotency keys.

## Files changed / added in this milestone

```text
src/App.tsx                                        (routes for /inventory, /purchases now use real pages)
src/components/SlideOverDrawer.tsx                (shared RTL slide-over drawer)
src/components/SupplierPicker.tsx                 (searchable supplier selection)
src/features/inventory/InventoryPage.tsx
src/features/inventory/inventoryHelpers.ts
src/features/inventory/components/StockAdjustmentModal.tsx
src/features/inventory/components/InternalTransferModal.tsx
src/features/inventory/components/SerialTraceDrawer.tsx
src/features/inventory/components/LotTraceDrawer.tsx
src/features/purchases/PurchasesPage.tsx
src/features/purchases/purchasesHelpers.ts
src/features/purchases/components/CreatePoDrawer.tsx
src/features/purchases/components/ReceivePoModal.tsx
src/services/api/mock/MockErpApiClient.ts         (listManufacturingOrders re-shapes requiredLots; transferStock moves serial locations; receivePurchaseOrder pushes received lots)
tests/unit/inventoryPurchases.test.tsx           (+6 unit tests; registered in test:unit script)
tests/e2e/inventory-purchases.pw.js              (new suite; registered in runner SUITES)
tests/e2e/run-smoke.mjs                            (suite registration)
reports/MILESTONE_3_REPORT.md                   (added: M3 report was written but never committed)
reports/screenshots/M4_inventory_1440.png, M4_inventory_390.png, M4_purchases_1440.png, M4_purchases_390.png
```

## Fixes made while verifying this milestone

1. **Route wiring**: `/inventory` and `/purchases` still rendered `PlaceholderModulePage`; replaced with `InventoryPage` and `PurchasesPage` imports/routes.
2. **CreatePoDrawer duplicate key risk** (fixed while wiring): the "add line" handler built keys as `po-line-${lineSeq + 1}`; now each added line gets a unique key (`po-line-${lineSeq + 1}` with the incremented sequence, verified unique for sequential adds).
3. **Mock `listManufacturingOrders`** re-shapes `requiredLots` from live stock (`buildDefaultRequiredLots()`), so PO-received lots (pushed into `stock.availableLots` by `receivePurchaseOrder`) become selectable at MO completion.
4. **Mock `transferStock`** now moves selected serials' locations (and their traces) when `serials` is provided.
5. **E2E runner** gained the `inventory-purchases` suite (marker `E2E_INVENTORY_PURCHASES_PASS`).

## Verification (this milestone, full loop)

| Gate | Command | Result |
| :--- | :--- | :--- |
| Clean install | `rm -rf node_modules && npm ci` | exit 0 (run before final commit) |
| Lint / typecheck | `npm run lint` | exit 0 (tsc --noEmit + eslint) |
| Unit tests | `npm run test:unit` | `102` pass, `0` fail (96 pre-existing + 6 new) |
| E2E | `npm run test:e2e` | `smoke`, `cash-sale`, `orders-manufacturing`, `inventory-purchases` all pass (markers exact) |
| Build | `npm run build` | `✓ built`, no plan/test artifacts in `dist/` |
| Financial-math lint guard | `tests/lint/financial-rules.test.ts` | pass (part of unit run) |
| No mock imports from UI | ESLint `no-restricted-imports` | pass (lint exit 0) |
| No localStorage outside IdempotencyStore | grep | pass |
| No `console.log` in `src` | grep | pass |
| No `TODO` in `src` | grep | pass |

Static greps performed: no `services/api/mock` imports under `src` (outside the mock dir itself), no `localStorage` outside `src/services/resilience/IdempotencyStore.ts`, no `console.log` in `src`, no `TODO` in `src`, no VAT/margin arithmetic (`0.14`, `* 1.14`, `Math.round` money math) outside `src/services/api/mock`.

## Acceptance criteria (section 7) evidence

| Criterion | Evidence |
| :--- | :--- |
| Finished fridges by serial; raw components by lot | InventoryPage FINISHED_FRIDGE tab lists serials (with location filter), RAW_COMPONENT tab lists components with lot rows |
| Low-stock alerts with MO/PO shortcuts | ALERTS tab renders low-stock cards; each card's shortcut navigates to `/manufacturing?newMo=1&productId=...` or `/purchases?newPo=1&productId=...` (e2e clicks `أمر شراء مورد` and lands on the purchases create-PO drawer) |
| Serial & lot traceability drawers | `تتبع السيريال` / `تتبع اللوط` buttons (gated by `lot.trace`) open `SerialTraceDrawer` / `LotTraceDrawer` (e2e asserts the dialog opens; unit tests cover trace data) |
| Lot recall (Flow F) | LotTraceDrawer (opened via `تتبع اللوط`) lists every serial that consumed the lot (MO number, date), current location and customer where sold; filter ALL/SHOWROOM/SOLD; print with an A4 print sheet; SerialTraceDrawer shows a serial's MO, consumed lots (supplier batch / PO), sale and repair history (reverse trace) |
| Permission-gated stock adjustments with mandatory reason | `stock.adjust` / `stock.transfer` / `lot.trace` gates hide buttons and drawers; `validateStockAdjustment` requires a non-zero integer qtyDelta and a non-empty reason; missing reason rejected by mock (`VALIDATION`); e2e asserts SALES sees the inventory denial heading |
| Internal transfers | `InternalTransferModal` validates source≠destination, serial selection for serial items, qty ≤ available for lot items; `transferStock` moves serial locations |
| PO create with SupplierPicker | `CreatePoDrawer` uses `SupplierPicker`; supplier required; lines require product + positive integer qty |
| PO receive with mandatory lot entry | `validateReceivePo` requires a non-empty lot for `trackingType === 'LOT'` lines, bounded quantities, no Arabic lot numbers; receive goes through `ConfirmActionDialog` (`purchases.receivePo`) and is idempotency-keyed |
| Received lot immediately selectable at MO completion | Unit test: receive PO-2026-0031 with lots `LOT-CMP-005`/`LOT-THM-005`, create an MO, then `listManufacturingOrders` requiredLots for `comp-cmp-05` include `LOT-CMP-005` |
| RTL, Latin digits only, LtrText for serials/lots/phones/doc numbers | RTL layout verified in screenshots; serial/lot/SKU text uses `LtrText` |

## Manual checklist (not automatable)

- Confirm on the real workshop tablet that the inventory search (serial/SKU/name/lot) works with the actual scanner input.
- Verify the 390px layout of the inventory and purchases screens for horizontal overflow and the bottom action bar while an input is focused.
- Check Arabic print output for the lot trace / serial trace documents on the 80mm/A4 printers.

## Assumptions & Gaps

- `transferStock` moves serial locations when `serials` is provided; quantity fields (`qty`) are ignored in that mode (serial count is authoritative).
- The `lowStockSuggestedRoute` shortcuts assume a `FINISHED_FRIDGE` low stock maps to MO and others to PO; this is a UI convenience, not a business rule.
- Milestone 0 must validate the real `client_erp` contract for: `adjustStock`, `transferStock` (with `serials`), `traceSerial`, `traceLot`, `receivePurchaseOrder` lot handling, and the `listManufacturingOrders` `requiredLots` re-shaping.

## Mock-only items

The following milestone 4 behavior is mock-only (backed by fixture data and mock rules; not validated against the real `client_erp` BFF until Milestone 6):
- Seed stock (serials, lots, components), inventory search and filter rules, low-stock alert thresholds.
- Adjustment/transfer validation rules and mock `transferStock` location movement when `serials` is provided.
- PO numbering, supplier pick list, and receive lot validation rules.
- Idempotency semantics (IdempotencyStore replays, unknown-outcome recovery) for stock adjustments, transfers, PO create/receive.
- RTL/layout rules (no horizontal overflow at 1366/390px, scanner input focus after Enter, Arabic keyboard guard) enforced by e2e on the mock UI.
