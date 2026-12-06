import type {
  SerialUnitDto,
  StockAdjustmentPayload,
  StockItemDto,
} from '../../services/api/types';

export const STOCK_LOCATION_LABELS_AR: Record<SerialUnitDto['location'], string> = {
  SHOWROOM: 'المعرض',
  WORKSHOP: 'الورشة',
  SOLD: 'تم البيع',
  IN_REPAIR: 'تحت الصيانة',
  RETURNED: 'مرتجع',
  QUARANTINE: 'حجر / فحص',
};

export const ADJUSTMENT_REASON_LABELS_AR: Record<
  StockAdjustmentPayload['reasonCode'],
  string
> = {
  COUNT_CORRECTION: 'تصحيح جرد',
  DAMAGED: 'تلف',
  LOST: 'فقد',
  OTHER: 'أخرى',
};

export function parseQty(value: string): number | null {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || !Number.isInteger(parsed)) return null;
  return parsed;
}

export function validateStockAdjustment(input: {
  qtyDeltaText: string;
  noteAr: string;
}): { valid: boolean; errorAr?: string; qtyDelta?: number } {
  const qtyDelta = parseQty(input.qtyDeltaText);
  if (qtyDelta === null || qtyDelta === 0) {
    return { valid: false, errorAr: 'أدخل كمية تعديل صحيحة (موجبة أو سالبة) ولا تساوي صفراً.' };
  }
  if (!input.noteAr.trim()) {
    return { valid: false, errorAr: 'سبب التسوية المخزنية إلزامي ولا يمكن تركه فارغاً.' };
  }
  return { valid: true, qtyDelta };
}

export function validateInternalTransfer(input: {
  item: StockItemDto | null;
  from: 'SHOWROOM' | 'WORKSHOP';
  to: 'SHOWROOM' | 'WORKSHOP';
  qtyText: string;
  serials: string[];
}): { valid: boolean; errorAr?: string; qty?: number } {
  if (!input.item) {
    return { valid: false, errorAr: 'اختر صنفاً أولاً.' };
  }
  if (input.from === input.to) {
    return { valid: false, errorAr: 'موقع المصدر والوجهة يجب أن يختلفا.' };
  }

  if (input.item.trackingType === 'SERIAL') {
    if (input.serials.length === 0) {
      return { valid: false, errorAr: 'اختر سيريالاً واحداً على الأقل للتحويل.' };
    }
    return { valid: true, qty: input.serials.length };
  }

  const qty = parseQty(input.qtyText);
  if (qty === null || qty <= 0) {
    return { valid: false, errorAr: 'أدخل كمية تحويل أكبر من صفر.' };
  }
  const available = input.from === 'SHOWROOM' ? input.item.qtyShowroom : input.item.qtyWorkshop;
  if (qty > available) {
    return { valid: false, errorAr: 'الكمية المطلوبة تتجاوز الرصيد المتاح في الموقع المصدر.' };
  }
  return { valid: true, qty };
}

export function serialsAtLocation(
  item: StockItemDto | null,
  location: 'SHOWROOM' | 'WORKSHOP',
): SerialUnitDto[] {
  if (!item?.availableSerials) return [];
  return item.availableSerials.filter((unit) => unit.location === location);
}

export function filterSerials(
  serials: SerialUnitDto[],
  location: SerialUnitDto['location'] | 'ALL',
  query: string,
): SerialUnitDto[] {
  const q = query.trim().toUpperCase();
  return serials.filter((unit) => {
    if (location !== 'ALL' && unit.location !== location) return false;
    if (!q) return true;
    return (
      unit.serial.toUpperCase().includes(q) ||
      unit.productNameAr.includes(query.trim()) ||
      unit.sizeVariant.includes(q)
    );
  });
}

export interface LotConsumedRow {
  serial: string;
  moNumber: string;
  consumedAt: string;
  currentLocation: SerialUnitDto['location'];
  customerNameAr?: string;
  customerPhone?: string;
}

export function filterLotConsumedSerials(
  rows: LotConsumedRow[],
  filter: 'ALL' | 'SHOWROOM' | 'SOLD',
): LotConsumedRow[] {
  if (filter === 'ALL') return rows;
  if (filter === 'SHOWROOM') {
    return rows.filter((r) => r.currentLocation === 'SHOWROOM');
  }
  return rows.filter((r) => r.currentLocation === 'SOLD');
}

export function lowStockSuggestedRoute(
  item: StockItemDto,
): { route: string; labelAr: string } | null {
  if (!item.isLowStock) return null;
  if (item.category === 'FINISHED_FRIDGE') {
    return {
      route: `/manufacturing?newMo=1&productId=${encodeURIComponent(item.productId)}`,
      labelAr: 'أمر تصنيع للمعرض',
    };
  }
  return {
    route: `/purchases?newPo=1&productId=${encodeURIComponent(item.productId)}`,
    labelAr: 'أمر شراء مورد',
  };
}
