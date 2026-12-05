// ==========================================
// Shared Primitives & Backend Envelopes
// ==========================================
export type CurrencyEGP = number; // Formatted with tabular-nums & EGP locale
export type IsoDateTime = string;

export type ApiResponse<T> = {
  success: true;
  data: T;
  timestamp: IsoDateTime;
};

export type ApiErrorCode =
  | 'VALIDATION'
  | 'UNAUTHENTICATED'
  | 'FORBIDDEN'
  | 'SERIAL_ALREADY_SOLD'
  | 'SERIAL_NOT_AVAILABLE'
  | 'LOT_INSUFFICIENT'
  | 'DISCOUNT_LIMIT_EXCEEDED'
  | 'APPROVAL_REQUIRED'
  | 'CONFLICT_STALE_VERSION'
  | 'IDEMPOTENCY_REPLAY'
  | 'ETA_REJECTED'
  | 'UNKNOWN';

export type ApiErrorResponse = {
  success: false;
  error: {
    code: ApiErrorCode;
    messageAr: string; // Human-readable Arabic message from backend
    details?: string;
    retryable: boolean;
  };
};

export type EtaStatus = 'PENDING' | 'SENT' | 'VALID' | 'REJECTED' | 'NOT_APPLICABLE';
export type EtaDocumentKind = 'E_INVOICE' | 'E_RECEIPT' | 'CREDIT_NOTE' | 'DEBIT_NOTE';
export type PrintState = 'PRINTABLE' | 'PRINTABLE_PENDING_ETA' | 'NOT_PRINTABLE'; // decided by backend

export interface EtaInfoDto {
  documentKind: EtaDocumentKind; // decided by backend, never inferred in the UI
  status: EtaStatus;
  etaUuid?: string;
  submissionId?: string;
  lastUpdatedAt?: IsoDateTime;
  errorMessageAr?: string; // Mandatory human-readable Arabic error when REJECTED
  requiredAction?: 'NONE' | 'RETRY' | 'FIX_DATA' | 'CANCEL_AND_REISSUE'; // what the operator must do next
  requiredActionMessageAr?: string;
  portalUrl?: string;
}

export type FridgeSizeVariant = '100CM' | '120CM' | '150CM' | '200CM' | '250CM';

// ==========================================
// 0. Session, Permissions & Master Data (BFF: /auth, /customers, /suppliers, /operations)
// ==========================================
export type UserRole = 'OWNER' | 'MANAGER' | 'SALES' | 'WORKSHOP';

export type Permission =
  | 'cost.view'
  | 'margin.view'
  | 'sale.create'
  | 'discount.apply'
  | 'discount.approve'
  | 'order.create'
  | 'order.confirm'
  | 'order.cancel'
  | 'order.deliver'
  | 'payment.record'
  | 'mo.create'
  | 'mo.complete'
  | 'mo.cancel'
  | 'stock.adjust'
  | 'stock.transfer'
  | 'lot.trace'
  | 'po.create'
  | 'po.receive'
  | 'repair.create'
  | 'repair.edit'
  | 'repair.close'
  | 'warranty.exclusions.edit'
  | 'returns.create'
  | 'returns.approve'
  | 'eta.view'
  | 'eta.retry';

export interface SessionDto {
  userId: string;
  displayNameAr: string;
  role: UserRole;
  permissions: Permission[]; // UI mirrors this; the BFF enforces it
  discountLimitPercent?: number; // max discount this user may give without approval
  expiresAt: IsoDateTime;
}

export interface CustomerDto {
  id: string;
  nameAr: string;
  phone?: string;
  taxId?: string;
  nationalId?: string;
  addressAr?: string;
}

export interface SupplierDto {
  id: string;
  nameAr: string;
  phone?: string;
  taxId?: string;
}

// Recovery of operations whose HTTP response was lost (timeout / dropped connection)
export type OperationState = 'PENDING' | 'SUCCEEDED' | 'FAILED' | 'NOT_FOUND';
export interface OperationStatusDto {
  idempotencyKey: string;
  state: OperationState;
  resultRef?: { type: string; id: string };
  errorMessageAr?: string;
}

// ==========================================
// 1. Dashboard (BFF: GET /dashboard · route: /)
// ==========================================
export interface DashboardKpiDto {
  todaySalesTotalEgp: CurrencyEGP;
  todaySalesCount: number;
  draftOrdersCount: number;
  openManufacturingOrdersCount: number;
  openRepairsCount: number;
  lowStockAlertsCount: number;
  etaRejectedCount: number;
  unconfirmedOperationsCount: number; // mutations awaiting outcome confirmation (see §4)
}

