import type {
  CancelOrderPayload,
  CreateOrderPayload,
  FulfillmentRoute,
  OrderPaymentStatus,
  OrderStatus,
  SalesOrderDto,
  SerialUnitDto,
  StockItemDto,
} from '../../services/api/types';

export interface OrderDraftLineInput {
  key: string;
  productId: string;
  quantity: number;
  fulfillmentRoute: FulfillmentRoute;
  discountPercentText: string;
  customSpecsAr: string;
}

export const ORDER_STATUS_META: Record<
  OrderStatus,
  { labelAr: string; textColor: string; bgClass: string; borderClass: string }
> = {
  DRAFT: {
    labelAr: 'مسودة عرض سعر',
    textColor: 'text-[#64748B]',
    bgClass: 'bg-[#F8FAFC]',
    borderClass: 'border-[#E2E8F0]',
  },
  CONFIRMED: {
    labelAr: 'مؤكد — جاهز للتسليم',
    textColor: 'text-[#0F766E]',
    bgClass: 'bg-[#0F766E]/10',
    borderClass: 'border-[#0F766E]/30',
  },
  IN_ASSEMBLY: {
    labelAr: 'قيد التصنيع بالورشة',
    textColor: 'text-[#B45309]',
    bgClass: 'bg-[#D97706]/10',
    borderClass: 'border-[#D97706]/30',
  },
  READY: {
    labelAr: 'جاهز للتسليم',
    textColor: 'text-[#059669]',
    bgClass: 'bg-[#059669]/10',
    borderClass: 'border-[#059669]/30',
  },
  DELIVERED: {
    labelAr: 'تم التسليم',
    textColor: 'text-[#059669]',
    bgClass: 'bg-[#059669]/10',
    borderClass: 'border-[#059669]/30',
  },
  CANCELLED: {
    labelAr: 'ملغى',
    textColor: 'text-[#DC2626]',
    bgClass: 'bg-[#DC2626]/10',
    borderClass: 'border-[#DC2626]/30',
  },
};

export const PAYMENT_STATUS_META: Record<
  OrderPaymentStatus,
  { labelAr: string; textColor: string }
> = {
  UNPAID: { labelAr: 'غير مسدد', textColor: 'text-[#DC2626]' },
  DEPOSIT_PAID: { labelAr: 'مدفوع عربون / جزئي', textColor: 'text-[#B45309]' },
  PAID: { labelAr: 'مسدد بالكامل', textColor: 'text-[#059669]' },
};

export const FULFILLMENT_ROUTE_LABELS: Record<FulfillmentRoute, string> = {
  MTS: 'متاح بالمعرض (MTS)',
  MTO: 'تصنيع حسب الطلب (MTO)',
};

export const CANCEL_REASON_OPTIONS: Array<{
  code: CancelOrderPayload['reasonCode'];
  labelAr: string;
}> = [
  { code: 'CUSTOMER_REQUEST', labelAr: 'بناءً على طلب العميل' },
  { code: 'OUT_OF_STOCK', labelAr: 'عدم توفر المكونات أو المخزون' },
  { code: 'PRICING_ERROR', labelAr: 'تعديل في عرض السعر' },
  { code: 'OTHER', labelAr: 'سبب آخر' },
];

export function buildOrderLinesPayload(
  draftLines: OrderDraftLineInput[],
): CreateOrderPayload['lines'] {
  return draftLines
    .filter((l) => Boolean(l.productId))
    .map((line) => {
      const parsedDiscount = line.discountPercentText.trim()
        ? Number(line.discountPercentText)
        : undefined;
      return {
        productId: line.productId,
        quantity: Number.isFinite(line.quantity) && line.quantity >= 1 ? Math.floor(line.quantity) : 1,
        fulfillmentRoute: line.fulfillmentRoute,
        discountPercent:
          parsedDiscount !== undefined && Number.isFinite(parsedDiscount) && parsedDiscount > 0
            ? parsedDiscount
            : undefined,
        customSpecsAr: line.customSpecsAr.trim() || undefined,
      };
    });
}

export function suggestDefaultRouteForStock(item?: StockItemDto): FulfillmentRoute {
  if (!item) return 'MTS';
  return item.qtyShowroom > 0 ? 'MTS' : 'MTO';
}

export function getSelectableSerialsForLine(
  line: SalesOrderDto['lines'][number],
  stockItems: StockItemDto[],
): SerialUnitDto[] {
  const units: SerialUnitDto[] = [];
  for (const item of stockItems) {
    if (item.productId !== line.productId || !item.availableSerials) continue;
    for (const unit of item.availableSerials) {
      const isShowroom = unit.location === 'SHOWROOM';
      const isAssignedWorkshopUnit =
        unit.location === 'WORKSHOP' &&
        line.assignedSerials.some((s) => s.toUpperCase() === unit.serial.toUpperCase());
      if (isShowroom || isAssignedWorkshopUnit) {
        units.push(unit);
      }
    }
  }
  return units;
}

export function validateDeliverySerialSelection(
  order: SalesOrderDto,
  serialsByLineId: Record<string, string[]>,
): { valid: boolean; errorAr: string | null } {
  const seen = new Set<string>();
  for (const line of order.lines) {
    const selected = (serialsByLineId[line.id] ?? [])
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);
    if (selected.length !== line.quantity) {
      return {
        valid: false,
        errorAr: `يجب اختيار ${line.quantity} سيريال للصنف: ${line.productNameAr}.`,
      };
    }
    for (const ser of selected) {
      if (seen.has(ser)) {
        return { valid: false, errorAr: `السيريال ${ser} مكرر في عملية التسليم.` };
      }
      seen.add(ser);
    }
  }
  return { valid: true, errorAr: null };
}
