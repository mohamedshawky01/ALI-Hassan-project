import type { ErpApiService } from '../ErpApiService';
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
} from '../types';

async function notImplemented(): Promise<never> {
  throw new Error('not implemented');
}

export class HttpOdooBffClient implements ErpApiService {
  getSession(): Promise<ApiResponse<SessionDto>> {
    return notImplemented();
  }
  login(_payload: { username: string; password: string }): Promise<ApiResponse<SessionDto>> {
    return notImplemented();
  }
  logout(): Promise<ApiResponse<null>> {
    return notImplemented();
  }
  listCustomers(_params?: { search?: string }): Promise<ApiResponse<CustomerDto[]>> {
    return notImplemented();
  }
  createCustomer(_payload: Omit<CustomerDto, 'id'> & { idempotencyKey: string }): Promise<ApiResponse<CustomerDto>> {
    return notImplemented();
  }
  listSuppliers(): Promise<ApiResponse<SupplierDto[]>> {
    return notImplemented();
  }
  getOperationStatus(_idempotencyKey: string): Promise<ApiResponse<OperationStatusDto>> {
    return notImplemented();
  }
  getDashboard(): Promise<ApiResponse<DashboardSummaryDto>> {
    return notImplemented();
  }
  listOrders(_params?: { status?: OrderStatus; search?: string }): Promise<ApiResponse<SalesOrderDto[]>> {
    return notImplemented();
  }
  previewOrder(_payload: Omit<CreateOrderPayload, 'idempotencyKey'>): Promise<ApiResponse<SalesOrderDto>> {
    return notImplemented();
  }
  createOrder(_payload: CreateOrderPayload): Promise<ApiResponse<SalesOrderDto>> {
    return notImplemented();
  }
  confirmOrder(_orderId: string, _idempotencyKey: string): Promise<ApiResponse<SalesOrderDto>> {
    return notImplemented();
  }
  deliverOrder(
    _orderId: string,
    _serialsByLineId: Record<string, string[]>,
    _idempotencyKey: string,
  ): Promise<ApiResponse<SalesOrderDto>> {
    return notImplemented();
  }
  getOrder(_orderId: string): Promise<ApiResponse<SalesOrderDto>> {
    return notImplemented();
  }
  updateDraftOrder(_orderId: string, _payload: UpdateDraftOrderPayload): Promise<ApiResponse<SalesOrderDto>> {
    return notImplemented();
  }
  recordOrderPayment(_orderId: string, _payload: RecordPaymentPayload): Promise<ApiResponse<SalesOrderDto>> {
    return notImplemented();
  }
  cancelOrder(_orderId: string, _payload: CancelOrderPayload): Promise<ApiResponse<SalesOrderDto>> {
    return notImplemented();
  }
  listManufacturingOrders(_params?: { status?: MoStatus }): Promise<ApiResponse<ManufacturingOrderDto[]>> {
    return notImplemented();
  }
  updateWorkOrderStep(_moId: string, _workOrderId: string, _status: WorkOrderStatus, _idempotencyKey: string): Promise<ApiResponse<ManufacturingOrderDto>> {
    return notImplemented();
  }
  completeManufacturingOrder(_moId: string, _payload: CompleteMoPayload): Promise<ApiResponse<ManufacturingOrderDto>> {
    return notImplemented();
  }
  transferMoToShowroom(_moId: string, _idempotencyKey: string): Promise<ApiResponse<ManufacturingOrderDto>> {
    return notImplemented();
  }
  createManufacturingOrder(_payload: CreateMoPayload): Promise<ApiResponse<ManufacturingOrderDto>> {
    return notImplemented();
  }
  cancelManufacturingOrder(_moId: string, _payload: CancelMoPayload): Promise<ApiResponse<ManufacturingOrderDto>> {
    return notImplemented();
  }
  listStock(_params?: { category?: StockItemCategory; lowStockOnly?: boolean; search?: string }): Promise<ApiResponse<StockItemDto[]>> {
    return notImplemented();
  }
  lookupSerial(_serial: string): Promise<ApiResponse<SerialUnitDto>> {
    return notImplemented();
  }
  traceSerial(_serial: string): Promise<ApiResponse<SerialTraceDto>> {
    return notImplemented();
  }
  traceLot(_lotNumber: string): Promise<ApiResponse<LotTraceDto>> {
    return notImplemented();
  }
  adjustStock(_payload: StockAdjustmentPayload): Promise<ApiResponse<StockItemDto>> {
    return notImplemented();
  }
  transferStock(_payload: InternalTransferPayload): Promise<ApiResponse<StockItemDto>> {
    return notImplemented();
  }
  listPurchases(): Promise<ApiResponse<PurchaseOrderDto[]>> {
    return notImplemented();
  }
  createPurchaseOrder(_payload: {
    supplierId: string;
    lines: Array<{ productId: string; qty: number }>;
    idempotencyKey: string;
  }): Promise<ApiResponse<PurchaseOrderDto>> {
    return notImplemented();
  }
  receivePurchaseOrder(_poId: string, _payload: ReceivePoPayload): Promise<ApiResponse<PurchaseOrderDto>> {
    return notImplemented();
  }
  calculateCashSale(_payload: CashSaleCalculatePayload): Promise<ApiResponse<CashSaleTotalsDto>> {
    return notImplemented();
  }
  finalizeCashSale(_payload: FinalizeCashSalePayload): Promise<ApiResponse<CashSaleReceiptDto>> {
    return notImplemented();
  }
  listCashSales(): Promise<ApiResponse<CashSaleReceiptDto[]>> {
    return notImplemented();
  }
  checkWarranty(_serial: string): Promise<ApiResponse<WarrantyCheckDto>> {
    return notImplemented();
  }
  listWarrantyExclusions(): Promise<ApiResponse<WarrantyExclusionDto[]>> {
    return notImplemented();
  }
  updateWarrantyExclusion(_id: string | null, _payload: Omit<WarrantyExclusionDto, 'id'>): Promise<ApiResponse<WarrantyExclusionDto>> {
    return notImplemented();
  }
  listRepairs(_params?: { status?: RepairOrderStatus }): Promise<ApiResponse<RepairOrderDto[]>> {
    return notImplemented();
  }
  createRepairOrder(_payload: {
    serial: string;
    customerPhone: string;
    complaintAr: string;
    idempotencyKey: string;
  }): Promise<ApiResponse<RepairOrderDto>> {
    return notImplemented();
  }
  addRepairLine(
    _repairId: string,
    _payload: {
      lineType: 'SPARE_PART' | 'LABOR';
      productId?: string;
      descriptionAr: string;
      lotNumber?: string;
      quantity: number;
    },
  ): Promise<ApiResponse<RepairOrderDto>> {
    return notImplemented();
  }
  closeRepairOrder(_repairId: string, _idempotencyKey: string): Promise<ApiResponse<RepairOrderDto>> {
    return notImplemented();
  }
  listEtaSubmissions(_params?: {
    status?: EtaStatus;
    documentType?: EtaSubmissionRowDto['documentType'];
  }): Promise<ApiResponse<EtaSubmissionRowDto[]>> {
    return notImplemented();
  }
  retryEtaSubmission(
    _documentType: EtaSubmissionRowDto['documentType'],
    _documentId: string,
    _idempotencyKey: string,
  ): Promise<ApiResponse<EtaInfoDto>> {
    return notImplemented();
  }
  getReversalOptions(_documentType: ReversibleDocumentType, _documentId: string): Promise<ApiResponse<ReversalOptionsDto>> {
    return notImplemented();
  }
  previewReturn(_payload: ReturnPreviewPayload): Promise<ApiResponse<ReturnPreviewDto>> {
    return notImplemented();
  }
  createReturn(_payload: CreateReturnPayload): Promise<ApiResponse<ReturnResultDto>> {
    return notImplemented();
  }
}