export interface DashboardActivityItemDto {
  id: string;
  type: 'CASH_SALE' | 'ORDER' | 'MO' | 'REPAIR' | 'ETA_ALERT' | 'LOW_STOCK';
  titleAr: string;
  subtitleAr: string;
  amountEgp?: CurrencyEGP;
  etaStatus?: EtaStatus;
  createdAt: IsoDateTime;
  targetRoute: string;
}

export interface DashboardSummaryDto {
  kpis: DashboardKpiDto;
  lowStockHighlights: StockAlertDto[];
  recentActivities: DashboardActivityItemDto[];
}

// ==========================================
// 2. Sales & Orders (/orders)
// ==========================================
export type FulfillmentRoute = 'MTS' | 'MTO';
export type OrderStatus = 'DRAFT' | 'CONFIRMED' | 'IN_ASSEMBLY' | 'READY' | 'DELIVERED' | 'CANCELLED';

export interface OrderLineDto {
  id: string;
  productId: string;
  productNameAr: string;
  sizeVariant: FridgeSizeVariant;
  quantity: number;
  fulfillmentRoute: FulfillmentRoute;
  assignedSerials: string[];
  unitPriceExclVatEgp: CurrencyEGP;
  discountPercent: number;
  vatRatePercent: number; // e.g. 14 from backend
  vatAmountEgp: CurrencyEGP;
  lineTotalInclVatEgp: CurrencyEGP;
  marginAmountEgp?: CurrencyEGP; // Backend AVCO margin — present only with margin.view
  marginPercent?: number;
  customSpecsAr?: string;
}

export type OrderPaymentStatus = 'UNPAID' | 'DEPOSIT_PAID' | 'PAID';

export interface OrderPaymentDto {
  id: string;
  paidAt: IsoDateTime;
  amountEgp: CurrencyEGP;
  method: PaymentMethod;
  kind: 'DEPOSIT' | 'BALANCE' | 'REFUND';
  receivedByNameAr?: string;
  documentNumber?: string; // document issued by the backend for this payment, if any
}

export interface SalesOrderDto {
  id: string;
  orderNumber: string; // e.g. SO-2026-0142
  customerId: string;
  customerNameAr: string;
  customerPhone: string;
  status: OrderStatus;
  createdAt: IsoDateTime;
  confirmedAt?: IsoDateTime;
  linkedMoIds: string[];
  lines: OrderLineDto[];
  subtotalExclVatEgp: CurrencyEGP;
  totalVatEgp: CurrencyEGP;
  grandTotalInclVatEgp: CurrencyEGP;
  paymentStatus: OrderPaymentStatus;
  payments: OrderPaymentDto[];
  amountPaidEgp: CurrencyEGP;
  balanceDueEgp: CurrencyEGP; // backend-calculated, never derived in React
  totalMarginEgp?: CurrencyEGP; // present only with margin.view
  totalMarginPercent?: number; // present only with margin.view
  version: number; // optimistic-concurrency token for draft edits
  createdByNameAr?: string; // audit: who created the order
  eta?: EtaInfoDto;
}

export interface CreateOrderPayload {
  customerId: string;
  lines: Array<{
    productId: string;
    quantity: number;
    fulfillmentRoute: FulfillmentRoute;
    discountPercent?: number;
    customSpecsAr?: string;
  }>;
  idempotencyKey: string;
}

// ==========================================
// 2b. Order Payments, Draft Edits & Cancellation
// ==========================================
export interface RecordPaymentPayload {
  amountEgp: CurrencyEGP;
  method: PaymentMethod;
  kind: 'DEPOSIT' | 'BALANCE';
  reference?: string;
  idempotencyKey: string;
}

export interface UpdateDraftOrderPayload {
  expectedVersion: number;
  lines: CreateOrderPayload['lines'];
  idempotencyKey: string;
}

export interface CancelOrderPayload {
  reasonCode: 'CUSTOMER_REQUEST' | 'OUT_OF_STOCK' | 'PRICING_ERROR' | 'OTHER';
  noteAr?: string;
  idempotencyKey: string;
}

// ==========================================
// 3. Manufacturing / Assembly (BFF: /manufacturing-orders · route: /manufacturing)
// ==========================================
export type MoStatus = 'PLANNED' | 'IN_PROGRESS' | 'DONE' | 'TRANSFERRED' | 'CANCELLED';
export type WorkOrderStatus = 'PENDING' | 'READY' | 'IN_PROGRESS' | 'DONE';

export interface WorkOrderStepDto {
  id: string;
  sequence: number;
  operationNameAr: string;
  workcenterNameAr: string;
  status: WorkOrderStatus;
  completedAt?: IsoDateTime;
}

