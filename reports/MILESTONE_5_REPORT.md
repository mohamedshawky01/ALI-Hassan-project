# Milestone 5 Report — Warranty & Repairs (serial check, repair orders, exclusions), ETA Console, Returns/Cancel/Credit Note (Flow E)

## Status

Complete for the wired UI surface. `/warranty` (WarrantyPage) and `/eta` (EtaConsolePage) are real pages (routes wired in `src/App.tsx`). The Flow E entry (إلغاء / مرتجع) is available on the order detail panel; `/warranty/repairs/:id` and `/eta/:docType/:id` detail routes remain placeholders (see Gaps).

## Files changed / added in this milestone

```text
src/App.tsx                                        (routes /warranty and /eta now use WarrantyPage and EtaConsolePage)
src/features/warranty/WarrantyPage.tsx
src/features/warranty/warrantyHelpers.ts         (status/billing labels, input validators, eta required-action message fallback)
src/features/warranty/components/SerialCheckPanel.tsx
src/features/warranty/components/CreateRepairDrawer.tsx
src/features/warranty/components/AddRepairLineModal.tsx
src/features/warranty/components/ExclusionsForm.tsx
src/features/eta/EtaConsolePage.tsx
src/features/orders/components/ReturnCreditNoteDrawer.tsx
src/features/orders/components/OrderDetailPanel.tsx (إلغاء / مرتجع entry, permission-gated by returns.create)
src/services/api/mock/MockErpApiClient.ts        (no changes needed: warranty/repairs/eta/returns mock methods already present)
tests/unit/warrantyEta.test.ts                   (+5 unit tests; registered in test:unit script)
tests/e2e/warranty-eta.pw.js                     (new suite; registered in runner SUITES; marker E2E_WARRANTY_ETA_PASS)
tests/e2e/run-smoke.mjs                           (suite registration)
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

## Verification (this milestone, full loop)

| Gate | Command | Result |
| :--- | :--- | :--- |
| Clean install | `rm -rf node_modules && npm ci` | exit 0 |
| Lint / typecheck | `npm run lint` | exit 0 (tsc --noEmit + eslint) |
| Unit tests | `npm run test:unit` | `107` pass, `0` fail (102 pre-existing + 5 new) |
| E2E | `npm run test:e2e` | `smoke`, `cash-sale`, `orders-manufacturing`, `inventory-purchases`, `warranty-eta` all pass (markers exact) |
| Build | `npm run build` | `✓ built` |
| Static greps | mock imports in UI, localStorage, console.log, TODO, money math outside mock | pass |

## Acceptance criteria (section 7) evidence

| Criterion | Evidence |
| :--- | :--- |
| Serial warranty check | `checkWarranty` mock (found / NOT_FOUND / IN_WARRANTY / EXPIRED) + SerialCheckPanel; unit test uses a fixture serial; e2e fills `#serial-check-input` and asserts the result block |
| Repair orders (create / add lines / close-invoice) | Unit test: create repair from fixture serial, LABOR line → `FREE_WARRANTY`, SPARE_PART line for an excluded product (`comp-cmp-05`) → `PAID_EXCLUDED`; close with idempotency key → status `INVOICED`; e2e asserts the page sections and permission-gated buttons |
| Exclusions manager gated by `warranty.exclusions.edit` | Unit test: `manager` (lacks the permission) gets an `ErpApiError` on `updateWarrantyExclusion`; UI hides add/edit controls via `PermissionGate mode="hide"` |
| ETA console + idempotent retry | Unit test: `listEtaSubmissions` and `retryEtaSubmission` (result status `SENT`); e2e asserts retry buttons per row (owner has `eta.retry`) |
| Flow E entry on order detail | OrderDetailPanel gains a `returns.create`-gated `إلغاء / مرتجع` button opening `ReturnCreditNoteDrawer` (options → preview → createReturn, idempotent) |
| RTL, Latin digits only, LtrText for serials/lots/phones/doc numbers | unchanged from M4; new serial/phone/lot inputs follow the same patterns |
| All mutations idempotent / unknown-outcome recovery | createRepairOrder, closeRepairOrder, retryEtaSubmission, createReturn all use idempotency keys (IdempotencyStore) |

## Manual checklist (not automatable)

- Confirm on the real tablet that the warranty serial check returns the correct verdict for in-warranty, expired, and unknown serials.
- Verify the 390px layout of the warranty and ETA screens (horizontal overflow, touch target sizes, bottom bar hidden while an input is focused).
- Check Arabic print output for repair/ETA-related documents on the 80mm/A4 printers (no print flow added in M5).
- Walk the order detail `إلغاء / مرتجع` flow on a real order: pick an allowed action, enter serials, view the credit preview, submit.

## Assumptions & Gaps

- The return flow is implemented for `ORDER` documents only; `CASH_SALE` and `REPAIR` reversal entries are not reachable from the UI.
- The `WARRANTY_REPLACEMENT` action (service supports `replacementSerial`) is not offered in the return drawer UI.
- `/warranty/repairs/:id` and `/eta/:docType/:id` detail routes remain `PlaceholderModulePage`.
- ETA REJECTED guidance uses `eta.requiredAction`/`requiredActionMessageAr` from the backend with a UI fallback mapping; there is no separate "ETA Error Detail & Payload Reference Drawer" or "Fix-Data / Cancel-and-Reissue Guidance Panel".
- The `AddRepairLineModal` SPARE_PART product select uses RAW_COMPONENT stock; `lotNumber` is optional and unvalidated in the UI (backend is authoritative).
- Milestone 0 must validate the real `client_erp` contract for `checkWarranty`, `listWarrantyExclusions`, `updateWarrantyExclusion`, `listRepairs`, `createRepairOrder`, `addRepairLine`, `closeRepairOrder`, `listEtaSubmissions`, `retryEtaSubmission`, `getReversalOptions`, `previewReturn`, `createReturn`.
