import type {
  ApiResponse,
  CancelMoPayload,
  CancelOrderPayload,
  CashSaleCalculatePayload,
  CashSaleReceiptDto,
  CashSaleTotalsDto,
  CompleteMoPayload,
  CreateMoPayload,
  CreateOrderPayload,
  CreateReturnPayload,
  CustomerDto,
  DashboardSummaryDto,
  EtaInfoDto,
  EtaStatus,
  EtaSubmissionRowDto,
  FinalizeCashSalePayload,
  InternalTransferPayload,
  LotTraceDto,
  ManufacturingOrderDto,
  MoStatus,
  OperationStatusDto,
  OrderStatus,
  PurchaseOrderDto,
  ReceivePoPayload,
  RecordPaymentPayload,
  RepairOrderDto,
  RepairOrderStatus,
  ReturnPreviewDto,
  ReturnPreviewPayload,
  ReturnResultDto,
  ReversalOptionsDto,
  ReversibleDocumentType,
  SalesOrderDto,
  SerialTraceDto,
  SerialUnitDto,
  SessionDto,
  StockAdjustmentPayload,
  StockItemCategory,
  StockItemDto,
  SupplierDto,
  UpdateDraftOrderPayload,
  WarrantyCheckDto,
  WarrantyExclusionDto,
  WorkOrderStatus,
} from './types';

// ==========================================
// Service Contract Interface (Mock <-> Odoo BFF)
// ==========================================
export interface ErpApiService {
  // Session, Master Data & Operation Recovery
  getSession(): Promise<ApiResponse<SessionDto>>;
  login(payload: { username: string; password: string }): Promise<ApiResponse<SessionDto>>;
  logout(): Promise<ApiResponse<null>>;
  listCustomers(params?: { search?: string }): Promise<ApiResponse<CustomerDto[]>>;
  createCustomer(payload: Omit<CustomerDto, 'id'> & { idempotencyKey: string }): Promise<ApiResponse<CustomerDto>>;
  listSuppliers(): Promise<ApiResponse<SupplierDto[]>>;
  getOperationStatus(idempotencyKey: string): Promise<ApiResponse<OperationStatusDto>>;

  // Dashboard
  getDashboard(): Promise<ApiResponse<DashboardSummaryDto>>;

  // Sales & Orders
  listOrders(params?: { status?: OrderStatus; search?: string }): Promise<ApiResponse<SalesOrderDto[]>>;
  previewOrder(payload: Omit<CreateOrderPayload, 'idempotencyKey'>): Promise<ApiResponse<SalesOrderDto>>;
  createOrder(payload: CreateOrderPayload): Promise<ApiResponse<SalesOrderDto>>;
  confirmOrder(orderId: string, idempotencyKey: string): Promise<ApiResponse<SalesOrderDto>>;
  deliverOrder(orderId: string, serialsByLineId: Record<string, string[]>, idempotencyKey: string): Promise<ApiResponse<SalesOrderDto>>;
  getOrder(orderId: string): Promise<ApiResponse<SalesOrderDto>>;
  updateDraftOrder(orderId: string, payload: UpdateDraftOrderPayload): Promise<ApiResponse<SalesOrderDto>>;
  recordOrderPayment(orderId: string, payload: RecordPaymentPayload): Promise<ApiResponse<SalesOrderDto>>;
  cancelOrder(orderId: string, payload: CancelOrderPayload): Promise<ApiResponse<SalesOrderDto>>;

  // Manufacturing / Assembly
  listManufacturingOrders(params?: { status?: MoStatus }): Promise<ApiResponse<ManufacturingOrderDto[]>>;
  updateWorkOrderStep(moId: string, workOrderId: string, status: WorkOrderStatus, idempotencyKey: string): Promise<ApiResponse<ManufacturingOrderDto>>;
  completeManufacturingOrder(moId: string, payload: CompleteMoPayload): Promise<ApiResponse<ManufacturingOrderDto>>;
  transferMoToShowroom(moId: string, idempotencyKey: string): Promise<ApiResponse<ManufacturingOrderDto>>;
  createManufacturingOrder(payload: CreateMoPayload): Promise<ApiResponse<ManufacturingOrderDto>>;
  cancelManufacturingOrder(moId: string, payload: CancelMoPayload): Promise<ApiResponse<ManufacturingOrderDto>>;