export interface ConsumedComponentLotDto {
  componentId: string;
  componentNameAr: string;
  requiresLot: boolean;
  availableLots: Array<{ lotNumber: string; qtyAvailable: number }>;
  selectedLotNumber?: string;
  qtyRequired: number;
}

export interface ManufacturingOrderDto {
  id: string;
  moNumber: string; // e.g. MO-2026-0088
  productId: string;
  productNameAr: string;
  sizeVariant: FridgeSizeVariant;
  routeOrigin: FulfillmentRoute;
  linkedOrderNumber?: string;
  customerNameAr?: string;
  targetLocation: 'SHOWROOM' | 'DELIVERY_STAGING';
  status: MoStatus;
  assignedSerial?: string;
  workOrders: WorkOrderStepDto[];
  requiredLots: ConsumedComponentLotDto[];
  consumedLots?: Array<{ componentId: string; lotNumber: string }>; // set once DONE
  createdAt: IsoDateTime;
  completedAt?: IsoDateTime;
}

export interface CompleteMoPayload {
  assignedSerial: string;
  consumedLots: Array<{ componentId: string; lotNumber: string }>;
  transferToShowroom: boolean;
  idempotencyKey: string;
}

// ==========================================
// 3b. MO Creation & Cancellation
// ==========================================
export interface CreateMoPayload {
  productId: string;
  targetLocation: 'SHOWROOM' | 'DELIVERY_STAGING';
  noteAr?: string; // MTO MOs are created by the backend when the order is confirmed
  idempotencyKey: string;
}

export interface CancelMoPayload {
  reasonAr: string;
  idempotencyKey: string;
}

// ==========================================
// 4. Inventory & Purchases (BFF: /stock, /purchases · routes: /inventory, /purchases)
// ==========================================
export type StockItemCategory = 'FINISHED_FRIDGE' | 'RAW_COMPONENT';

export interface SerialUnitDto {
  serial: string;
  productId: string;
  productNameAr: string;
  sizeVariant: FridgeSizeVariant;
  location: 'SHOWROOM' | 'WORKSHOP' | 'SOLD' | 'IN_REPAIR' | 'RETURNED' | 'QUARANTINE';
  unitPriceExclVatEgp: CurrencyEGP;
  manufacturedAt: IsoDateTime;
}

export interface ComponentLotDto {
  lotNumber: string;
  supplierBatchRef?: string;
  qtyOnHand: number;
  receivedAt: IsoDateTime;
}

export interface StockItemDto {
  productId: string;
  sku: string;
  nameAr: string;
  category: StockItemCategory;
  sizeVariant?: FridgeSizeVariant;
  trackingType: 'SERIAL' | 'LOT' | 'NONE';
  qtyShowroom: number;
  qtyWorkshop: number;
  qtyTotal: number;
  reorderMinQty: number;
  isLowStock: boolean;
  unitCostAvcoEgp?: CurrencyEGP; // Backend AVCO read-only — present only with cost.view
  salePriceExclVatEgp?: CurrencyEGP;
  availableSerials?: SerialUnitDto[];
  availableLots?: ComponentLotDto[];
}

export interface StockAlertDto {
  productId: string;
  nameAr: string;
  category: StockItemCategory;
  qtyTotal: number;
  reorderMinQty: number;
  suggestedAction: 'CREATE_MO' | 'CREATE_PO';
}

export type PurchaseOrderStatus = 'DRAFT' | 'SENT' | 'PARTIAL_RECEIVED' | 'RECEIVED';

export interface PurchaseOrderDto {
  id: string;
  poNumber: string;
  supplierId: string;
  supplierNameAr: string;
  status: PurchaseOrderStatus;
  expectedDate: IsoDateTime;
  lines: Array<{
    lineId: string;
    productId: string;
    productNameAr: string;
    trackingType: 'LOT' | 'NONE';
    orderedQty: number;
    receivedQty: number;
    unitCostEgp: CurrencyEGP;
    lineTotalEgp: CurrencyEGP;
  }>;
  totalAmountEgp: CurrencyEGP;
}

export interface ReceivePoPayload {
  lines: Array<{
    lineId: string;
    qtyToReceive: number;
    lotNumber?: string; // Required when trackingType === 'LOT'
  }>;
  idempotencyKey: string;
}

