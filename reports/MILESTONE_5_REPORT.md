# Milestone 5 Report — Warranty & Repairs (serial check, repair orders, exclusions), ETA Console, Returns/Cancel/Credit Note (Flow E) + detail pages & reversal extension

## Status

Complete for the wired UI surface. `/warranty` (WarrantyPage) and `/eta` (EtaConsolePage) are real pages (routes wired in `src/App.tsx`). The Flow E entry (إلغاء / مرتجع) is available on the order detail panel, on cash sale receipts, and on the new repair detail page. `/warranty/repairs/:id` (RepairDetailPage) and `/eta/:docType/:id` (EtaDocumentDetailPage) detail routes are real pages. The reversal flow is extended beyond ORDER to CASH_SALE and REPAIR; `WARRANTY_REPLACEMENT` is offered when the backend lists it (serial under warranty); `CANCEL_BEFORE_DELIVERY` is offered for draft orders; `updateWorkOrderStep` is idempotency-keyed.

## Files changed / added in this milestone (final state)

```text
src/App.tsx                                        (routes /warranty, /eta, /warranty/repairs/:id, /eta/:docType/:id now use real pages)
src/features/warranty/RepairDetailPage.tsx        (new: repair detail route)
src/features/eta/EtaDocumentDetailPage.tsx       (new: ETA document detail route)
src/features/warranty/WarrantyPage.tsx            (repair rows link to the detail page)
src/features/eta/EtaConsolePage.tsx              (ETA rows link to the detail page)
src/features/orders/components/ReturnCreditNoteDrawer.tsx  (generalized: documentType/documentId props, WARRANTY_REPLACEMENT + replacementSerial, CANCEL_BEFORE_DELIVERY for draft orders)
src/features/orders/components/OrderDetailPanel.tsx (return entry passes documentType/documentId)
src/features/cash-sale/CashSalePage.tsx           (cash sale return entry)
src/features/cash-sale/components/RecentCashSalesList.tsx (per-receipt return button)
src/services/api/mock/MockErpApiClient.ts        (getReversalOptions extended: CASH_SALE/REPAIR lookup, CANCEL_BEFORE_DELIVERY for draft ORDER, WARRANTY_REPLACEMENT when a serial is under warranty; createReturn sets replacementSerial/creditNoteNumber per action)
src/services/api/mock/fixtures.ts                (ALL_PERMISSIONS exported)
src/services/api/ErpApiService.ts               (updateWorkOrderStep now takes idempotencyKey)
src/services/api/http/HttpOdooBffClient.ts      (updateWorkOrderStep idempotency stub)
src/features/manufacturing/components/MoDetailPanel.tsx (updateWorkOrderStep idempotency key via IdempotencyStore)
tests/unit/warrantyEta.test.ts                   (+5 unit tests; registered in test:unit script)
tests/unit/milestone5Gaps.test.ts              (+4 unit tests; registered in test:unit script)
tests/unit/permissionsMatrix.test.ts           (+1 unit test; registered in test:unit script)
tests/e2e/warranty-eta.pw.js                     (new suite; registered in runner SUITES; marker E2E_WARRANTY_ETA_PASS)
tests/e2e/milestone5gaps.pw.js                 (new suite: repair/ETA detail pages, cash-sale & repair return entries, WARRANTY_REPLACEMENT; marker E2E_MILESTONE5_GAPS_PASS)
tests/e2e/run-smoke.mjs                           (suite registration)
package.json                                     (test:unit / test:e2e registration)
```

## Features delivered

1. **Serial warranty check** (`checkWarranty`): input + فحص button; result shows found/not-found, status (IN_WARRANTY / EXPIRED / NOT_FOUND via backend verdict), product, warranty expiry date, and active exclusion list (all display-only; never computed in the UI).
2. **Repair orders** (`listRepairs`, `createRepairOrder`, `addRepairLine`, `closeRepairOrder`):
   - Create: serial, customer phone, complaint (validation helpers in `warrantyHelpers.ts`); idempotency via `IdempotencyStore` (`warranty.repairCreate`).
   - Add line: `SPARE_PART` (product from RAW_COMPONENT stock select, required) or `LABOR`; billingType comes from the backend (`FREE_WARRANTY` / `PAID_EXCLUDED` / `PAID_OUT_OF_WARRANTY`) and is displayed via `REPAIR_BILLING_LABELS_AR`.
   - Close & invoice: `repair.close` permission gate + ConfirmActionDialog (`operationId= warranty.repairClose`), idempotency-keyed; resulting status (COMPLETED / INVOICED) comes from the backend.
