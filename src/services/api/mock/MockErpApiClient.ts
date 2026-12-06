import { ErpApiError } from '../errors';
import type { ErpApiService } from '../ErpApiService';
import type {
  ApiErrorCode,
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
  DashboardActivityItemDto,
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
  Permission,
  PurchaseOrderDto,
  ReceivePoPayload,
  RecordPaymentPayload,
  RepairOrderDto,
  RepairOrderStatus,
  ReturnPreviewDto,
  ReturnPreviewPayload,
  ReturnResultDto,
  ReversalAction,
  ReversalOptionsDto,
  ReversibleDocumentType,
  SalesOrderDto,
  SerialTraceDto,
  SerialUnitDto,
  SessionDto,
  StockAdjustmentPayload,
  StockAlertDto,
  StockItemCategory,
  StockItemDto,
  SupplierDto,
  UpdateDraftOrderPayload,
  WarrantyCheckDto,
  WarrantyExclusionDto,
  WorkOrderStatus,
} from '../types';
import {
  buildSessionForUser,
  GOLDEN_PRICING_FIXTURES,
  INITIAL_ACTIVITIES,
  INITIAL_CASH_SALES,
  INITIAL_CUSTOMERS,
  INITIAL_ETA_SUBMISSIONS,
  INITIAL_MANUFACTURING_ORDERS,
  INITIAL_ORDERS,
  INITIAL_PURCHASES,
  INITIAL_REPAIRS,
  INITIAL_SERIAL_TRACES,
  INITIAL_SERIALS,
  INITIAL_STOCK_ITEMS,
  INITIAL_SUPPLIERS,
  INITIAL_WARRANTY_EXCLUSIONS,
  MOCK_USERS,
} from './fixtures';

export interface MockFaultConfig {
  latencyMs: number;
  randomErrorRate: number; // 0..1
  simulateTimeoutAfterSuccess: boolean;
  simulateSerialConflict: boolean;
  simulateUnauthorizedOnce: boolean;
  forceDashboardError: boolean;
  forceDashboardEmpty: boolean;
}

const DEFAULT_FAULT_CONFIG: MockFaultConfig = {
  latencyMs: 90,
  randomErrorRate: 0,
  simulateTimeoutAfterSuccess: false,
  simulateSerialConflict: false,
  simulateUnauthorizedOnce: false,
  forceDashboardError: false,
  forceDashboardEmpty: false,
};

function nowIso(): string {
  return new Date().toISOString();
}

function wrapSuccess<T>(data: T): ApiResponse<T> {
  return {
    success: true,
    data,
    timestamp: nowIso(),
  };
}