  // Inventory & Purchases
  listStock(params?: { category?: StockItemCategory; lowStockOnly?: boolean; search?: string }): Promise<ApiResponse<StockItemDto[]>>;
  lookupSerial(serial: string): Promise<ApiResponse<SerialUnitDto>>;
  traceSerial(serial: string): Promise<ApiResponse<SerialTraceDto>>;
  traceLot(lotNumber: string): Promise<ApiResponse<LotTraceDto>>;
  adjustStock(payload: StockAdjustmentPayload): Promise<ApiResponse<StockItemDto>>;
  transferStock(payload: InternalTransferPayload): Promise<ApiResponse<StockItemDto>>;
  listPurchases(): Promise<ApiResponse<PurchaseOrderDto[]>>;
  createPurchaseOrder(payload: {
    supplierId: string;
    lines: Array<{ productId: string; qty: number }>;
    idempotencyKey: string;
  }): Promise<ApiResponse<PurchaseOrderDto>>;
  receivePurchaseOrder(poId: string, payload: ReceivePoPayload): Promise<ApiResponse<PurchaseOrderDto>>;

  // Showroom Cash Sale
  calculateCashSale(payload: CashSaleCalculatePayload): Promise<ApiResponse<CashSaleTotalsDto>>;
  finalizeCashSale(payload: FinalizeCashSalePayload): Promise<ApiResponse<CashSaleReceiptDto>>;
  listCashSales(): Promise<ApiResponse<CashSaleReceiptDto[]>>;

  // Warranty & Repairs
  checkWarranty(serial: string): Promise<ApiResponse<WarrantyCheckDto>>;
  listWarrantyExclusions(): Promise<ApiResponse<WarrantyExclusionDto[]>>;
  updateWarrantyExclusion(id: string | null, payload: Omit<WarrantyExclusionDto, 'id'>): Promise<ApiResponse<WarrantyExclusionDto>>;
  listRepairs(params?: { status?: RepairOrderStatus }): Promise<ApiResponse<RepairOrderDto[]>>;
  createRepairOrder(payload: {
    serial: string;
    customerPhone: string;
    complaintAr: string;
    idempotencyKey: string;
  }): Promise<ApiResponse<RepairOrderDto>>;
  addRepairLine(
    repairId: string,
    payload: {
      lineType: 'SPARE_PART' | 'LABOR';
      productId?: string;
      descriptionAr: string;
      lotNumber?: string;
      quantity: number;
    },
  ): Promise<ApiResponse<RepairOrderDto>>;
  closeRepairOrder(repairId: string, idempotencyKey: string): Promise<ApiResponse<RepairOrderDto>>;

  // ETA Visibility
  listEtaSubmissions(params?: {
    status?: EtaStatus;
    documentType?: EtaSubmissionRowDto['documentType'];
  }): Promise<ApiResponse<EtaSubmissionRowDto[]>>;
  retryEtaSubmission(
    documentType: EtaSubmissionRowDto['documentType'],
    documentId: string,
    idempotencyKey: string,
  ): Promise<ApiResponse<EtaInfoDto>>;

  // Returns, Cancellations & Credit Notes
  getReversalOptions(documentType: ReversibleDocumentType, documentId: string): Promise<ApiResponse<ReversalOptionsDto>>;
  previewReturn(payload: ReturnPreviewPayload): Promise<ApiResponse<ReturnPreviewDto>>;
  createReturn(payload: CreateReturnPayload): Promise<ApiResponse<ReturnResultDto>>;
}