3. **Warranty exclusions**: list; add/edit form (`updateWarrantyExclusion`) gated by `warranty.exclusions.edit` (permission denial covered by unit test with the `manager` user); active/inactive shown.
4. **ETA console** (`listEtaSubmissions` with status filter; `retryEtaSubmission` with idempotency, `eta.retry` gate): rows show document number/type, customer, amount (backend), ETA status; REJECTED rows show the backend error message and the required-action guidance (`etaRequiredActionMessage` fallback mapping).
5. **Flow E entry on order detail**: `إلغاء / مرتجع` button (permission `returns.create`). Drawer loads `getReversalOptions('ORDER', order.id)` allowed actions, then `previewReturn` (credit totals, etaImpact, refund method options, approval requirement) and `createReturn` (idempotency via `IdempotencyStore`); approval token input when `requiresApproval`.
6. **Return flow generalized to CASH_SALE and REPAIR**: `ReturnCreditNoteDrawer` now takes `documentType`/`documentId`; the entry points are the order detail panel, the cash sale receipt rows, and the repair detail page. `WARRANTY_REPLACEMENT` is offered only when the backend lists it (serial under warranty) and requires a `replacementSerial` input in the drawer; `createReturn` sets `replacementSerial` only for that action and `creditNoteNumber` only for `RETURN_AND_CREDIT_NOTE`.
7. **Draft ORDER reversal**: `getReversalOptions('ORDER', draftId)` unshifts `CANCEL_BEFORE_DELIVERY`.
8. **Repair detail page** (`/warranty/repairs/:id`): header (serial, customer, status, billing type), repair lines, totals from backend DTOs only; actions gated by `repair.edit` (add line for OPEN/DIAGNOSING/WAITING_PARTS) and `repair.close` (close & invoice via ConfirmActionDialog `warranty.repairClose`); `إلغاء / مرتجع` gated by `returns.create`.
9. **ETA document detail page** (`/eta/:docType/:id`): shows `documentKind`, status, `etaUuid`, `submissionId`, `lastUpdatedAt`, `errorMessageAr`, `requiredAction`, `portalUrl`. REJECTED always shows `errorMessageAr`. Guidance panels are driven only by `requiredAction`: RETRY → retry button (needs `eta.retry`); FIX_DATA → requiredAction message + link to the source document; CANCEL_AND_REISSUE → message only (no auto action); NONE → no extra action.
10. **`updateWorkOrderStep` is idempotency-keyed**: service signature `updateWorkOrderStep(moId, workOrderId, status, idempotencyKey)`; `MoDetailPanel` creates the key via `IdempotencyStore.getOrCreateKey('manufacturing.updateWorkOrderStep', {moId, workOrderId, status}, 'تحديث خطوة التشغيل')` and wraps the call with `runIdempotentMutation`.

## Verification (this milestone, full loop)

| Gate | Command | Result |
| :--- | :--- | :--- |
| Clean install | `rm -rf node_modules && npm ci` | exit 0 |
| Lint / typecheck | `npm run lint` | exit 0 (tsc --noEmit + eslint) |
| Unit tests | `npm run test:unit` | `112` pass, `0` fail (102 pre-existing + 10 new: 5 warrantyEta + 4 milestone5Gaps + 1 permissionsMatrix) |
| E2E | `npm run test:e2e` | smoke, cash-sale, orders-manufacturing, inventory-purchases, warranty-eta, milestone5-gaps all pass (markers exact) |
| Build | `npm run build` | `✓ built` |
| Financial-math lint guard | `tests/lint/financial-rules.test.ts` | pass (part of unit run) |
| No mock imports from UI | ESLint `no-restricted-imports` | lint exit 0 |
| Static greps | TODO / FIXME / PlaceholderModulePage in `src` | pass (none) |

Static greps performed: no `services/api/mock` imports under `src` (outside the mock dir itself), no `localStorage` outside `src/services/resilience/IdempotencyStore.ts`, no `console.log` in `src`, no `TODO`, no `FIXME`, no `PlaceholderModulePage` references in `src`.

