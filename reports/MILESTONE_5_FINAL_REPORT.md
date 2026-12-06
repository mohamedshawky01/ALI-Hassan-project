# Milestone 5 Final Report — Warranty, Repairs, ETA, Returns/Cancel/Credit Note (Flow E) + detail pages & remaining gaps closed

This report consolidates Milestones 3–5 after the Milestone 5 follow-up work (Part A: detail pages, extended reversal flow, `updateWorkOrderStep` idempotency; Part B: unit/e2e tests, permissions matrix) and the report corrections (real unit-test counts, mock-only notes per report).

## Milestone summary table

| Milestone | Commit | Unit tests (fresh run) | E2E suites |
| :--- | :--- | :--- | :--- |
| M0–M2 (baseline, included in M3 commit) | `91a51c0` | 96 pass, 0 fail | smoke, cash-sale, orders-manufacturing |
| M3 (Sales Orders & Manufacturing) | `91a51c0` | 96 pass, 0 fail | (covered above) |
| M4 (Inventory & Purchases) | `d46d2bf` | 102 pass, 0 fail (96 pre-existing + 6 new) | smoke, cash-sale, orders-manufacturing, inventory-purchases |
| M5 (Warranty, Repairs, ETA, Returns/Credit Note) | `fbcd658` + follow-up | 112 pass, 0 fail (102 pre-existing + 10 new) | smoke, cash-sale, orders-manufacturing, inventory-purchases, warranty-eta, milestone5-gaps |

Unit-test counts were re-measured with a fresh run of each milestone's `npm run test:unit` (M3 at commit `91a51c0`, M4 at commit `d46d2bf`, M5 on the current tree).

## Milestone 5 final state (Part A + Part B)

Part A — remaining gaps closed:
1. `/warranty/repairs/:id` is now a real repair detail page (`src/features/warranty/RepairDetailPage.tsx`): header (serial, customer, status, billing type), repair lines, totals from backend DTOs only; `إضافة بند` gated by `repair.edit` (OPEN/DIAGNOSING/WAITING_PARTS), `إغلاق وتصدير` gated by `repair.close` (ConfirmActionDialog, `operationId= warranty.repairClose`), `إلغاء / مرتجع` gated by `returns.create` (opens the return drawer for the repair document).
2. `/eta/:docType/:id` is now a real ETA document detail page (`src/features/eta/EtaDocumentDetailPage.tsx`): shows `documentKind`, status, `etaUuid`, `submissionId`, `lastUpdatedAt`, `errorMessageAr`, `requiredAction`, `portalUrl`; REJECTED always shows `errorMessageAr`; guidance panels driven only by `requiredAction` (RETRY → retry button (needs `eta.retry`), FIX_DATA → requiredAction message + link to the source document, CANCEL_AND_REISSUE → message only, NONE → no extra action).
3. Reversal flow extended beyond ORDER to CASH_SALE and REPAIR, driven by `getReversalOptions(documentType, documentId)`: entry points are the order detail panel, cash sale receipt rows, and the repair detail page. `WARRANTY_REPLACEMENT` is offered only when the backend lists it (serial under warranty); it requires a `replacementSerial` in the drawer. Draft ORDER gets `CANCEL_BEFORE_DELIVERY`. `createReturn` sets `replacementSerial` only for `WARRANTY_REPLACEMENT` and `creditNoteNumber` only for `RETURN_AND_CREDIT_NOTE`.
4. `updateWorkOrderStep(moId, workOrderId, status, idempotencyKey)` is idempotency-keyed end to end (service interface, http client stub, mock via `runIdempotentMutation`, `MoDetailPanel` key creation via `IdempotencyStore.getOrCreateKey('manufacturing.updateWorkOrderStep', ...)`).

Part B — tests added:
- `tests/unit/milestone5Gaps.test.ts` (+4): reversal options matrix (incl. `WARRANTY_REPLACEMENT` for `rep-19`, `CANCEL_BEFORE_DELIVERY` for draft `ord-143`), `createReturn` action-specific fields, `updateWorkOrderStep` idempotency replay via same key, warranty verdicts / repair billing types / rejected ETA row + `etaRequiredActionMessage`.
- `tests/unit/permissionsMatrix.test.ts` (+1): each role (OWNER/MANAGER/SALES/WORKSHOP) exposes exactly the permissions required by the §4 matrix rows.
- `tests/e2e/milestone5gaps.pw.js` (new suite, marker `E2E_MILESTONE5_GAPS_PASS`): cash sale return entry, repair detail navigation, repair return drawer (WARRANTY_REPLACEMENT), ETA detail for the rejected `cs-512` (error message + CANCEL_AND_REISSUE guidance, no retry button).
- Pre-existing idempotency lost-response / RequestSequencer coverage retained (no duplicates needed).
- `tests/unit/ordersAndManufacturing.test.tsx` and `tests/unit/warrantyEta.test.ts` updated for the new `updateWorkOrderStep` signature and for the real order id in `getReversalOptions`.

Report fixes:
- `reports/MILESTONE_3_REPORT.md`: unit-test count re-measured (96 pass, 0 fail — unchanged, verified at commit `91a51c0`); the stale "updateWorkOrderStep is not idempotency-keyed" note corrected; added "Mock-only items".
- `reports/MILESTONE_4_REPORT.md`: added "Mock-only items"; removed the stale "M5 screens remain placeholder" note.
- `reports/MILESTONE_5_REPORT.md`: rewritten for the final state (detail pages, extended reversal flow, `updateWorkOrderStep` idempotency, 112 pass / 0 fail, new test/e2e files, "Mock-only items").
- New `reports/MILESTONE_5_FINAL_REPORT.md` (this file).

Mock-only items (per report): seed data, reversal option computation, warranty/ETA payloads, idempotency semantics, and the RTL/layout rules (enforced by e2e on the mock UI) are mock-only until Milestone 6.

## Gates (current tree)

| Gate | Command | Result |
| :--- | :--- | :--- |
| Clean install | `rm -rf node_modules && npm ci` | exit 0 |
| Lint / typecheck | `npm run lint` | exit 0 (tsc --noEmit + eslint) |
| Unit tests | `npm run test:unit` | 112 pass, 0 fail |
| E2E | `npm run test:e2e` | all 6 suites pass (markers exact) |
| Build | `npm run build` | `✓ built` |
| Static greps | TODO/FIXME/PlaceholderModulePage in `src` | none found |

## Open items (not started)

- Milestone 6 (real BFF) remains; all milestone 5 behaviors are mock-only until then.
