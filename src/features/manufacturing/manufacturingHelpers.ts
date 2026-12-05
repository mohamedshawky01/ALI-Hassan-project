import { detectArabicKeyboardInput, normalizeSerialInput } from '../../components/scannerUtils';
import type {
  FulfillmentRoute,
  ManufacturingOrderDto,
  MoStatus,
  WorkOrderStatus,
} from '../../services/api/types';

export const MO_STATUS_META: Record<
  MoStatus,
  { labelAr: string; textColor: string; bgClass: string; borderClass: string }
> = {
  PLANNED: {
    labelAr: 'مخطط للتنفيذ',
    textColor: 'text-[#64748B]',
    bgClass: 'bg-[#F8FAFC]',
    borderClass: 'border-[#E2E8F0]',
  },
  IN_PROGRESS: {
    labelAr: 'قيد التجميع بالورشة',
    textColor: 'text-[#B45309]',
    bgClass: 'bg-[#D97706]/10',
    borderClass: 'border-[#D97706]/30',
  },
  DONE: {
    labelAr: 'تم التصنيع (بالورشة)',
    textColor: 'text-[#0F766E]',
    bgClass: 'bg-[#0F766E]/10',
    borderClass: 'border-[#0F766E]/30',
  },
  TRANSFERRED: {
    labelAr: 'مُرحّل إلى المعرض',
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

export const WO_STATUS_META: Record<
  WorkOrderStatus,
  { labelAr: string; textColor: string }
> = {
  PENDING: { labelAr: 'في الانتظار', textColor: 'text-[#64748B]' },
  READY: { labelAr: 'جاهز للبدء', textColor: 'text-[#0F766E]' },
  IN_PROGRESS: { labelAr: 'قيد التنفيذ', textColor: 'text-[#B45309]' },
  DONE: { labelAr: 'مكتمل', textColor: 'text-[#059669]' },
};

export const MO_ROUTE_LABELS: Record<FulfillmentRoute, string> = {
  MTS: 'تغذية المعرض (MTS)',
  MTO: 'تصنيع حسب الطلب (MTO)',
};

export const MO_TARGET_LABELS: Record<ManufacturingOrderDto['targetLocation'], string> = {
  SHOWROOM: 'المعرض (مخزون جاهز)',
  DELIVERY_STAGING: 'التجهيز لتسليم العميل',
};

export interface CompleteMoValidationResult {
  valid: boolean;
  errorAr: string | null;
  normalizedSerial: string;
  consumedLots: Array<{ componentId: string; lotNumber: string }>;
}

export function validateCompleteMoForm(
  mo: ManufacturingOrderDto,
  assignedSerialRaw: string,
  selectedLotsByComponent: Record<string, string>,
): CompleteMoValidationResult {
  if (detectArabicKeyboardInput(assignedSerialRaw)) {
    return {
      valid: false,
      errorAr: 'غيّر لغة الكيبورد إلى English لقراءة وكتابة السيريال بشكل صحيح.',
      normalizedSerial: '',
      consumedLots: [],
    };
  }

  const normalizedSerial = normalizeSerialInput(assignedSerialRaw);
  if (!normalizedSerial) {
    return {
      valid: false,
      errorAr: 'يرجى إدخال أو مسح رقم السيريال للوحدة المصنعة.',
      normalizedSerial: '',
      consumedLots: [],
    };
  }

  const consumedLots: Array<{ componentId: string; lotNumber: string }> = [];
  for (const req of mo.requiredLots) {
    if (!req.requiresLot) continue;
    const chosen = (selectedLotsByComponent[req.componentId] ?? '').trim().toUpperCase();
    if (!chosen) {
      return {
        valid: false,
        errorAr: `يرجى اختيار رقم اللوط لمكون: ${req.componentNameAr}.`,
        normalizedSerial,
        consumedLots: [],
      };
    }

    const available = req.availableLots.find(
      (l) => l.lotNumber.trim().toUpperCase() === chosen,
    );
    if (!available || available.qtyAvailable < req.qtyRequired) {
      return {
        valid: false,
        errorAr: `رصيد اللوط ${chosen} غير متاح أو غير كافٍ لمكون: ${req.componentNameAr}.`,
        normalizedSerial,
        consumedLots: [],
      };
    }

    consumedLots.push({
      componentId: req.componentId,
      lotNumber: available.lotNumber,
    });
  }

  return {
    valid: true,
    errorAr: null,
    normalizedSerial,
    consumedLots,
  };
}