## Acceptance criteria (section 7) evidence

| Criterion | Evidence |
| :--- | :--- |
| Repair detail page | Unit test loads `rep-19` by id; e2e clicks the repair row `تفاصيل` link and asserts the detail header (serial/status/billing type), lines, totals and the permission-gated actions |
| ETA detail page | Unit test finds the rejected `cs-512` submission; e2e opens `/eta/CASH_SALE/cs-512` and asserts the backend `errorMessageAr` and the CANCEL_AND_REISSUE guidance with no retry button |
| Reversal for CASH_SALE and REPAIR | Unit test asserts `getReversalOptions('REPAIR','rep-19')` includes `WARRANTY_REPLACEMENT` (serial under warranty) and `createReturn` with that action returns `replacementSerial` and no `creditNoteNumber`; e2e opens the cash sale return drawer and the repair return drawer |
| `WARRANTY_REPLACEMENT` only when listed | Unit test asserts the option is absent for a doc with no in-warranty serials and present for one with |
| Draft ORDER gets `CANCEL_BEFORE_DELIVERY` | Unit test asserts `ord-143` (DRAFT) options include it |
| `updateWorkOrderStep` idempotency | Unit test: same idempotency key replays do not double-submit; operation status resolves as `SUCCEEDED` via `getOperationStatus` |
| Permissions matrix | `tests/unit/permissionsMatrix.test.ts` asserts each role's session permissions match the §4 matrix rows (OWNER all, MANAGER minus `warranty.exclusions.edit`, SALES limited set, WORKSHOP limited set) |
| RTL, Latin digits only, LtrText for serials/lots/phones/doc numbers | unchanged from M4; new serial/phone/lot inputs follow the same patterns |

## Manual checklist (not automatable)

- Confirm on the real tablet that the warranty serial check returns the correct verdict for in-warranty, expired, and unknown serials.
- Verify the 390px layout of the warranty, ETA, and repair detail screens (horizontal overflow, touch target sizes, bottom bar hidden while an input is focused).
- Check Arabic print output of repair/ETA-related documents on the 80mm/A4 printers (no print flow added in M5).
- Walk the order/cash-sale/repair return flows on a real document: pick an allowed action, enter serials/replacement serial, view the credit preview, submit.

## Assumptions & Gaps

- The mock reversal rules (draft orders get `CANCEL_BEFORE_DELIVERY`; any target with an in-warranty serial gets `WARRANTY_REPLACEMENT`; `createReturn` sets `creditNoteNumber` only for `RETURN_AND_CREDIT_NOTE` and `replacementSerial` only for `WARRANTY_REPLACEMENT`) are fixture-driven placeholders until Milestone 0 validates the real BFF contract.
- ETA guidance falls back to a UI mapping when the backend omits `requiredActionMessageAr`; the backend message is preferred.
- Milestone 0 must validate the real `client_erp` contract for: `checkWarranty`, `listWarrantyExclusions`, `updateWarrantyExclusion`, `listRepairs`, `createRepairOrder`, `addRepairLine`, `closeRepairOrder`, `listEtaSubmissions`, `retryEtaSubmission`, `getReversalOptions`, `previewReturn`, `createReturn`, `updateWorkOrderStep`, and the repair/ETA detail payloads.

## Mock-only items

The following milestone 5 behavior is mock-only (backed by fixture data and mock rules; not validated against the real `client_erp` BFF until Milestone 6):
- Serial warranty verdicts (IN_WARRANTY / EXPIRED / NOT_FOUND) and warranty expiry computation (manufacturedAt + 6 months).
- Repair order lifecycle, billing type derivation from line/product data, and repair line validation.
- ETA submission status transitions, retry semantics, and the rejection error/required-action payloads.
- Reversal option computation (draft-only `CANCEL_BEFORE_DELIVERY`, warranty-serial-driven `WARRANTY_REPLACEMENT`), credit totals, refund method options, and approval requirements.
- Idempotency semantics (IdempotencyStore replays, unknown-outcome recovery, `getOperationStatus`).
- RTL/layout rules (no horizontal overflow at 1366/390px, scanner input focus after Enter, Arabic keyboard guard) are e2e-enforced on the mock UI.
