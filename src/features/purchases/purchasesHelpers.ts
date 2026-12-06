import type { PurchaseOrderDto, PurchaseOrderStatus } from '../../services/api/types';

export const PO_STATUS_LABELS_AR: Record<PurchaseOrderStatus, string> = {
  DRAFT: 'مسودة',
  SENT: 'مرسل للمورد',
  PARTIAL_RECEIVED: 'استلام جزئي',
  RECEIVED: 'مستلم بالكامل',
};

export function remainingQty(line: { orderedQty: number; receivedQty: number }): number {
  return Math.max(0, line.orderedQty - line.receivedQty);
}

export function isPoReceivable(po: PurchaseOrderDto): boolean {
  if (po.status === 'RECEIVED') return false;
  return po.lines.some((line) => remainingQty(line) > 0);
}

export interface ReceiveLineInput {
  qtyText: string;
  lotNumber: string;
}

export function validateReceivePo(
  po: PurchaseOrderDto,
  inputs: Record<string, ReceiveLineInput>,
): { valid: boolean; errorAr?: string; lines?: Array<{ lineId: string; qtyToReceive: number; lotNumber?: string }> } {
  const lines: Array<{ lineId: string; qtyToReceive: number; lotNumber?: string }> = [];

  for (const line of po.lines) {
    const remaining = remainingQty(line);
    if (remaining <= 0) continue;

    const input = inputs[line.lineId] ?? { qtyText: '', lotNumber: '' };
    const qty = Number(input.qtyText);
    if (!Number.isFinite(qty) || !Number.isInteger(qty) || qty < 0) {
      return { valid: false, errorAr: `أدخل كمية استلام صحيحة للبند ${line.productNameAr}.` };
    }
    if (qty > remaining) {
      return {
        valid: false,
        errorAr: `كمية الاستلام للبند ${line.productNameAr} تتجاوز المتبقي (${remaining}).`,
      };
    }
    if (qty === 0) continue;

    if (line.trackingType === 'LOT' && !input.lotNumber.trim()) {
      return {
        valid: false,
        errorAr: `رقم اللوط إلزامي لاستلام ${line.productNameAr}: المكوّن متتبع باللوط.`,
      };
    }
    if (/[\u0600-\u06FF]/.test(input.lotNumber)) {
      return {
        valid: false,
        errorAr: 'رقم اللوط يجب أن يُكتب بحروف إنجليزية وأرقام فقط.',
      };
    }

    lines.push({
      lineId: line.lineId,
      qtyToReceive: qty,
      lotNumber: line.trackingType === 'LOT' ? input.lotNumber.trim().toUpperCase() : undefined,
    });
  }

  if (lines.length === 0) {
    return { valid: false, errorAr: 'أدخل كمية استلام أكبر من صفر لبند واحد على الأقل.' };
  }

  return { valid: true, lines };
}

export interface CreatePoLineInput {
  key: string;
  productId: string;
  qtyText: string;
}

export function validateCreatePo(
  supplierId: string,
  lines: CreatePoLineInput[],
): { valid: boolean; errorAr?: string; lines?: Array<{ productId: string; qty: number }> } {
  if (!supplierId) {
    return { valid: false, errorAr: 'يرجى اختيار المورد أولاً.' };
  }
  const cleaned: Array<{ productId: string; qty: number }> = [];
  for (const line of lines) {
    const qty = Number(line.qtyText);
    if (!line.productId) {
      return { valid: false, errorAr: 'اختر صنفاً لكل بند شراء.' };
    }
    if (!Number.isFinite(qty) || !Number.isInteger(qty) || qty <= 0) {
      return { valid: false, errorAr: 'أدخل كمية صحيحة أكبر من صفر لكل بند.' };
    }
    cleaned.push({ productId: line.productId, qty });
  }
  if (cleaned.length === 0) {
    return { valid: false, errorAr: 'أضف بند شراء واحداً على الأقل.' };
  }
  return { valid: true, lines: cleaned };
}