// ==========================================
// 4b. Traceability & Stock Adjustments
// ==========================================
export interface SerialTraceDto {
  serial: string;
  productNameAr: string;
  manufacturedAt: IsoDateTime;
  moNumber?: string;
  consumedLots: Array<{
    componentId: string;
    componentNameAr: string;
    lotNumber: string;
    supplierBatchRef?: string;
    poNumber?: string;
  }>;
  currentLocation: SerialUnitDto['location'];
  sale?: {
    documentType: 'CASH_SALE' | 'ORDER';
    documentNumber: string;
    soldAt: IsoDateTime;
    customerNameAr?: string;
    customerPhone?: string;
  };
  repairs: Array<{ repairNumber: string; openedAt: IsoDateTime; billingSummaryAr?: string }>;
}

export interface LotTraceDto {
  lotNumber: string;
  componentId: string;
  componentNameAr: string;
  supplierNameAr?: string;
  poNumber?: string;
  receivedAt: IsoDateTime;
  qtyReceived: number;
  qtyOnHand: number;
  consumedInSerials: Array<{
    serial: string;
    moNumber: string;
    consumedAt: IsoDateTime;
    currentLocation: SerialUnitDto['location'];
    customerNameAr?: string;
    customerPhone?: string;
  }>;
}

export interface StockAdjustmentPayload {
  productId: string;
  location: 'SHOWROOM' | 'WORKSHOP';
  serial?: string;
  lotNumber?: string;
  qtyDelta: number;
  reasonCode: 'COUNT_CORRECTION' | 'DAMAGED' | 'LOST' | 'OTHER';
  noteAr: string; // mandatory
  idempotencyKey: string;
}

export interface InternalTransferPayload {
  productId: string;
  serials?: string[];
  lotNumber?: string;
  qty?: number;
  from: 'SHOWROOM' | 'WORKSHOP';
  to: 'SHOWROOM' | 'WORKSHOP';
  idempotencyKey: string;
}

// ==========================================
// 5. Showroom Cash Sale (BFF: /cash-sales · route: /cash-sale)
// ==========================================
export type PaymentMethod = 'CASH' | 'CARD' | 'BANK_TRANSFER';

export interface CashSaleCalculatePayload {
  items: Array<{
    productId: string;
    serial: string;
    discountPercent?: number;
  }>;
  orderDiscountEgp?: CurrencyEGP;
}

export interface CashSaleTotalsDto {
  items: Array<{
    productId: string;
    productNameAr: string;
    sizeVariant: FridgeSizeVariant;
    serial: string;
    unitPriceExclVatEgp: CurrencyEGP;
    discountEgp: CurrencyEGP;
    vatRatePercent: number;
    vatAmountEgp: CurrencyEGP;
    lineTotalInclVatEgp: CurrencyEGP;
  }>;
  subtotalExclVatEgp: CurrencyEGP;
  totalDiscountEgp: CurrencyEGP;
  totalVatEgp: CurrencyEGP; // Backend 14% VAT
  grandTotalInclVatEgp: CurrencyEGP;
  calculationId: string; // bound into finalize so the backend rejects stale totals
  buyerDataRequirement: 'NONE' | 'OPTIONAL' | 'REQUIRED'; // backend rule (e.g. high-value B2C)
  buyerDataRequirementReasonAr?: string;
  discountStatus: 'OK' | 'NEEDS_APPROVAL' | 'EXCEEDS_LIMIT';
  discountMessageAr?: string;
}

export interface FinalizeCashSalePayload extends CashSaleCalculatePayload {
  calculationId: string;
  customerNameAr?: string; // mandatory only when totals.buyerDataRequirement === 'REQUIRED'
  customerPhone?: string;
  customerTaxId?: string;
  customerNationalId?: string;
  paymentMethod: PaymentMethod;
  amountPaidEgp: CurrencyEGP;
  approvalToken?: string; // when discountStatus === 'NEEDS_APPROVAL'
  idempotencyKey: string;
}

export interface CashSaleReceiptDto {
  id: string;
  invoiceNumber: string; // e.g. INV-CS-2026-0512
  issuedAt: IsoDateTime;
  issuedByNameAr?: string; // audit
  customerNameAr: string;
  customerPhone?: string;
  paymentMethod: PaymentMethod;
  totals: CashSaleTotalsDto;
  eta: EtaInfoDto;
  qrPayload: string; // exactly as produced by the backend for this ETA document kind; never composed or parsed client-side
  printState: PrintState;
  printWatermarkAr?: string; // e.g. "قيد الاعتماد" when PRINTABLE_PENDING_ETA
}

// ==========================================
// 6. Warranty & Repairs (BFF: /warranty/*, /repairs · route: /warranty)
// ==========================================
export type WarrantyStatus = 'IN_WARRANTY' | 'EXPIRED' | 'NOT_FOUND';
export type RepairBillingType = 'FREE_WARRANTY' | 'PAID_EXCLUDED' | 'PAID_OUT_OF_WARRANTY';
export type RepairOrderStatus = 'OPEN' | 'DIAGNOSING' | 'WAITING_PARTS' | 'COMPLETED' | 'INVOICED';

