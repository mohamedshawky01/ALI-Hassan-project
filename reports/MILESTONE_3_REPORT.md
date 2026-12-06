# Milestone 3 Report — Sales Orders (MTS/MTO) & Manufacturing

## Status

Complete. All gates green. Flow A (MTS restock) and Flow B (MTO → deposit → assembly → balance → delivery) pass end-to-end in mock mode.

Repository note: the workspace arrived without any `.git` directory, so this is the first commit in a new local repository. It contains the pre-existing Milestones 1–2 plus Milestone 3. `implementation_plan.md` is now listed in `.gitignore` and is not committed.

## Files changed / added in this milestone

```
src/features/orders/SalesOrdersPage.tsx
src/features/orders/orderHelpers.ts
src/features/orders/components/OrderBuilderDrawer.tsx
src/features/orders/components/OrderDetailPanel.tsx
src/features/orders/components/RecordPaymentModal.tsx
src/features/orders/components/DeliveryHandoverModal.tsx
src/features/manufacturing/ManufacturingPage.tsx
src/features/manufacturing/manufacturingHelpers.ts
src/features/manufacturing/components/CreateMoDrawer.tsx
src/features/manufacturing/components/MoDetailPanel.tsx
src/features/manufacturing/components/CompleteMoModal.tsx
src/services/api/mock/MockErpApiClient.ts   (orders + MO endpoints)
src/services/api/mock/fixtures.ts           (Egyptian seed orders / MOs)
src/App.tsx                                 (routes)
src/components/layout/navigation.ts         (route permissions)
tests/unit/ordersAndManufacturing.test.tsx
tests/e2e/orders-manufacturing.pw.js
tests/e2e/run-smoke.mjs                     (runner portability fix)
```

## Fixes made while verifying this milestone

1. **Payment amount could never be submitted.** `RecordPaymentModal` used `min={1} step={10}` on a number input. Values such as `10000` or `29070` fail HTML step validation, so the browser silently never fired `submit`. Changed to `step={1}`. Root cause fixed, e2e deposit/balance steps now pass.
2. **E2E locator drift** (test-only): the MTO route locator matched the background order card instead of the drawer control, the payment input id was stale (`#payment-amount-input` → `#order-payment-amount`), the re-auth button locator matched a background button, and the one-shot 401 fault could be consumed by the preview request racing the save. Locators were scoped to `[role="dialog"]`; the test now waits for preview settlement before arming the fault. Assertions were not weakened.
3. **E2E runner portability** (no app behavior change): `playwright-cli` is not available in this environment. `tests/e2e/run-smoke.mjs` now loads the same `.pw.js` suites through the Playwright Node API (and still requires the exact pass markers). `playwright` was added as a dev dependency solely to run the mandated e2e gate; no runtime dependency was added.

## Verification

| Gate | Command | Evidence |
| :--- | :--- | :--- |
| Clean install | `rm -rf node_modules && npm ci` | `added 155 packages`, exit 0, no flags |
| Lint / typecheck | `npm run lint` | `tsc --noEmit && eslint .`, exit 0 |
| Unit tests | `npm run test:unit` | `# pass 96`, `# fail 0` |
| E2E | `npm run test:e2e` | `smoke: E2E_SMOKE_PASS`, `cash-sale: E2E_CASH_SALE_PASS`, `orders-manufacturing: E2E_ORDERS_MANUFACTURING_PASS` |
| Build | `npm run build` | `✓ built`, no plan/test artifacts in `dist/` |
| Financial-math lint guard | `tests/lint/financial-rules.test.ts` | pass (part of unit run) |
| No mock imports from UI | ESLint `no-restricted-imports` | lint exit 0 |

## Acceptance criteria (section 7) evidence

| Criterion | Evidence |
| :--- | :--- |
| Flow A: low stock → create internal restock MO → work-order steps → Serial + Lot completion → transfer → serial sellable | `MockErpApiClient Flow A ...` unit test; e2e section 1 (`أمر تصنيع للمعرض` → `DF-150-2026-0991` → cash-sale scan resolves `36,480`) |
| Flow B: MTO quote → confirm triggers linked MO → deposit → assembly → balance → delivery | `MockErpApiClient Flow B ...` unit test; e2e section 2 (`SO-2026-*`, deposit `10,000`, MO completion `DF-120-2026-0881`, `جاهز للتسليم`, balance, delivery) |
| Margin only with `margin.view`; absent from DTO and DOM otherwise | `MockErpApiClient Flow B` asserts `totalMarginEgp === undefined` for SALES and present for OWNER; `OrderDetailPanel ...` render test asserts no margin test-ids/markup for SALES; e2e asserts zero margin nodes for SALES |
| Draft edit, CustomerPicker quick-create, MTS/MTO route, payments/balance, cancel gated | e2e quick-create + draft save; unit helper tests; cancel button hidden for SALES and shown for OWNER |
| MO cancel gated, showroom transfer, completed MO updates available serials | e2e asserts WORKSHOP has no cancel button; transfer + stock list + cash-sale picker assertions |
| Conflicts, unknown outcome, 401 | Unit timeout-after-success replay test (no duplicate order); e2e 401 draft preservation and recovery banner |
| 390px: no horizontal overflow, no Arabic-Indic digits, bottom bar hidden while input focused | e2e mobile section |

## Manual checklist (not automatable)

- Confirm on the real workshop tablet that `ScannerSerialSelector`/keyboard entry works with the actual scanner layout.
- Verify the MTO deposit/delivery document sequence against accountant policy (§9 Q4).
- Check Arabic print output for delivered-order documents on the 80mm/A4 printers.

## Mock-only items

The following milestone 3 behavior is mock-only (backed by fixture data and mock rules; not validated against the real `client_erp` BFF until Milestone 6):
- Seed orders/MOs, serial numbers and lot numbers; MO numbering sequence; required-lot computation for a fridge; order/MO status transitions.
- Timeout-after-success / unknown-outcome idempotency semantics (IdempotencyStore, RequestSequencer).
- RTL/layout rules (no horizontal overflow at 1366/390px, scanner input focus after Enter, Arabic keyboard guard) enforced by e2e on the mock UI.
- Money math in the mock layer only; the UI shows backend-computed totals (per the financial-rules lint guard).

## Assumptions & Gaps

- Mock rules (MO number sequencing, work-order list, required-lot set for a fridge) are fixture-driven placeholders until Milestone 0 validates the real BFF contract.
- `updateWorkOrderStep` is now idempotency-keyed: the service signature is `updateWorkOrderStep(moId, workOrderId, status, idempotencyKey)`; `MoDetailPanel` creates the key via `IdempotencyStore.getOrCreateKey('manufacturing.updateWorkOrderStep', {moId, workOrderId, status}, 'تحديث خطوة التشغيل')` and wraps the call with `runIdempotentMutation`, so replays resolve to the stored operation instead of re-running the step (see Milestone 5 final report).
- Cash sale and inventory pickers are refreshed after MO completion via screen refetch; there is no global query cache in this codebase.
- Playwright runs headless Chromium via the Node API here; the suite remains unchanged for staging in Milestone 6.
