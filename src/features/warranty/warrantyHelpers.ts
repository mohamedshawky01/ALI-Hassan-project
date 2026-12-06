import type {
  RepairBillingType,
  RepairOrderStatus,
  WarrantyStatus,
} from '../../services/api/types';

export const WARRANTY_STATUS_LABELS_AR: Record<WarrantyStatus, string> = {
  IN_WARRANTY: 'ساري داخل الضمان',
  EXPIRED: 'خارج فترة الضمان',
  NOT_FOUND: 'غير موجود',
};

export const REPAIR_STATUS_LABELS_AR: Record<RepairOrderStatus, string> = {
  OPEN: 'مفتوحة',
  DIAGNOSING: 'قيد التشخيص',
  WAITING_PARTS: 'بانتظار قطعة',
  COMPLETED: 'مكتملة',
  INVOICED: 'معتمدة (فاتورة)',
};

export const REPAIR_BILLING_LABELS_AR: Record<RepairBillingType, string> = {
  FREE_WARRANTY: 'مجانية (ضمان)',
  PAID_EXCLUDED: 'مدفوع — مستثنى من الضمان',
  PAID_OUT_OF_WARRANTY: 'مدفوع — خارج الضمان',
};

export function validateSerialCheckInput(serial: string): { valid: boolean; errorAr?: string } {
  if (!serial.trim()) {
    return { valid: false, errorAr: 'أدخل رقم سيريال لفحص الضمان.' };
  }
  return { valid: true };
}

export interface CreateRepairInput {
  serial: string;
  customerPhone: string;
  complaintAr: string;
}

export function validateCreateRepairInput(input: CreateRepairInput): {
  valid: boolean;
  errorAr?: string;
} {
  if (!input.serial.trim()) {
    return { valid: false, errorAr: 'اختر السيريال المرتبط بالشكوى.' };
  }
  if (!input.customerPhone.trim()) {
    return { valid: false, errorAr: 'أدخل رقم هاتف العميل.' };
  }
  if (!input.complaintAr.trim()) {
    return { valid: false, errorAr: 'أدخل وصف الشكوى.' };
  }
  return { valid: true };
}

export type RepairLineKind = 'SPARE_PART' | 'LABOR';

export interface AddRepairLineInput {
  lineType: RepairLineKind;
  productId?: string;
  descriptionAr: string;
  lotNumber?: string;
  quantity: number;
}

export function validateAddRepairLineInput(input: AddRepairLineInput): {
  valid: boolean;
  errorAr?: string;
} {
  if (!input.descriptionAr.trim()) {
    return { valid: false, errorAr: 'أدخل وصف البند أو العمل.' };
  }
  if (input.lineType === 'SPARE_PART' && !input.productId) {
    return { valid: false, errorAr: 'اختر المنتج لمكون بند مخصص من المخزون.' };
  }
  if (!Number.isInteger(input.quantity) || input.quantity <= 0) {
    return { valid: false, errorAr: 'الكمية يجب أن تكون عدداً صحيحاً أكبر من صفر.' };
  }
  return { valid: true };
}

export interface ExclusionInput {
  productOrCategoryId: string;
  nameAr: string;
  reasonAr: string;
  isActive: boolean;
}

export function validateExclusionInput(input: ExclusionInput): {
  valid: boolean;
  errorAr?: string;
} {
  if (!input.productOrCategoryId.trim()) {
    return { valid: false, errorAr: 'أدخل المعرّف أو الفئة المستثنى.' };
  }
  if (!input.nameAr.trim()) {
    return { valid: false, errorAr: 'أدخل اسم الاستثناء.' };
  }
  if (!input.reasonAr.trim()) {
    return { valid: false, errorAr: 'أدخل سبب الاستثناء.' };
  }
  return { valid: true };
}

export function etaRequiredActionMessage(eta: { requiredAction?: string; requiredActionMessageAr?: string }): string {
  if (eta.requiredActionMessageAr) return eta.requiredActionMessageAr;
  switch (eta.requiredAction) {
    case 'RETRY':
      return 'الإرسال كان مرفوضاً — أعد إرسال المستند.';
    case 'FIX_DATA':
      return 'الإرسال كان مرفوضاً — صحّح بيانات المستند ثم أعد الإرسال.';
    case 'CANCEL_AND_REISSUE':
      return 'الإرسال كان مرفوضاً — ألغِ المستند وأصدر مستنداً جديداً.';
    default:
      return 'لا حاجة لإجراء إضافي.';
  }
}