export interface WarrantyExclusionDto {
  id: string;
  productOrCategoryId: string;
  nameAr: string; // e.g. "الكمبريسور (الضاغط)", "الزجاج المكسور"
  reasonAr: string;
  isActive: boolean;
}

export interface WarrantyCheckDto {
  serial: string;
  found: boolean;
  productNameAr?: string;
  sizeVariant?: FridgeSizeVariant;
  customerNameAr?: string;
  saleOrDeliveryDate?: IsoDateTime;
  warrantyExpiresAt?: IsoDateTime;
  warrantyMonthsRule: number; // e.g. 6 from backend
  status: WarrantyStatus;
  verdictLabelAr: string;
  activeExclusions: WarrantyExclusionDto[];
}

export interface RepairLineDto {
  id: string;
  lineType: 'SPARE_PART' | 'LABOR';
  productId?: string;
  descriptionAr: string;
  lotNumber?: string;
  quantity: number;
  billingType: RepairBillingType;
  billingReasonAr: string; // Backend explanation e.g. "بند مستثنى من الضمان (كمبريسور)"
  exclusionSnapshotId?: string; // exclusion-list version applied when this line was priced
  unitPriceExclVatEgp: CurrencyEGP;
  vatAmountEgp: CurrencyEGP;
  lineTotalInclVatEgp: CurrencyEGP;
}

export interface RepairOrderDto {
  id: string;
  repairNumber: string;
  serial: string;
  productNameAr: string;
  customerNameAr: string;
  customerPhone: string;
  warrantyStatusAtOpen: WarrantyStatus;
  complaintAr: string;
  status: RepairOrderStatus;
  lines: RepairLineDto[];
  totalFreeValueEgp: CurrencyEGP;
  totalPayableExclVatEgp: CurrencyEGP;
  totalPayableVatEgp: CurrencyEGP;
  totalPayableInclVatEgp: CurrencyEGP;
  eta?: EtaInfoDto;
  createdAt: IsoDateTime;
  closedAt?: IsoDateTime;
}

// ==========================================
// 6b. Returns, Cancellations, Credit Notes & ETA Log (BFF: /documents, /returns, /eta)
// ==========================================
export type ReversibleDocumentType = 'CASH_SALE' | 'ORDER' | 'REPAIR';
export type ReversalAction =
  | 'CANCEL_BEFORE_DELIVERY'
  | 'RETURN_AND_CREDIT_NOTE'
  | 'CANCEL_AND_REISSUE'
  | 'WARRANTY_REPLACEMENT';
export type ReturnedUnitDisposition = 'RESTOCK_SHOWROOM' | 'WORKSHOP_INSPECTION' | 'QUARANTINE' | 'SCRAP';

export interface ReversalOptionsDto {
  documentType: ReversibleDocumentType;
  documentId: string;
  allowedActions: ReversalAction[];
  blockedReasonAr?: string;
  requiresApproval: boolean;
}

export interface ReturnPreviewPayload {
  documentType: ReversibleDocumentType;
  documentId: string;
  action: ReversalAction;
  serials: string[];
  reasonCode: 'CUSTOMER_CHANGED_MIND' | 'DEFECT' | 'WRONG_ITEM' | 'OTHER';
  noteAr?: string;
}

export interface ReturnPreviewDto {
  creditSubtotalExclVatEgp: CurrencyEGP;
  creditVatEgp: CurrencyEGP;
  creditTotalInclVatEgp: CurrencyEGP;
  refundMethodOptions: PaymentMethod[];
  etaImpactAr: string;
  requiresApproval: boolean;
}

export interface CreateReturnPayload extends ReturnPreviewPayload {
  disposition: ReturnedUnitDisposition;
  refundMethod?: PaymentMethod;
  replacementSerial?: string; // WARRANTY_REPLACEMENT only
  approvalToken?: string;
  idempotencyKey: string;
}

export interface ReturnResultDto {
  returnId: string;
  creditNoteNumber?: string;
  replacementSerial?: string;
  eta?: EtaInfoDto;
}

export interface EtaSubmissionRowDto {
  documentType: 'CASH_SALE' | 'ORDER' | 'REPAIR' | 'CREDIT_NOTE';
  documentId: string;
  documentNumber: string;
  customerNameAr?: string;
  amountEgp: CurrencyEGP;
  eta: EtaInfoDto;
}