function deepClone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export class MockErpApiClient implements ErpApiService {
  private faultConfig: MockFaultConfig = { ...DEFAULT_FAULT_CONFIG };
  private currentSession: SessionDto | null = buildSessionForUser(MOCK_USERS[0]);
  private customers: CustomerDto[] = deepClone(INITIAL_CUSTOMERS);
  private suppliers: SupplierDto[] = deepClone(INITIAL_SUPPLIERS);
  private serials: SerialUnitDto[] = deepClone(INITIAL_SERIALS);
  private stockItems: StockItemDto[] = deepClone(INITIAL_STOCK_ITEMS);
  private orders: SalesOrderDto[] = deepClone(INITIAL_ORDERS);
  private manufacturingOrders: ManufacturingOrderDto[] = deepClone(INITIAL_MANUFACTURING_ORDERS);
  private purchases: PurchaseOrderDto[] = deepClone(INITIAL_PURCHASES);
  private cashSales: CashSaleReceiptDto[] = deepClone(INITIAL_CASH_SALES);
  private warrantyExclusions: WarrantyExclusionDto[] = deepClone(INITIAL_WARRANTY_EXCLUSIONS);
  private repairs: RepairOrderDto[] = deepClone(INITIAL_REPAIRS);
  private serialTraces: Record<string, SerialTraceDto> = deepClone(INITIAL_SERIAL_TRACES);
  private etaSubmissions: EtaSubmissionRowDto[] = deepClone(INITIAL_ETA_SUBMISSIONS);
  private activities: DashboardActivityItemDto[] = deepClone(INITIAL_ACTIVITIES);

  private operations = new Map<string, OperationStatusDto>();
  private idempotencyResults = new Map<string, unknown>();
  private calculationSnapshots = new Map<string, CashSaleTotalsDto>();
  private unconfirmedClientCount = 0;
  private idSeq = 1000;

  private nextId(prefix: string): string {
    this.idSeq += 1;
    return `${prefix}-${Date.now()}-${this.idSeq}`;
  }

  constructor(initialConfig?: Partial<MockFaultConfig>) {
    if (initialConfig) {
      this.faultConfig = { ...DEFAULT_FAULT_CONFIG, ...initialConfig };
    }
  }

  public configureFaults(partial: Partial<MockFaultConfig>): void {
    this.faultConfig = { ...this.faultConfig, ...partial };
  }

  public getFaultConfig(): MockFaultConfig {
    return { ...this.faultConfig };
  }

  public setUnconfirmedCountForTest(count: number): void {
    this.unconfirmedClientCount = Math.max(0, count);
  }

  public resetData(): void {
    this.currentSession = buildSessionForUser(MOCK_USERS[0]);
    this.customers = deepClone(INITIAL_CUSTOMERS);
    this.suppliers = deepClone(INITIAL_SUPPLIERS);
    this.serials = deepClone(INITIAL_SERIALS);
    this.stockItems = deepClone(INITIAL_STOCK_ITEMS);
    this.orders = deepClone(INITIAL_ORDERS);
    this.manufacturingOrders = deepClone(INITIAL_MANUFACTURING_ORDERS);
    this.purchases = deepClone(INITIAL_PURCHASES);
    this.cashSales = deepClone(INITIAL_CASH_SALES);
    this.warrantyExclusions = deepClone(INITIAL_WARRANTY_EXCLUSIONS);
    this.repairs = deepClone(INITIAL_REPAIRS);
    this.serialTraces = deepClone(INITIAL_SERIAL_TRACES);
    this.etaSubmissions = deepClone(INITIAL_ETA_SUBMISSIONS);
    this.activities = deepClone(INITIAL_ACTIVITIES);
    this.operations.clear();
    this.idempotencyResults.clear();
    this.calculationSnapshots.clear();
    this.unconfirmedClientCount = 0;
    this.idSeq = 1000;
    this.faultConfig = { ...DEFAULT_FAULT_CONFIG };
  }

  private async simulateNetwork(skipAuthCheck = false): Promise<void> {
    if (this.faultConfig.latencyMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, this.faultConfig.latencyMs));
    }

    if (this.faultConfig.simulateUnauthorizedOnce && !skipAuthCheck) {
      this.faultConfig.simulateUnauthorizedOnce = false;
      this.currentSession = null;
      throw new ErpApiError({
        code: 'UNAUTHENTICATED',
        messageAr: 'انتهت صلاحية الجلسة. يرجى إعادة تسجيل الدخول للمتابعة دون فقدان البيانات.',
        retryable: false,
      });
    }

    if (this.faultConfig.randomErrorRate > 0 && Math.random() < this.faultConfig.randomErrorRate) {
      throw new ErpApiError({
        code: 'UNKNOWN',
        messageAr: 'تعذر الاتصال بالخادم مؤقتاً. يرجى المحاولة مرة أخرى.',
        retryable: true,
      });
    }
  }

  private requireSession(): SessionDto {
    if (!this.currentSession) {
      throw new ErpApiError({
        code: 'UNAUTHENTICATED',
        messageAr: 'يرجى تسجيل الدخول للمتابعة.',
        retryable: false,
      });
    }
    return this.currentSession;
  }

  private requirePermission(permission: Permission): SessionDto {
    const session = this.requireSession();
    if (!session.permissions.includes(permission)) {
      throw new ErpApiError({
        code: 'FORBIDDEN',
        messageAr: 'ليس لديك صلاحية لتنفيذ هذا الإجراء.',
        details: `Missing permission: ${permission}`,
        retryable: false,
      });
    }
    return session;
  }

  private fail(code: ApiErrorCode, messageAr: string, retryable = false, details?: string): never {
    throw new ErpApiError({ code, messageAr, retryable, details });
  }

  private shapeOrderForSession(order: SalesOrderDto, session: SessionDto): SalesOrderDto {
    const canSeeMargin = session.permissions.includes('margin.view');
    const cloned = deepClone(order);
    if (!canSeeMargin) {
      delete cloned.totalMarginEgp;
      delete cloned.totalMarginPercent;
      cloned.lines = cloned.lines.map((line) => {
        const nextLine = { ...line };
        delete nextLine.marginAmountEgp;
        delete nextLine.marginPercent;
        return nextLine;
      });
    }
    return cloned;
  }

  private shapeStockItemForSession(item: StockItemDto, session: SessionDto): StockItemDto {
    const canSeeCost = session.permissions.includes('cost.view');
    const cloned = deepClone(item);
    if (!canSeeCost) {
      delete cloned.unitCostAvcoEgp;
    }
    if (cloned.trackingType === 'SERIAL') {
      cloned.availableSerials = deepClone(
        this.serials.filter((s) => s.productId === cloned.productId && (s.location === 'SHOWROOM' || s.location === 'WORKSHOP')),
      );
    }
    return cloned;
  }

  private runIdempotentMutation<T>(
    idempotencyKey: string,
    opType: string,
    executor: () => { result: T; refId: string },
  ): ApiResponse<T> {
    if (this.idempotencyResults.has(idempotencyKey)) {
      return wrapSuccess(deepClone(this.idempotencyResults.get(idempotencyKey) as T));
    }

    const { result, refId } = executor();
    this.idempotencyResults.set(idempotencyKey, deepClone(result));
    this.operations.set(idempotencyKey, {
      idempotencyKey,
      state: 'SUCCEEDED',
      resultRef: { type: opType, id: refId },
    });

    if (this.faultConfig.simulateTimeoutAfterSuccess) {
      this.faultConfig.simulateTimeoutAfterSuccess = false;
      throw new ErpApiError(
        {
          code: 'UNKNOWN',
          messageAr: 'انقطع الاتصال قبل استلام تأكيد الخادم. قد تكون العملية قد نُفذت بالفعل.',
          retryable: true,
        },
        { isTimeoutOrNetwork: true },
      );
    }

    return wrapSuccess(deepClone(result));
  }

  // ==========================================
  // Session, Master Data & Operation Recovery
  // ==========================================
  async getSession(): Promise<ApiResponse<SessionDto>> {
    await this.simulateNetwork();
    const session = this.requireSession();
    return wrapSuccess(deepClone(session));
  }

  async login(payload: { username: string; password: string }): Promise<ApiResponse<SessionDto>> {
    await this.simulateNetwork(true);
    const matched = MOCK_USERS.find(
      (u) => u.username === payload.username.trim().toLowerCase() && u.password === payload.password,
    );
    if (!matched) {
      this.fail('VALIDATION', 'اسم المستخدم أو كلمة المرور غير صحيحة.');
    }
    this.currentSession = buildSessionForUser(matched);
    return wrapSuccess(deepClone(this.currentSession));
  }

  async logout(): Promise<ApiResponse<null>> {
    await this.simulateNetwork(true);
    this.currentSession = null;
    return wrapSuccess(null);
  }

  async listCustomers(params?: { search?: string }): Promise<ApiResponse<CustomerDto[]>> {
    await this.simulateNetwork();
    this.requireSession();
    const q = params?.search?.trim();
    const list = q
      ? this.customers.filter((c) => c.nameAr.includes(q) || (c.phone && c.phone.includes(q)))
      : this.customers;
    return wrapSuccess(deepClone(list));
  }

  async createCustomer(payload: Omit<CustomerDto, 'id'> & { idempotencyKey: string }): Promise<ApiResponse<CustomerDto>> {
    await this.simulateNetwork();
    this.requireSession();
    if (!payload.nameAr.trim()) {
      this.fail('VALIDATION', 'اسم العميل مطلوب.');
    }
    return this.runIdempotentMutation(payload.idempotencyKey, 'CUSTOMER', () => {
      const created: CustomerDto = {
        id: `cust-${this.customers.length + 1}`,
        nameAr: payload.nameAr.trim(),
        phone: payload.phone,
        taxId: payload.taxId,
        nationalId: payload.nationalId,
        addressAr: payload.addressAr,
      };
      this.customers.push(created);
      return { result: created, refId: created.id };
    });
  }

  async listSuppliers(): Promise<ApiResponse<SupplierDto[]>> {
    await this.simulateNetwork();
    this.requireSession();
    return wrapSuccess(deepClone(this.suppliers));
  }

  async getOperationStatus(idempotencyKey: string): Promise<ApiResponse<OperationStatusDto>> {
    await this.simulateNetwork();
    this.requireSession();
    const found = this.operations.get(idempotencyKey);
    if (!found) {
      return wrapSuccess({
        idempotencyKey,
        state: 'NOT_FOUND',
      });
    }
    return wrapSuccess(deepClone(found));
  }

  // ==========================================
  // Dashboard
  // ==========================================
  async getDashboard(): Promise<ApiResponse<DashboardSummaryDto>> {
    await this.simulateNetwork();
    this.requireSession();

    if (this.faultConfig.forceDashboardError) {
      this.fail('UNKNOWN', 'تعذر تحميل بيانات لوحة المتابعة التشغيلية من الخادم.', true);
    }

    if (this.faultConfig.forceDashboardEmpty) {
      return wrapSuccess({
        kpis: {
          todaySalesTotalEgp: 0,
          todaySalesCount: 0,
          draftOrdersCount: 0,
          openManufacturingOrdersCount: 0,
          openRepairsCount: 0,
          lowStockAlertsCount: 0,
          etaRejectedCount: 0,
          unconfirmedOperationsCount: this.unconfirmedClientCount,
        },
        lowStockHighlights: [],
        recentActivities: [],
      });
    }

    const lowStockHighlights: StockAlertDto[] = this.stockItems
      .filter((item) => item.isLowStock)
      .map((item) => ({
        productId: item.productId,
        nameAr: item.nameAr,
        category: item.category,
        qtyTotal: item.qtyTotal,
        reorderMinQty: item.reorderMinQty,
        suggestedAction: item.category === 'FINISHED_FRIDGE' ? 'CREATE_MO' : 'CREATE_PO',
      }));

    const todaySalesTotalEgp = this.cashSales.reduce((acc, s) => acc + s.totals.grandTotalInclVatEgp, 0);
    const draftOrdersCount = this.orders.filter((o) => o.status === 'DRAFT').length;
    const openManufacturingOrdersCount = this.manufacturingOrders.filter(
      (mo) => mo.status === 'PLANNED' || mo.status === 'IN_PROGRESS' || mo.status === 'DONE',
    ).length;
    const openRepairsCount = this.repairs.filter((r) => r.status !== 'COMPLETED' && r.status !== 'INVOICED').length;
    const etaRejectedCount = this.etaSubmissions.filter((e) => e.eta.status === 'REJECTED').length;

    return wrapSuccess({
      kpis: {
        todaySalesTotalEgp,
        todaySalesCount: this.cashSales.length,
        draftOrdersCount,
        openManufacturingOrdersCount,
        openRepairsCount,
        lowStockAlertsCount: lowStockHighlights.length,
        etaRejectedCount,
        unconfirmedOperationsCount: this.unconfirmedClientCount,
      },
      lowStockHighlights,
      recentActivities: deepClone(this.activities),
    });
  }

  // ==========================================
  // Sales & Orders
  // ==========================================
  async listOrders(params?: { status?: OrderStatus; search?: string }): Promise<ApiResponse<SalesOrderDto[]>> {
    await this.simulateNetwork();
    const session = this.requireSession();
    let result = this.orders;
    if (params?.status) {
      result = result.filter((o) => o.status === params.status);
    }
    if (params?.search?.trim()) {
      const q = params.search.trim().toUpperCase();
      result = result.filter(
        (o) =>
          o.orderNumber.toUpperCase().includes(q) ||
          o.customerNameAr.toUpperCase().includes(q) ||
          o.customerPhone.includes(q),
      );
    }
    return wrapSuccess(result.map((o) => this.shapeOrderForSession(o, session)));
  }

  async previewOrder(payload: Omit<CreateOrderPayload, 'idempotencyKey'>): Promise<ApiResponse<SalesOrderDto>> {
    await this.simulateNetwork();
    const session = this.requirePermission('order.create');
    const customer = this.customers.find((c) => c.id === payload.customerId);
    if (!customer) {
      this.fail('VALIDATION', 'العميل المختار غير موجود.');
    }
    const built = this.buildOrderFromPayload(customer, payload.lines, session, 'PREVIEW');
    return wrapSuccess(this.shapeOrderForSession(built, session));
  }

  async createOrder(payload: CreateOrderPayload): Promise<ApiResponse<SalesOrderDto>> {
    await this.simulateNetwork();
    const session = this.requirePermission('order.create');
    const customer = this.customers.find((c) => c.id === payload.customerId);
    if (!customer) {
      this.fail('VALIDATION', 'العميل المختار غير موجود.');
    }
    return this.runIdempotentMutation(payload.idempotencyKey, 'ORDER', () => {
      const orderNumber = `SO-2026-0${144 + this.orders.length}`;
      const built = this.buildOrderFromPayload(customer, payload.lines, session, orderNumber);
      this.orders.unshift(built);
      this.activities.unshift({
        id: this.nextId('act'),
        type: 'ORDER',
        titleAr: `إنشاء مسودة طلب بيع ${built.orderNumber}`,
        subtitleAr: `${built.customerNameAr} · ${built.lines.length} بنود`,
        amountEgp: built.grandTotalInclVatEgp,
        createdAt: nowIso(),
        targetRoute: `/orders/${built.id}`,
      });
      return { result: this.shapeOrderForSession(built, session), refId: built.id };
    });
  }

  private buildOrderFromPayload(
    customer: CustomerDto,
    rawLines: CreateOrderPayload['lines'],
    session: SessionDto,
    orderNumber: string,
  ): SalesOrderDto {
    if (!rawLines || rawLines.length === 0) {
      this.fail('VALIDATION', 'أضف بنداً واحداً على الأقل إلى أمر البيع.');
    }

    let subtotalExclVatEgp = 0;
    let totalVatEgp = 0;
    let grandTotalInclVatEgp = 0;
    let totalMarginEgp = 0;
    let totalCostEgp = 0;

    const lines = rawLines.map((rl) => {
      const stock = this.stockItems.find((s) => s.productId === rl.productId);
      const pricing = GOLDEN_PRICING_FIXTURES[rl.productId];
      if (!stock || !pricing) {
        this.fail('VALIDATION', 'المنتج غير معرف في قائمة الأسعار.');
      }
      if (!Number.isInteger(rl.quantity) || rl.quantity < 1) {
        this.fail('VALIDATION', 'كمية الصنف يجب أن تكون عدداً صحيحاً لا يقل عن 1.');
      }

      const discountPercent = rl.discountPercent ?? 0;
      if (discountPercent < 0 || discountPercent > 100) {
        this.fail('VALIDATION', 'نسبة الخصم يجب أن تكون بين 0% و 100%.');
      }
      if (discountPercent > 0 && !session.permissions.includes('discount.apply')) {
        this.fail('FORBIDDEN', 'ليس لديك صلاحية تطبيق خصم على بنود الطلب.');
      }
      const userLimit = session.discountLimitPercent ?? 0;
      if (discountPercent > userLimit && !session.permissions.includes('discount.approve')) {
        this.fail(
          'DISCOUNT_LIMIT_EXCEEDED',
          `نسبة الخصم (${discountPercent}%) تتجاوز الحد المسموح لصلاحيتك (${userLimit}%).`,
        );
      }

      const lineBase = Math.round(pricing.unitPriceExclVatEgp * rl.quantity * (1 - discountPercent / 100));
      const vatAmountEgp = Math.round(lineBase * (pricing.vatRatePercent / 100));
      const lineTotalInclVatEgp = lineBase + vatAmountEgp;
      const lineCost = pricing.unitCostAvcoEgp * rl.quantity;
      const marginAmountEgp = lineBase - lineCost;
      const marginPercent = lineBase > 0 ? Number(((marginAmountEgp / lineBase) * 100).toFixed(2)) : 0;

      subtotalExclVatEgp += lineBase;
      totalVatEgp += vatAmountEgp;
      grandTotalInclVatEgp += lineTotalInclVatEgp;
      totalMarginEgp += marginAmountEgp;
      totalCostEgp += lineCost;

      return {
        id: this.nextId('line'),
        productId: rl.productId,
        productNameAr: stock.nameAr,
        sizeVariant: stock.sizeVariant ?? '150CM',
        quantity: rl.quantity,
        fulfillmentRoute: rl.fulfillmentRoute,
        assignedSerials: [],
        unitPriceExclVatEgp: pricing.unitPriceExclVatEgp,
        discountPercent,
        vatRatePercent: pricing.vatRatePercent,
        vatAmountEgp,
        lineTotalInclVatEgp,
        marginAmountEgp,
        marginPercent,
        customSpecsAr: rl.customSpecsAr?.trim() || undefined,
      };
    });

    const totalMarginPercent =
      subtotalExclVatEgp > 0 ? Number((((subtotalExclVatEgp - totalCostEgp) / subtotalExclVatEgp) * 100).toFixed(2)) : 0;

    return {
      id: this.nextId('ord'),
      orderNumber,
      customerId: customer.id,
      customerNameAr: customer.nameAr,
      customerPhone: customer.phone ?? '',
      status: 'DRAFT',
      createdAt: nowIso(),
      linkedMoIds: [],
      lines,
      subtotalExclVatEgp,
      totalVatEgp,
      grandTotalInclVatEgp,
      paymentStatus: 'UNPAID',
      payments: [],
      amountPaidEgp: 0,
      balanceDueEgp: grandTotalInclVatEgp,
      totalMarginEgp,
      totalMarginPercent,
      version: 1,
      createdByNameAr: session.displayNameAr,
    };
  }

  private buildDefaultRequiredLots(): ManufacturingOrderDto['requiredLots'] {
    const compIds = ['comp-cmp-05', 'comp-thm-01'];
    return compIds
      .map((cid) => {
        const comp = this.stockItems.find((s) => s.productId === cid);
        if (!comp) return null;
        return {
          componentId: comp.productId,
          componentNameAr: comp.nameAr,
          requiresLot: true,
          availableLots: (comp.availableLots ?? [])
            .filter((l) => l.qtyOnHand > 0)
            .map((l) => ({ lotNumber: l.lotNumber, qtyAvailable: l.qtyOnHand })),
          qtyRequired: 1,
        };
      })
      .filter((entry): entry is NonNullable<typeof entry> => entry !== null);
  }

  private buildStandardWorkOrders(): ManufacturingOrderDto['workOrders'] {
    return [
      {
        id: this.nextId('wo'),
        sequence: 1,
        operationNameAr: 'تجميع الهيكل والعزل الحراري',
        workcenterNameAr: 'خط الهيكل',
        status: 'READY',
      },
      {
        id: this.nextId('wo'),
        sequence: 2,
        operationNameAr: 'تركيب الكمبريسور ودائرة الفريون',
        workcenterNameAr: 'قسم التبريد',
        status: 'PENDING',
      },
      {
        id: this.nextId('wo'),
        sequence: 3,
        operationNameAr: 'تركيب الزجاج واختبار التبريد 24 ساعة',
        workcenterNameAr: 'الاختبار النهائي',
        status: 'PENDING',
      },
    ];
  }

  async confirmOrder(orderId: string, idempotencyKey: string): Promise<ApiResponse<SalesOrderDto>> {
    await this.simulateNetwork();
    const session = this.requirePermission('order.confirm');
    return this.runIdempotentMutation(idempotencyKey, 'ORDER_CONFIRM', () => {
      const order = this.orders.find((o) => o.id === orderId);
      if (!order) {
        this.fail('VALIDATION', 'أمر البيع غير موجود.');
      }
      if (order.status !== 'DRAFT') {
        this.fail('CONFLICT_STALE_VERSION', 'تم تأكيد أو إلغاء هذا الطلب مسبقاً.');
      }

      const createdMoIds: string[] = [];
      for (const line of order.lines) {
        if (line.fulfillmentRoute === 'MTO') {
          for (let unitIdx = 0; unitIdx < line.quantity; unitIdx += 1) {
            const moId = this.nextId('mo');
            const moNumber = `MO-2026-00${90 + this.manufacturingOrders.length}`;
            const mo: ManufacturingOrderDto = {
              id: moId,
              moNumber,
              productId: line.productId,
              productNameAr: line.productNameAr,
              sizeVariant: line.sizeVariant,
              routeOrigin: 'MTO',
              linkedOrderNumber: order.orderNumber,
              customerNameAr: order.customerNameAr,
              targetLocation: 'DELIVERY_STAGING',
              status: 'PLANNED',
              workOrders: this.buildStandardWorkOrders(),
              requiredLots: this.buildDefaultRequiredLots(),
              createdAt: nowIso(),
            };
            this.manufacturingOrders.unshift(mo);
            createdMoIds.push(mo.id);
          }
        }
      }

      order.linkedMoIds = createdMoIds;
      order.status = createdMoIds.length > 0 ? 'IN_ASSEMBLY' : 'CONFIRMED';
      order.confirmedAt = nowIso();
      order.version += 1;

      this.activities.unshift({
        id: this.nextId('act'),
        type: 'ORDER',
        titleAr:
          createdMoIds.length > 0
            ? `تأكيد طلب MTO ${order.orderNumber} وإنشاء ${createdMoIds.length} أمر تصنيع`
            : `تأكيد أمر بيع ${order.orderNumber}`,
        subtitleAr: order.customerNameAr,
        amountEgp: order.grandTotalInclVatEgp,
        createdAt: nowIso(),
        targetRoute: `/orders/${order.id}`,
      });

      return { result: this.shapeOrderForSession(order, session), refId: order.id };
    });
  }

  async deliverOrder(
    orderId: string,
    serialsByLineId: Record<string, string[]>,
    idempotencyKey: string,
  ): Promise<ApiResponse<SalesOrderDto>> {
    await this.simulateNetwork();
    const session = this.requirePermission('order.deliver');
    return this.runIdempotentMutation(idempotencyKey, 'ORDER_DELIVER', () => {
      const order = this.orders.find((o) => o.id === orderId);
      if (!order) {
        this.fail('VALIDATION', 'أمر البيع غير موجود.');
      }
      if (order.status !== 'CONFIRMED' && order.status !== 'READY') {
        this.fail('VALIDATION', 'الطلب غير جاهز للتسليم بعد.');
      }

      if (this.faultConfig.simulateSerialConflict) {
        this.faultConfig.simulateSerialConflict = false;
        this.fail('SERIAL_ALREADY_SOLD', 'تم بيع أو تخصيص أحد السيريالات بالفعل من جهاز آخر.');
      }

      const usedSerials = new Set<string>();
      const pendingSerialUnits: SerialUnitDto[] = [];

      for (const line of order.lines) {
        const requested = (serialsByLineId[line.id] ?? [])
          .map((s) => s.trim().toUpperCase())
          .filter(Boolean);
        if (requested.length !== line.quantity) {
          this.fail(
            'VALIDATION',
            `يجب تحديد ${line.quantity} سيريال للصنف ${line.productNameAr}.`,
          );
        }
        for (const ser of requested) {
          if (usedSerials.has(ser)) {
            this.fail('VALIDATION', `السيريال ${ser} مكرر في طلب التسليم.`);
          }
          usedSerials.add(ser);

          const unit = this.serials.find((s) => s.serial.toUpperCase() === ser);
          if (!unit) {
            this.fail('SERIAL_NOT_AVAILABLE', `السيريال ${ser} غير موجود في المخزون.`);
          }
          if (unit.productId !== line.productId) {
            this.fail('VALIDATION', `السيريال ${ser} لا يطابق الصنف ${line.productNameAr}.`);
          }
          if (unit.location === 'SOLD') {
            this.fail('SERIAL_ALREADY_SOLD', `السيريال ${ser} تم بيعه مسبقاً.`);
          }
          if (unit.location !== 'SHOWROOM' && unit.location !== 'WORKSHOP') {
            this.fail('SERIAL_NOT_AVAILABLE', `السيريال ${ser} غير متاح للتسليم (${unit.location}).`);
          }
          pendingSerialUnits.push(unit);
        }
      }

      for (const line of order.lines) {
        const assigned = (serialsByLineId[line.id] ?? []).map((s) => s.trim().toUpperCase());
        line.assignedSerials = assigned;
      }

      const deliveredAt = nowIso();
      for (const unit of pendingSerialUnits) {
        const stock = this.stockItems.find((s) => s.productId === unit.productId);
        if (stock) {
          if (unit.location === 'SHOWROOM') {
            stock.qtyShowroom = Math.max(0, stock.qtyShowroom - 1);
          } else if (unit.location === 'WORKSHOP') {
            stock.qtyWorkshop = Math.max(0, stock.qtyWorkshop - 1);
          }
          stock.qtyTotal = stock.qtyShowroom + stock.qtyWorkshop;
          stock.isLowStock = stock.qtyTotal <= stock.reorderMinQty;
        }
        unit.location = 'SOLD';

        const existingTrace = this.serialTraces[unit.serial];
        if (existingTrace) {
          existingTrace.currentLocation = 'SOLD';
          existingTrace.sale = {
            documentType: 'ORDER',
            documentNumber: order.orderNumber,
            soldAt: deliveredAt,
            customerNameAr: order.customerNameAr,
            customerPhone: order.customerPhone,
          };
        }
      }

      order.status = 'DELIVERED';
      order.version += 1;
      order.eta = {
        documentKind: 'E_INVOICE',
        status: 'PENDING',
        requiredAction: 'NONE',
        lastUpdatedAt: deliveredAt,
      };

      this.etaSubmissions.unshift({
        documentType: 'ORDER',
        documentId: order.id,
        documentNumber: order.orderNumber,
        customerNameAr: order.customerNameAr,
        amountEgp: order.grandTotalInclVatEgp,
        eta: deepClone(order.eta),
      });
      this.activities.unshift({
        id: this.nextId('act'),
        type: 'ORDER',
        titleAr: `تسليم أمر بيع ${order.orderNumber} وبدء الضمان`,
        subtitleAr: `${order.customerNameAr} · ${order.lines.flatMap((l) => l.assignedSerials).join('، ')}`,
        amountEgp: order.grandTotalInclVatEgp,
        etaStatus: order.eta.status,
        createdAt: deliveredAt,
        targetRoute: `/orders/${order.id}`,
      });

      return { result: this.shapeOrderForSession(order, session), refId: order.id };
    });
  }

  async getOrder(orderId: string): Promise<ApiResponse<SalesOrderDto>> {
    await this.simulateNetwork();
    const session = this.requireSession();
    const order = this.orders.find((o) => o.id === orderId);
    if (!order) {
      this.fail('VALIDATION', 'أمر البيع غير موجود.');
    }
    return wrapSuccess(this.shapeOrderForSession(order, session));
  }

  async updateDraftOrder(orderId: string, payload: UpdateDraftOrderPayload): Promise<ApiResponse<SalesOrderDto>> {
    await this.simulateNetwork();
    const session = this.requirePermission('order.create');
    return this.runIdempotentMutation(payload.idempotencyKey, 'ORDER_UPDATE', () => {
      const order = this.orders.find((o) => o.id === orderId);
      if (!order) {
        this.fail('VALIDATION', 'أمر البيع غير موجود.');
      }
      if (order.status !== 'DRAFT') {
        this.fail('CONFLICT_STALE_VERSION', 'لا يمكن تعديل بنود طلب مؤكد أو ملغى.');
      }
      if (order.version !== payload.expectedVersion) {
        this.fail('CONFLICT_STALE_VERSION', 'تم تعديل الطلب من جلسة أخرى. يرجى تحديث البيانات.');
      }
      const customer = this.customers.find((c) => c.id === order.customerId);
      if (!customer) {
        this.fail('VALIDATION', 'بيانات العميل غير متوفرة.');
      }
      const rebuilt = this.buildOrderFromPayload(customer, payload.lines, session, order.orderNumber);
      rebuilt.id = order.id;
      rebuilt.createdAt = order.createdAt;
      rebuilt.version = order.version + 1;
      const idx = this.orders.findIndex((o) => o.id === orderId);
      this.orders[idx] = rebuilt;
      return { result: this.shapeOrderForSession(rebuilt, session), refId: rebuilt.id };
    });
  }

  async recordOrderPayment(orderId: string, payload: RecordPaymentPayload): Promise<ApiResponse<SalesOrderDto>> {
    await this.simulateNetwork();
    const session = this.requirePermission('payment.record');
    return this.runIdempotentMutation(payload.idempotencyKey, 'ORDER_PAYMENT', () => {
      const order = this.orders.find((o) => o.id === orderId);
      if (!order) {
        this.fail('VALIDATION', 'أمر البيع غير موجود.');
      }
      if (order.status === 'DRAFT' || order.status === 'CANCELLED') {
        this.fail('VALIDATION', 'يجب تأكيد الطلب أولاً قبل تسجيل العربون أو الدفعات.');
      }
      if (!Number.isFinite(payload.amountEgp) || payload.amountEgp <= 0) {
        this.fail('VALIDATION', 'قيمة الدفعة يجب أن تكون أكبر من صفر.');
      }
      if (payload.amountEgp > order.balanceDueEgp) {
        this.fail('VALIDATION', 'المبلغ المدخل يتجاوز المتبقي المستحق على الطلب.');
      }

      const paidAt = nowIso();
      order.payments.push({
        id: this.nextId('pay'),
        paidAt,
        amountEgp: payload.amountEgp,
        method: payload.method,
        kind: payload.kind,
        receivedByNameAr: session.displayNameAr,
        documentNumber: `PAY-2026-${order.payments.length + 100}`,
      });
      order.amountPaidEgp += payload.amountEgp;
      order.balanceDueEgp = Math.max(0, order.grandTotalInclVatEgp - order.amountPaidEgp);
      order.paymentStatus = order.balanceDueEgp === 0 ? 'PAID' : 'DEPOSIT_PAID';
      order.version += 1;

      this.activities.unshift({
        id: this.nextId('act'),
        type: 'ORDER',
        titleAr:
          payload.kind === 'DEPOSIT'
            ? `تسجيل عربون على ${order.orderNumber}`
            : `تحصيل دفعة للطلب ${order.orderNumber}`,
        subtitleAr: order.customerNameAr,
        amountEgp: payload.amountEgp,
        createdAt: paidAt,
        targetRoute: `/orders/${order.id}`,
      });

      return { result: this.shapeOrderForSession(order, session), refId: order.id };
    });
  }

  async cancelOrder(orderId: string, payload: CancelOrderPayload): Promise<ApiResponse<SalesOrderDto>> {
    await this.simulateNetwork();
    const session = this.requirePermission('order.cancel');
    return this.runIdempotentMutation(payload.idempotencyKey, 'ORDER_CANCEL', () => {
      const order = this.orders.find((o) => o.id === orderId);
      if (!order) {
        this.fail('VALIDATION', 'أمر البيع غير موجود.');
      }
      if (order.status === 'DELIVERED') {
        this.fail('VALIDATION', 'لا يمكن إلغاء طلب تم تسليمه؛ استخدم شاشة المرتجعات.');
      }
      if (order.status === 'CANCELLED') {
        this.fail('CONFLICT_STALE_VERSION', 'تم إلغاء هذا الطلب مسبقاً.');
      }
      order.status = 'CANCELLED';
      order.version += 1;

      for (const moId of order.linkedMoIds) {
        const mo = this.manufacturingOrders.find((m) => m.id === moId);
        if (mo && (mo.status === 'PLANNED' || mo.status === 'IN_PROGRESS')) {
          mo.status = 'CANCELLED';
        }
      }

      this.activities.unshift({
        id: this.nextId('act'),
        type: 'ORDER',
        titleAr: `إلغاء أمر بيع ${order.orderNumber}`,
        subtitleAr: payload.noteAr?.trim() || order.customerNameAr,
        createdAt: nowIso(),
        targetRoute: `/orders/${order.id}`,
      });

      return { result: this.shapeOrderForSession(order, session), refId: order.id };
    });
  }

  // ==========================================
  // Manufacturing / Assembly
  // ==========================================
  async listManufacturingOrders(params?: { status?: MoStatus }): Promise<ApiResponse<ManufacturingOrderDto[]>> {
    await this.simulateNetwork();
    this.requireSession();
    const list = params?.status
      ? this.manufacturingOrders.filter((m) => m.status === params.status)
      : this.manufacturingOrders;
    // Required lots are re-shaped from live component stock so a lot received
    // from a purchase order is immediately selectable on an open MO.
    const shaped = list.map((mo) => {
      const copy = deepClone(mo);
      if (copy.status !== 'DONE' && copy.status !== 'TRANSFERRED' && copy.status !== 'CANCELLED') {
        copy.requiredLots = this.buildDefaultRequiredLots();
      }
      return copy;
    });
    return wrapSuccess(shaped);
  }

  async updateWorkOrderStep(
    moId: string,
    workOrderId: string,
    status: WorkOrderStatus,
    idempotencyKey: string,
  ): Promise<ApiResponse<ManufacturingOrderDto>> {
    await this.simulateNetwork();
    this.requirePermission('mo.complete');
    return this.runIdempotentMutation(idempotencyKey, 'MO_UPDATE_WORK_ORDER_STEP', () => {
      const mo = this.manufacturingOrders.find((m) => m.id === moId);
      if (!mo) {
        this.fail('VALIDATION', 'أمر التصنيع غير موجود.');
      }
      if (mo.status === 'DONE' || mo.status === 'TRANSFERRED' || mo.status === 'CANCELLED') {
        this.fail('VALIDATION', 'لا يمكن تعديل خطوات أمر تصنيع مكتمل أو ملغى.');
      }
      const step = mo.workOrders.find((w) => w.id === workOrderId);
      if (!step) {
        this.fail('VALIDATION', 'خطوة التشغيل غير موجودة.');
      }
      step.status = status;
      if (status === 'DONE') {
        step.completedAt = nowIso();
        const nextStep = mo.workOrders.find(
          (w) => w.sequence > step.sequence && w.status === 'PENDING',
        );
        if (nextStep) {
          nextStep.status = 'READY';
        }
      } else {
        step.completedAt = undefined;
      }
      if (mo.status === 'PLANNED') {
        mo.status = 'IN_PROGRESS';
      }
      return { result: deepClone(mo), refId: mo.id };
    });
  }

  async completeManufacturingOrder(
    moId: string,
    payload: CompleteMoPayload,
  ): Promise<ApiResponse<ManufacturingOrderDto>> {
    await this.simulateNetwork();
    this.requirePermission('mo.complete');
    return this.runIdempotentMutation(payload.idempotencyKey, 'MO_COMPLETE', () => {
      const mo = this.manufacturingOrders.find((m) => m.id === moId);
      if (!mo) {
        this.fail('VALIDATION', 'أمر التصنيع غير موجود.');
      }
      if (mo.status === 'CANCELLED' || mo.status === 'DONE' || mo.status === 'TRANSFERRED') {
        this.fail('CONFLICT_STALE_VERSION', 'أمر التصنيع مكتمل أو ملغى بالفعل.');
      }

      const cleanSerial = payload.assignedSerial.trim().toUpperCase();
      if (!cleanSerial) {
        this.fail('VALIDATION', 'يجب إدخال رقم السيريال للوحدة المصنعة.');
      }
      if (/[\u0600-\u06FF]/.test(cleanSerial)) {
        this.fail('VALIDATION', 'السيريال يجب أن يُكتب بحروف إنجليزية وأرقام فقط.');
      }
      const existingSerial = this.serials.find((s) => s.serial.toUpperCase() === cleanSerial);
      if (existingSerial) {
        this.fail('SERIAL_NOT_AVAILABLE', `رقم السيريال ${cleanSerial} مستخدم بالفعل لوحدة أخرى.`);
      }

      for (const req of mo.requiredLots) {
        if (!req.requiresLot) continue;
        const chosen = payload.consumedLots.find((cl) => cl.componentId === req.componentId);
        if (!chosen || !chosen.lotNumber.trim()) {
          this.fail('LOT_INSUFFICIENT', `يرجى تحديد رقم اللوط لمكون: ${req.componentNameAr}.`);
        }
        const compStock = this.stockItems.find((s) => s.productId === req.componentId);
        const lotObj = compStock?.availableLots?.find(
          (l) => l.lotNumber.toUpperCase() === chosen.lotNumber.trim().toUpperCase(),
        );
        if (!compStock || !lotObj || lotObj.qtyOnHand < req.qtyRequired) {
          this.fail(
            'LOT_INSUFFICIENT',
            `رصيد اللوط ${chosen.lotNumber} غير كافٍ لمكون ${req.componentNameAr}.`,
          );
        }
      }

      for (const consumed of payload.consumedLots) {
        const compStock = this.stockItems.find((s) => s.productId === consumed.componentId);
        const lotObj = compStock?.availableLots?.find(
          (l) => l.lotNumber.toUpperCase() === consumed.lotNumber.trim().toUpperCase(),
        );
        if (compStock && lotObj) {
          lotObj.qtyOnHand = Math.max(0, lotObj.qtyOnHand - 1);
          compStock.qtyWorkshop = Math.max(0, compStock.qtyWorkshop - 1);
          compStock.qtyTotal = compStock.qtyShowroom + compStock.qtyWorkshop;
          compStock.isLowStock = compStock.qtyTotal <= compStock.reorderMinQty;
        }
      }

      const completedAt = nowIso();
      for (const wo of mo.workOrders) {
        if (wo.status !== 'DONE') {
          wo.status = 'DONE';
          wo.completedAt = completedAt;
        }
      }

      const stock = this.stockItems.find((s) => s.productId === mo.productId);
      const location: SerialUnitDto['location'] = payload.transferToShowroom ? 'SHOWROOM' : 'WORKSHOP';
      this.serials.push({
        serial: cleanSerial,
        productId: mo.productId,
        productNameAr: mo.productNameAr,
        sizeVariant: mo.sizeVariant,
        location,
        unitPriceExclVatEgp: stock?.salePriceExclVatEgp ?? 30000,
        manufacturedAt: completedAt,
      });

      mo.assignedSerial = cleanSerial;
      mo.consumedLots = payload.consumedLots.map((c) => ({
        componentId: c.componentId,
        lotNumber: c.lotNumber.trim().toUpperCase(),
      }));
      mo.status = payload.transferToShowroom ? 'TRANSFERRED' : 'DONE';
      mo.completedAt = completedAt;

      if (stock) {
        if (location === 'SHOWROOM') stock.qtyShowroom += 1;
        else stock.qtyWorkshop += 1;
        stock.qtyTotal = stock.qtyShowroom + stock.qtyWorkshop;
        stock.isLowStock = stock.qtyTotal <= stock.reorderMinQty;
      }

      this.serialTraces[cleanSerial] = {
        serial: cleanSerial,
        productNameAr: mo.productNameAr,
        manufacturedAt: completedAt,
        moNumber: mo.moNumber,
        consumedLots: mo.consumedLots.map((cl) => {
          const comp = this.stockItems.find((s) => s.productId === cl.componentId);
          const lotMeta = comp?.availableLots?.find(
            (l) => l.lotNumber.toUpperCase() === cl.lotNumber,
          );
          return {
            componentId: cl.componentId,
            componentNameAr: comp?.nameAr ?? cl.componentId,
            lotNumber: cl.lotNumber,
            supplierBatchRef: lotMeta?.supplierBatchRef,
          };
        }),
        currentLocation: location,
        repairs: [],
      };

      // Synchronize MTO linked SalesOrder if all MOs are completed
      if (mo.linkedOrderNumber) {
        const linkedOrder = this.orders.find((o) => o.orderNumber === mo.linkedOrderNumber);
        if (linkedOrder) {
          for (const line of linkedOrder.lines) {
            if (
              line.productId === mo.productId &&
              line.fulfillmentRoute === 'MTO' &&
              line.assignedSerials.length < line.quantity
            ) {
              line.assignedSerials.push(cleanSerial);
              break;
            }
          }
          const linkedMos = this.manufacturingOrders.filter((m) =>
            linkedOrder.linkedMoIds.includes(m.id),
          );
          const allDone =
            linkedMos.length > 0 &&
            linkedMos.every((m) => m.status === 'DONE' || m.status === 'TRANSFERRED');
          if (allDone && linkedOrder.status === 'IN_ASSEMBLY') {
            linkedOrder.status = 'READY';
            linkedOrder.version += 1;
          }
        }
      }

      this.activities.unshift({
        id: this.nextId('act'),
        type: 'MO',
        titleAr: `إتمام تصنيع ${mo.moNumber} — سيريال ${cleanSerial}`,
        subtitleAr: payload.transferToShowroom
          ? `${mo.productNameAr} · مُرحّل للمعرض`
          : `${mo.productNameAr} · جاهز بالورشة`,
        createdAt: completedAt,
        targetRoute: `/manufacturing/${mo.id}`,
      });

      return { result: deepClone(mo), refId: mo.id };
    });
  }

  async transferMoToShowroom(moId: string, idempotencyKey: string): Promise<ApiResponse<ManufacturingOrderDto>> {
    await this.simulateNetwork();
    this.requirePermission('stock.transfer');
    return this.runIdempotentMutation(idempotencyKey, 'MO_TRANSFER', () => {
      const mo = this.manufacturingOrders.find((m) => m.id === moId);
      if (!mo || !mo.assignedSerial) {
        this.fail('VALIDATION', 'أمر التصنيع غير مكتمل أو بدون سيريال.');
      }
      const serial = this.serials.find((s) => s.serial === mo.assignedSerial);
      if (serial && serial.location === 'WORKSHOP') {
        serial.location = 'SHOWROOM';
        const stock = this.stockItems.find((s) => s.productId === mo.productId);
        if (stock) {
          stock.qtyWorkshop = Math.max(0, stock.qtyWorkshop - 1);
          stock.qtyShowroom += 1;
          stock.qtyTotal = stock.qtyShowroom + stock.qtyWorkshop;
          stock.isLowStock = stock.qtyTotal <= stock.reorderMinQty;
        }
        if (this.serialTraces[serial.serial]) {
          this.serialTraces[serial.serial].currentLocation = 'SHOWROOM';
        }
      }
      mo.status = 'TRANSFERRED';
      this.activities.unshift({
        id: this.nextId('act'),
        type: 'MO',
        titleAr: `ترحيل ${mo.assignedSerial} إلى المعرض`,
        subtitleAr: `${mo.moNumber} · ${mo.productNameAr}`,
        createdAt: nowIso(),
        targetRoute: `/manufacturing/${mo.id}`,
      });
      return { result: deepClone(mo), refId: mo.id };
    });
  }

  async createManufacturingOrder(payload: CreateMoPayload): Promise<ApiResponse<ManufacturingOrderDto>> {
    await this.simulateNetwork();
    this.requirePermission('mo.create');
    return this.runIdempotentMutation(payload.idempotencyKey, 'MO_CREATE', () => {
      const stock = this.stockItems.find((s) => s.productId === payload.productId);
      if (!stock || stock.category !== 'FINISHED_FRIDGE') {
        this.fail('VALIDATION', 'الصنف المختار غير صالح للتصنيع.');
      }
      const createdAt = nowIso();
      const mo: ManufacturingOrderDto = {
        id: this.nextId('mo'),
        moNumber: `MO-2026-00${90 + this.manufacturingOrders.length}`,
        productId: stock.productId,
        productNameAr: stock.nameAr,
        sizeVariant: stock.sizeVariant ?? '150CM',
        routeOrigin: 'MTS',
        targetLocation: payload.targetLocation,
        status: 'PLANNED',
        workOrders: this.buildStandardWorkOrders(),
        requiredLots: this.buildDefaultRequiredLots(),
        createdAt,
      };
      this.manufacturingOrders.unshift(mo);
      this.activities.unshift({
        id: this.nextId('act'),
        type: 'MO',
        titleAr: `أمر تصنيع جديد ${mo.moNumber}`,
        subtitleAr: `${mo.productNameAr} · ${payload.targetLocation === 'SHOWROOM' ? 'للمعرض' : 'للتسليم'}`,
        createdAt,
        targetRoute: `/manufacturing/${mo.id}`,
      });
      return { result: deepClone(mo), refId: mo.id };
    });
  }

  async cancelManufacturingOrder(moId: string, payload: CancelMoPayload): Promise<ApiResponse<ManufacturingOrderDto>> {
    await this.simulateNetwork();
    this.requirePermission('mo.cancel');
    return this.runIdempotentMutation(payload.idempotencyKey, 'MO_CANCEL', () => {
      const mo = this.manufacturingOrders.find((m) => m.id === moId);
      if (!mo) {
        this.fail('VALIDATION', 'أمر التصنيع غير موجود.');
      }
      if (mo.status === 'DONE' || mo.status === 'TRANSFERRED') {
        this.fail('VALIDATION', 'لا يمكن إلغاء أمر تصنيع مكتمل.');
      }
      mo.status = 'CANCELLED';
      this.activities.unshift({
        id: this.nextId('act'),
        type: 'MO',
        titleAr: `إلغاء أمر تصنيع ${mo.moNumber}`,
        subtitleAr: payload.reasonAr.trim() || mo.productNameAr,
        createdAt: nowIso(),
        targetRoute: `/manufacturing/${mo.id}`,
      });
      return { result: deepClone(mo), refId: mo.id };
    });
  }

  // ==========================================
  // Inventory & Purchases
  // ==========================================
  async listStock(params?: {
    category?: StockItemCategory;
    lowStockOnly?: boolean;
    search?: string;
  }): Promise<ApiResponse<StockItemDto[]>> {
    await this.simulateNetwork();
    const session = this.requireSession();
    let list = this.stockItems;
    if (params?.category) {
      list = list.filter((s) => s.category === params.category);
    }
    if (params?.lowStockOnly) {
      list = list.filter((s) => s.isLowStock);
    }
    if (params?.search?.trim()) {
      const q = params.search.trim();
      list = list.filter((s) => s.nameAr.includes(q) || s.sku.includes(q));
    }
    return wrapSuccess(list.map((item) => this.shapeStockItemForSession(item, session)));
  }

  async lookupSerial(serial: string): Promise<ApiResponse<SerialUnitDto>> {
    await this.simulateNetwork();
    this.requireSession();
    const normalized = serial.trim().toUpperCase();
    const found = this.serials.find((s) => s.serial.toUpperCase() === normalized);
    if (!found) {
      this.fail('SERIAL_NOT_AVAILABLE', `لم يتم العثور على السيريال ${serial.trim()} في السجلات.`);
    }
    return wrapSuccess(deepClone(found));
  }

  async traceSerial(serial: string): Promise<ApiResponse<SerialTraceDto>> {
    await this.simulateNetwork();
    this.requirePermission('lot.trace');
    const trace = this.serialTraces[serial.trim().toUpperCase()];
    if (!trace) {
      this.fail('VALIDATION', 'لا توجد بيانات تتبع مسجلة لهذا السيريال.');
    }
    return wrapSuccess(deepClone(trace));
  }

  async traceLot(lotNumber: string): Promise<ApiResponse<LotTraceDto>> {
    await this.simulateNetwork();
    this.requirePermission('lot.trace');
    const normalized = lotNumber.trim().toUpperCase();
    const component = this.stockItems.find((s) =>
      s.availableLots?.some((l) => l.lotNumber.toUpperCase() === normalized),
    );
    const lot = component?.availableLots?.find((l) => l.lotNumber.toUpperCase() === normalized);
    if (!component || !lot) {
      this.fail('VALIDATION', 'رقم اللوط غير موجود.');
    }
    const consumedInSerials = Object.values(this.serialTraces)
      .filter((t) => t.consumedLots.some((cl) => cl.lotNumber.toUpperCase() === normalized))
      .map((t) => ({
        serial: t.serial,
        moNumber: t.moNumber ?? 'MO-2026-0000',
        consumedAt: t.manufacturedAt,
        currentLocation: t.currentLocation,
        customerNameAr: t.sale?.customerNameAr,
        customerPhone: t.sale?.customerPhone,
      }));
    return wrapSuccess({
      lotNumber: lot.lotNumber,
      componentId: component.productId,
      componentNameAr: component.nameAr,
      supplierNameAr: 'شركة الدلتا لمكونات التبريد',
      poNumber: 'PO-2026-0024',
      receivedAt: lot.receivedAt,
      qtyReceived: lot.qtyOnHand + consumedInSerials.length,
      qtyOnHand: lot.qtyOnHand,
      consumedInSerials,
    });
  }

  async adjustStock(payload: StockAdjustmentPayload): Promise<ApiResponse<StockItemDto>> {
    await this.simulateNetwork();
    const session = this.requirePermission('stock.adjust');
    if (!payload.noteAr.trim()) {
      this.fail('VALIDATION', 'سبب التسوية المخزنية إلزامي.');
    }
    return this.runIdempotentMutation(payload.idempotencyKey, 'STOCK_ADJUST', () => {
      const item = this.stockItems.find((s) => s.productId === payload.productId);
      if (!item) {
        this.fail('VALIDATION', 'الصنف غير موجود.');
      }
      if (payload.location === 'SHOWROOM') {
        item.qtyShowroom = Math.max(0, item.qtyShowroom + payload.qtyDelta);
      } else {
        item.qtyWorkshop = Math.max(0, item.qtyWorkshop + payload.qtyDelta);
      }
      item.qtyTotal = item.qtyShowroom + item.qtyWorkshop;
      item.isLowStock = item.qtyTotal <= item.reorderMinQty;
      return { result: this.shapeStockItemForSession(item, session), refId: item.productId };
    });
  }

  async transferStock(payload: InternalTransferPayload): Promise<ApiResponse<StockItemDto>> {
    await this.simulateNetwork();
    const session = this.requirePermission('stock.transfer');
    return this.runIdempotentMutation(payload.idempotencyKey, 'STOCK_TRANSFER', () => {
      const item = this.stockItems.find((s) => s.productId === payload.productId);
      if (!item) {
        this.fail('VALIDATION', 'الصنف غير موجود.');
      }
      const qty = payload.serials?.length ?? payload.qty ?? 1;
      if (payload.serials && payload.serials.length > 0) {
        const toLocation = payload.to === 'SHOWROOM' ? 'SHOWROOM' : 'WORKSHOP';
        for (const serial of payload.serials) {
          const unit = this.serials.find(
            (s) => s.serial.toUpperCase() === serial.trim().toUpperCase(),
          );
          if (!unit) {
            this.fail('SERIAL_NOT_AVAILABLE', `السيريال ${serial} غير موجود في المخزون.`);
          }
          unit.location = toLocation;
          const trace = this.serialTraces[unit.serial];
          if (trace) trace.currentLocation = toLocation;
        }
      }
      if (payload.from === 'WORKSHOP' && payload.to === 'SHOWROOM') {
        item.qtyWorkshop = Math.max(0, item.qtyWorkshop - qty);
        item.qtyShowroom += qty;
      } else if (payload.from === 'SHOWROOM' && payload.to === 'WORKSHOP') {
        item.qtyShowroom = Math.max(0, item.qtyShowroom - qty);
        item.qtyWorkshop += qty;
      }
      return { result: this.shapeStockItemForSession(item, session), refId: item.productId };
    });
  }

  async listPurchases(): Promise<ApiResponse<PurchaseOrderDto[]>> {
    await this.simulateNetwork();
    this.requireSession();
    return wrapSuccess(deepClone(this.purchases));
  }

  async createPurchaseOrder(payload: {
    supplierId: string;
    lines: Array<{ productId: string; qty: number }>;
    idempotencyKey: string;
  }): Promise<ApiResponse<PurchaseOrderDto>> {
    await this.simulateNetwork();
    this.requirePermission('po.create');
    return this.runIdempotentMutation(payload.idempotencyKey, 'PO_CREATE', () => {
      const supplier = this.suppliers.find((s) => s.id === payload.supplierId);
      if (!supplier) {
        this.fail('VALIDATION', 'المورد غير موجود.');
      }
      const lines = payload.lines.map((l, idx) => {
        const stock = this.stockItems.find((s) => s.productId === l.productId);
        const unitCostEgp = stock?.unitCostAvcoEgp ?? 1000;
        return {
          lineId: `po-line-${idx + 1}`,
          productId: l.productId,
          productNameAr: stock?.nameAr ?? l.productId,
          trackingType: (stock?.trackingType === 'LOT' ? 'LOT' : 'NONE') as 'LOT' | 'NONE',
          orderedQty: l.qty,
          receivedQty: 0,
          unitCostEgp,
          lineTotalEgp: unitCostEgp * l.qty,
        };
      });
      const po: PurchaseOrderDto = {
        id: `po-${Date.now()}`,
        poNumber: `PO-2026-00${32 + this.purchases.length}`,
        supplierId: supplier.id,
        supplierNameAr: supplier.nameAr,
        status: 'SENT',
        expectedDate: nowIso(),
        lines,
        totalAmountEgp: lines.reduce((acc, l) => acc + l.lineTotalEgp, 0),
      };
      this.purchases.unshift(po);
      return { result: deepClone(po), refId: po.id };
    });
  }

  async receivePurchaseOrder(poId: string, payload: ReceivePoPayload): Promise<ApiResponse<PurchaseOrderDto>> {
    await this.simulateNetwork();
    this.requirePermission('po.receive');
    return this.runIdempotentMutation(payload.idempotencyKey, 'PO_RECEIVE', () => {
      const po = this.purchases.find((p) => p.id === poId);
      if (!po) {
        this.fail('VALIDATION', 'أمر الشراء غير موجود.');
      }
      for (const rl of payload.lines) {
        const line = po.lines.find((l) => l.lineId === rl.lineId);
        if (!line) continue;
        if (line.trackingType === 'LOT' && !rl.lotNumber?.trim()) {
          this.fail('VALIDATION', `رقم اللوط مطلوب لاستلام ${line.productNameAr}.`);
        }
        line.receivedQty += rl.qtyToReceive;
        const stock = this.stockItems.find((s) => s.productId === line.productId);
        if (stock) {
          stock.qtyWorkshop += rl.qtyToReceive;
          stock.qtyTotal += rl.qtyToReceive;
          stock.isLowStock = stock.qtyTotal <= stock.reorderMinQty;
          if (rl.lotNumber?.trim()) {
            stock.availableLots = stock.availableLots ?? [];
            stock.availableLots.push({
              lotNumber: rl.lotNumber.trim(),
              qtyOnHand: rl.qtyToReceive,
              receivedAt: nowIso(),
            });
          }
        }
      }
      const allReceived = po.lines.every((l) => l.receivedQty >= l.orderedQty);
      po.status = allReceived ? 'RECEIVED' : 'PARTIAL_RECEIVED';
      return { result: deepClone(po), refId: po.id };
    });
  }

  // ==========================================
  // Showroom Cash Sale
  // ==========================================
  async calculateCashSale(payload: CashSaleCalculatePayload): Promise<ApiResponse<CashSaleTotalsDto>> {
    await this.simulateNetwork();
    const session = this.requirePermission('sale.create');

    if (!payload.items || payload.items.length === 0) {
      this.fail('VALIDATION', 'السلة فارغة — أضف وحدة واحدة على الأقل.');
    }

    const seenSerials = new Set<string>();
    const items = payload.items.map((item) => {
      const normalizedSerial = item.serial.trim().toUpperCase();
      if (seenSerials.has(normalizedSerial)) {
        this.fail('VALIDATION', `السيريال ${item.serial} مكرر داخل نفس الفاتورة.`);
      }
      seenSerials.add(normalizedSerial);

      const serialUnit = this.serials.find(
        (s) => s.serial.toUpperCase() === normalizedSerial && s.location === 'SHOWROOM',
      );
      const pricing = GOLDEN_PRICING_FIXTURES[item.productId];
      if (!serialUnit || !pricing) {
        this.fail('SERIAL_NOT_AVAILABLE', `السيريال ${item.serial} غير متاح بالمعرض.`);
      }
      const rawDiscount = item.discountPercent ?? 0;
      const clampedDiscount = Math.max(0, Math.min(100, rawDiscount));
      const discountEgp = Math.round(pricing.unitPriceExclVatEgp * (clampedDiscount / 100));
      const net = pricing.unitPriceExclVatEgp - discountEgp;
      const vatAmountEgp = Math.round(net * (pricing.vatRatePercent / 100));
      return {
        productId: item.productId,
        productNameAr: serialUnit.productNameAr,
        sizeVariant: serialUnit.sizeVariant,
        serial: serialUnit.serial,
        unitPriceExclVatEgp: pricing.unitPriceExclVatEgp,
        discountEgp,
        vatRatePercent: pricing.vatRatePercent,
        vatAmountEgp,
        lineTotalInclVatEgp: net + vatAmountEgp,
      };
    });

    const subtotalExclVatEgp = items.reduce((a, b) => a + b.unitPriceExclVatEgp, 0);
    const lineDiscountEgp = items.reduce((a, b) => a + b.discountEgp, 0);
    const rawOrderDiscount = payload.orderDiscountEgp ?? 0;
    const totalDiscountEgp = lineDiscountEgp + rawOrderDiscount;
    const netTotal = Math.max(0, subtotalExclVatEgp - totalDiscountEgp);
    const totalVatEgp = Math.round(netTotal * 0.14);
    const grandTotalInclVatEgp = netTotal + totalVatEgp;

    const effectiveDiscountPct = subtotalExclVatEgp > 0 ? (totalDiscountEgp / subtotalExclVatEgp) * 100 : 0;
    const limit = session.discountLimitPercent ?? 0;
    const hasInvalidDiscountInput =
      rawOrderDiscount < 0 ||
      payload.items.some((item) => (item.discountPercent ?? 0) < 0 || (item.discountPercent ?? 0) > 100) ||
      totalDiscountEgp > subtotalExclVatEgp;

    let discountStatus: CashSaleTotalsDto['discountStatus'] = 'OK';
    let discountMessageAr: string | undefined;

    if (hasInvalidDiscountInput) {
      discountStatus = 'EXCEEDS_LIMIT';
      discountMessageAr = 'قيمة الخصم غير صالحة أو تتجاوز إجمالي الأصناف.';
    } else if (totalDiscountEgp > 0 && !session.permissions.includes('discount.apply')) {
      discountStatus = 'EXCEEDS_LIMIT';
      discountMessageAr = 'ليس لديك صلاحية تطبيق خصومات على الفاتورة.';
    } else if (effectiveDiscountPct > 50 && session.role !== 'OWNER') {
      discountStatus = 'EXCEEDS_LIMIT';
      discountMessageAr = 'الخصم يتجاوز الحد الأقصى المسموح به للخصومات (50%).';
    } else if (effectiveDiscountPct > limit) {
      discountStatus = 'NEEDS_APPROVAL';
      discountMessageAr = `الخصم يتجاوز الحد المسموح (${limit}%) ويتطلب اعتماد المدير.`;
    }

    const calculationId = `calc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const totals: CashSaleTotalsDto = {
      items,
      subtotalExclVatEgp,
      totalDiscountEgp,
      totalVatEgp,
      grandTotalInclVatEgp,
      calculationId,
      buyerDataRequirement: grandTotalInclVatEgp >= 150000 ? 'REQUIRED' : 'OPTIONAL',
      buyerDataRequirementReasonAr:
        grandTotalInclVatEgp >= 150000
          ? 'قيمة الفاتورة تستلزم تسجيل اسم المشتري والرقم الضريبي أو القومي وفقاً لقواعد مصلحة الضرائب.'
          : undefined,
      discountStatus,
      discountMessageAr,
    };

    this.calculationSnapshots.set(calculationId, deepClone(totals));
    return wrapSuccess(totals);
  }

  async finalizeCashSale(payload: FinalizeCashSalePayload): Promise<ApiResponse<CashSaleReceiptDto>> {
    await this.simulateNetwork();
    const session = this.requirePermission('sale.create');

    if (this.faultConfig.simulateSerialConflict) {
      this.faultConfig.simulateSerialConflict = false;
      this.fail('SERIAL_ALREADY_SOLD', 'تم بيع هذا السيريال بالفعل من جهاز آخر. يرجى اختيار وحدة أخرى.');
    }

    const totals = this.calculationSnapshots.get(payload.calculationId);
    const itemsMatch =
      Boolean(totals) &&
      totals!.items.length === payload.items.length &&
      totals!.items.every(
        (ti, idx) => ti.serial.toUpperCase() === (payload.items[idx]?.serial ?? '').trim().toUpperCase(),
      );

    if (!totals || !itemsMatch) {
      this.fail('CONFLICT_STALE_VERSION', 'انتهت صلاحية تسعير السلة. يرجى إعادة الحساب.');
    }

    if (totals.discountStatus === 'EXCEEDS_LIMIT') {
      this.fail(
        'DISCOUNT_LIMIT_EXCEEDED',
        totals.discountMessageAr ?? 'الخصم يتجاوز الحد الأقصى المسموح به.',
      );
    }

    if (totals.discountStatus === 'NEEDS_APPROVAL' && !session.permissions.includes('discount.approve')) {
      const token = (payload.approvalToken ?? '').trim().toUpperCase();
      if (!token) {
        this.fail(
          'APPROVAL_REQUIRED',
          totals.discountMessageAr ?? 'الخصم يتجاوز الحد المسموح ويتطلب رمز اعتماد المدير.',
        );
      }
      if (!['123', 'MGR-123', 'MGR-OK'].includes(token)) {
        this.fail('APPROVAL_REQUIRED', 'رمز اعتماد المدير غير صحيح.');
      }
    }

    if (totals.buyerDataRequirement === 'REQUIRED') {
      const hasName = Boolean(payload.customerNameAr?.trim());
      const hasTaxOrNational = Boolean(
        payload.customerTaxId?.trim() || payload.customerNationalId?.trim(),
      );
      if (!hasName || !hasTaxOrNational) {
        this.fail('VALIDATION', 'اسم المشتري والرقم الضريبي أو القومي مطلوبان لهذه الفاتورة.');
      }
    }

    if (!Number.isFinite(payload.amountPaidEgp) || payload.amountPaidEgp < totals.grandTotalInclVatEgp) {
      this.fail('VALIDATION', 'المبلغ المدفوع أقل من إجمالي الفاتورة المستحق.');
    }

    return this.runIdempotentMutation(payload.idempotencyKey, 'CASH_SALE', () => {
      for (const item of totals.items) {
        const unit = this.serials.find((s) => s.serial === item.serial && s.location === 'SHOWROOM');
        if (!unit) {
          this.fail('SERIAL_ALREADY_SOLD', `السيريال ${item.serial} لم يعد متاحاً بالمعرض.`);
        }
        unit.location = 'SOLD';
        const stock = this.stockItems.find((s) => s.productId === item.productId);
        if (stock) {
          stock.qtyShowroom = Math.max(0, stock.qtyShowroom - 1);
          stock.qtyTotal = stock.qtyShowroom + stock.qtyWorkshop;
          stock.isLowStock = stock.qtyTotal <= stock.reorderMinQty;
        }
      }

      const invoiceSeq = 513 + this.cashSales.length;
      const invoiceNumber = `INV-CS-2026-0${invoiceSeq}`;
      const issuedAt = nowIso();
      const documentKind = payload.customerTaxId?.trim() ? 'E_INVOICE' : 'E_RECEIPT';
      const customerNameAr = payload.customerNameAr?.trim() || 'عميل نقدي بالمعرض';

      const receipt: CashSaleReceiptDto = {
        id: `cs-${Date.now()}`,
        invoiceNumber,
        issuedAt,
        issuedByNameAr: session.displayNameAr,
        customerNameAr,
        customerPhone: payload.customerPhone?.trim() || undefined,
        paymentMethod: payload.paymentMethod,
        totals,
        eta: {
          documentKind,
          status: 'PENDING',
          requiredAction: 'NONE',
          lastUpdatedAt: issuedAt,
        },
        qrPayload: `https://invoicing.eta.gov.eg/${documentKind === 'E_INVOICE' ? 'documents' : 'receipts'}/PENDING-${invoiceNumber}`,
        printState: 'PRINTABLE_PENDING_ETA',
        printWatermarkAr: 'قيد الاعتماد الضريبي',
      };

      this.cashSales.unshift(receipt);
      this.etaSubmissions.unshift({
        documentType: 'CASH_SALE',
        documentId: receipt.id,
        documentNumber: receipt.invoiceNumber,
        customerNameAr: receipt.customerNameAr,
        amountEgp: receipt.totals.grandTotalInclVatEgp,
        eta: deepClone(receipt.eta),
      });
      this.activities.unshift({
        id: `act-${Date.now()}`,
        type: 'CASH_SALE',
        titleAr: `بيع نقدي بالمعرض ${receipt.invoiceNumber}`,
        subtitleAr: `${receipt.totals.items.map((i) => i.serial).join('، ')} · ${receipt.customerNameAr}`,
        amountEgp: receipt.totals.grandTotalInclVatEgp,
        etaStatus: receipt.eta.status,
        createdAt: issuedAt,
        targetRoute: '/cash-sale',
      });
      return { result: deepClone(receipt), refId: receipt.id };
    });
  }

  async listCashSales(): Promise<ApiResponse<CashSaleReceiptDto[]>> {
    await this.simulateNetwork();
    this.requireSession();
    return wrapSuccess(deepClone(this.cashSales));
  }

  // ==========================================
  // Warranty & Repairs
  // ==========================================
  async checkWarranty(serial: string): Promise<ApiResponse<WarrantyCheckDto>> {
    await this.simulateNetwork();
    this.requireSession();
    const unit = this.serials.find((s) => s.serial.toUpperCase() === serial.trim().toUpperCase());
    if (!unit) {
      return wrapSuccess({
        serial: serial.trim(),
        found: false,
        warrantyMonthsRule: 6,
        status: 'NOT_FOUND',
        verdictLabelAr: 'رقم السيريال غير مسجل في النظام',
        activeExclusions: deepClone(this.warrantyExclusions.filter((e) => e.isActive)),
      });
    }
    const saleDate = new Date(unit.manufacturedAt);
    const expiry = new Date(saleDate);
    expiry.setMonth(expiry.getMonth() + 6);
    const inWarranty = expiry.getTime() >= Date.now();
    return wrapSuccess({
      serial: unit.serial,
      found: true,
      productNameAr: unit.productNameAr,
      sizeVariant: unit.sizeVariant,
      customerNameAr: 'سوبر ماركت البركة — مدينة نصر',
      saleOrDeliveryDate: unit.manufacturedAt,
      warrantyExpiresAt: expiry.toISOString(),
      warrantyMonthsRule: 6,
      status: inWarranty ? 'IN_WARRANTY' : 'EXPIRED',
      verdictLabelAr: inWarranty ? 'ساري داخل الضمان (6 أشهر)' : 'خارج فترة الضمان',
      activeExclusions: deepClone(this.warrantyExclusions.filter((e) => e.isActive)),
    });
  }

  async listWarrantyExclusions(): Promise<ApiResponse<WarrantyExclusionDto[]>> {
    await this.simulateNetwork();
    this.requireSession();
    return wrapSuccess(deepClone(this.warrantyExclusions));
  }

  async updateWarrantyExclusion(
    id: string | null,
    payload: Omit<WarrantyExclusionDto, 'id'>,
  ): Promise<ApiResponse<WarrantyExclusionDto>> {
    await this.simulateNetwork();
    this.requirePermission('warranty.exclusions.edit');
    if (id) {
      const idx = this.warrantyExclusions.findIndex((e) => e.id === id);
      if (idx === -1) {
        this.fail('VALIDATION', 'البند غير موجود.');
      }
      this.warrantyExclusions[idx] = { id, ...payload };
      return wrapSuccess(deepClone(this.warrantyExclusions[idx]));
    }
    const created: WarrantyExclusionDto = { id: `exc-${Date.now()}`, ...payload };
    this.warrantyExclusions.push(created);
    return wrapSuccess(deepClone(created));
  }

  async listRepairs(params?: { status?: RepairOrderStatus }): Promise<ApiResponse<RepairOrderDto[]>> {
    await this.simulateNetwork();
    this.requireSession();
    const list = params?.status ? this.repairs.filter((r) => r.status === params.status) : this.repairs;
    return wrapSuccess(deepClone(list));
  }

  async createRepairOrder(payload: {
    serial: string;
    customerPhone: string;
    complaintAr: string;
    idempotencyKey: string;
  }): Promise<ApiResponse<RepairOrderDto>> {
    await this.simulateNetwork();
    this.requirePermission('repair.create');
    const warranty = (await this.checkWarranty(payload.serial)).data;
    return this.runIdempotentMutation(payload.idempotencyKey, 'REPAIR_CREATE', () => {
      const repair: RepairOrderDto = {
        id: `rep-${Date.now()}`,
        repairNumber: `REP-2026-00${20 + this.repairs.length}`,
        serial: payload.serial,
        productNameAr: warranty.productNameAr ?? 'ثلاجة عرض',
        customerNameAr: warranty.customerNameAr ?? 'عميل صيانة',
        customerPhone: payload.customerPhone,
        warrantyStatusAtOpen: warranty.status,
        complaintAr: payload.complaintAr,
        status: 'OPEN',
        lines: [],
        totalFreeValueEgp: 0,
        totalPayableExclVatEgp: 0,
        totalPayableVatEgp: 0,
        totalPayableInclVatEgp: 0,
        createdAt: nowIso(),
      };
      this.repairs.unshift(repair);
      return { result: deepClone(repair), refId: repair.id };
    });
  }

  async addRepairLine(
    repairId: string,
    payload: {
      lineType: 'SPARE_PART' | 'LABOR';
      productId?: string;
      descriptionAr: string;
      lotNumber?: string;
      quantity: number;
    },
  ): Promise<ApiResponse<RepairOrderDto>> {
    await this.simulateNetwork();
    this.requirePermission('repair.edit');
    const repair = this.repairs.find((r) => r.id === repairId);
    if (!repair) {
      this.fail('VALIDATION', 'أمر الصيانة غير موجود.');
    }
    const excluded = this.warrantyExclusions.find(
      (e) => e.isActive && e.productOrCategoryId === payload.productId,
    );
    const isFree = repair.warrantyStatusAtOpen === 'IN_WARRANTY' && !excluded;
    const pricing = payload.productId ? GOLDEN_PRICING_FIXTURES[payload.productId] : undefined;
    const baseUnit = pricing?.unitPriceExclVatEgp ?? 450;
    const unitPriceExclVatEgp = isFree ? 0 : baseUnit;
    const lineNet = unitPriceExclVatEgp * payload.quantity;
    const vatAmountEgp = isFree ? 0 : Math.round(lineNet * 0.14);

    repair.lines.push({
      id: `rep-line-${Date.now()}`,
      lineType: payload.lineType,
      productId: payload.productId,
      descriptionAr: payload.descriptionAr,
      lotNumber: payload.lotNumber,
      quantity: payload.quantity,
      billingType: isFree
        ? 'FREE_WARRANTY'
        : excluded
          ? 'PAID_EXCLUDED'
          : 'PAID_OUT_OF_WARRANTY',
      billingReasonAr: isFree
        ? 'مجاني — داخل فترة الضمان'
        : excluded
          ? `مدفوع — بند مستثنى من الضمان (${excluded.nameAr})`
          : 'مدفوع — خارج فترة الضمان',
      exclusionSnapshotId: 'snap-2026-12',
      unitPriceExclVatEgp,
      vatAmountEgp,
      lineTotalInclVatEgp: lineNet + vatAmountEgp,
    });

    if (isFree) {
      repair.totalFreeValueEgp += baseUnit * payload.quantity;
    } else {
      repair.totalPayableExclVatEgp += lineNet;
      repair.totalPayableVatEgp += vatAmountEgp;
      repair.totalPayableInclVatEgp = repair.totalPayableExclVatEgp + repair.totalPayableVatEgp;
    }
    return wrapSuccess(deepClone(repair));
  }

  async closeRepairOrder(repairId: string, idempotencyKey: string): Promise<ApiResponse<RepairOrderDto>> {
    await this.simulateNetwork();
    this.requirePermission('repair.close');
    return this.runIdempotentMutation(idempotencyKey, 'REPAIR_CLOSE', () => {
      const repair = this.repairs.find((r) => r.id === repairId);
      if (!repair) {
        this.fail('VALIDATION', 'أمر الصيانة غير موجود.');
      }
      repair.status = repair.totalPayableInclVatEgp > 0 ? 'INVOICED' : 'COMPLETED';
      repair.closedAt = nowIso();
      return { result: deepClone(repair), refId: repair.id };
    });
  }

  // ==========================================
  // ETA Visibility
  // ==========================================
  async listEtaSubmissions(params?: {
    status?: EtaStatus;
    documentType?: EtaSubmissionRowDto['documentType'];
  }): Promise<ApiResponse<EtaSubmissionRowDto[]>> {
    await this.simulateNetwork();
    this.requirePermission('eta.view');
    let list = this.etaSubmissions;
    if (params?.status) list = list.filter((e) => e.eta.status === params.status);
    if (params?.documentType) list = list.filter((e) => e.documentType === params.documentType);
    return wrapSuccess(deepClone(list));
  }

  async retryEtaSubmission(
    documentType: EtaSubmissionRowDto['documentType'],
    documentId: string,
    idempotencyKey: string,
  ): Promise<ApiResponse<EtaInfoDto>> {
    await this.simulateNetwork();
    this.requirePermission('eta.retry');
    return this.runIdempotentMutation(idempotencyKey, 'ETA_RETRY', () => {
      const row = this.etaSubmissions.find(
        (e) => e.documentType === documentType && e.documentId === documentId,
      );
      if (!row) {
        this.fail('VALIDATION', 'المستند غير موجود في سجل الفاتورة الإلكترونية.');
      }
      row.eta = {
        ...row.eta,
        status: 'SENT',
        lastUpdatedAt: nowIso(),
        requiredAction: 'NONE',
      };
      return { result: deepClone(row.eta), refId: documentId };
    });
  }

  // ==========================================
  // Returns, Cancellations & Credit Notes
  // ==========================================
  async getReversalOptions(
    documentType: ReversibleDocumentType,
    documentId: string,
  ): Promise<ApiResponse<ReversalOptionsDto>> {
    await this.simulateNetwork();
    const session = this.requireSession();
    const target = this.findReversalTarget(documentType, documentId);
    if (!target) {
      this.fail('VALIDATION', 'المستند غير موجود.');
    }
    const allowedActions: ReversalAction[] = ['RETURN_AND_CREDIT_NOTE', 'CANCEL_AND_REISSUE'];
    if (documentType === 'ORDER' && target.status === 'DRAFT') {
      allowedActions.unshift('CANCEL_BEFORE_DELIVERY');
    }
    if (target.serials.some((serial) => this.isSerialUnderWarranty(serial))) {
      allowedActions.push('WARRANTY_REPLACEMENT');
    }
    return wrapSuccess({
      documentType,
      documentId,
      allowedActions,
      requiresApproval: !session.permissions.includes('returns.approve'),
    });
  }

  private findReversalTarget(
    documentType: ReversibleDocumentType,
    documentId: string,
  ): { status?: string; serials: string[] } | undefined {
    if (documentType === 'ORDER') {
      const order = this.orders.find((o) => o.id === documentId);
      if (!order) return undefined;
      return { status: order.status, serials: order.lines.flatMap((l) => l.assignedSerials) };
    }
    if (documentType === 'CASH_SALE') {
      const receipt = this.cashSales.find((c) => c.id === documentId);
      if (!receipt) return undefined;
      return { serials: receipt.totals.items.map((i) => i.serial) };
    }
    const repair = this.repairs.find((r) => r.id === documentId);
    if (!repair) return undefined;
    return { serials: [repair.serial] };
  }

  private isSerialUnderWarranty(serial: string): boolean {
    const unit = this.serials.find(
      (s) => s.serial.toUpperCase() === serial.trim().toUpperCase(),
    );
    if (!unit) return false;
    const expiry = new Date(unit.manufacturedAt);
    expiry.setMonth(expiry.getMonth() + 6);
    return expiry.getTime() >= Date.now();
  }

  async previewReturn(payload: ReturnPreviewPayload): Promise<ApiResponse<ReturnPreviewDto>> {
    await this.simulateNetwork();
    const session = this.requirePermission('returns.create');
    return wrapSuccess({
      creditSubtotalExclVatEgp: 32000,
      creditVatEgp: 4480,
      creditTotalInclVatEgp: 36480,
      refundMethodOptions: ['CASH', 'BANK_TRANSFER'],
      etaImpactAr:
        payload.action === 'CANCEL_AND_REISSUE'
          ? 'سيتم إلغاء المستند المرفوض وإصدار مستند جديد.'
          : 'سيتم إصدار إشعار دائن إلكتروني مرتبط بالفاتورة الأصلية.',
      requiresApproval: !session.permissions.includes('returns.approve'),
    });
  }

  async createReturn(payload: CreateReturnPayload): Promise<ApiResponse<ReturnResultDto>> {
    await this.simulateNetwork();
    this.requirePermission('returns.create');
    return this.runIdempotentMutation(payload.idempotencyKey, 'RETURN_CREATE', () => {
      return {
        result: {
          returnId: `ret-${Date.now()}`,
          ...(payload.action === 'RETURN_AND_CREDIT_NOTE'
            ? { creditNoteNumber: `CN-2026-00${this.cashSales.length + 1}` }
            : {}),
          ...(payload.action === 'WARRANTY_REPLACEMENT'
            ? { replacementSerial: payload.replacementSerial }
            : {}),
          eta: {
            documentKind: 'CREDIT_NOTE',
            status: 'PENDING',
            requiredAction: 'NONE',
          },
        },
        refId: payload.documentId,
      };
    });
  }
}
