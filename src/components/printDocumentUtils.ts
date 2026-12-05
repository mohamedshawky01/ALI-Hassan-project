import type {
  CashSaleReceiptDto,
  EtaDocumentKind,
  PaymentMethod,
} from '../services/api/types';

export interface PrintPolicyView {
  canPrint: boolean;
  showWatermark: boolean;
  watermarkTextAr: string;
  etaKindLabelAr: string;
  blockedReasonAr?: string;
}

export function getEtaDocumentKindLabelAr(kind: EtaDocumentKind): string {
  switch (kind) {
    case 'E_INVOICE':
      return 'فاتورة إلكترونية (E-Invoice)';
    case 'E_RECEIPT':
      return 'إيصال ضريبي إلكتروني (E-Receipt)';
    case 'CREDIT_NOTE':
      return 'إشعار دائن إلكتروني';
    case 'DEBIT_NOTE':
      return 'إشعار مدين إلكتروني';
  }
}

export function getPaymentMethodLabelAr(method: PaymentMethod): string {
  switch (method) {
    case 'CASH':
      return 'نقدي';
    case 'CARD':
      return 'بطاقة / شبكة';
    case 'BANK_TRANSFER':
      return 'تحويل بنكي';
  }
}

export function getPrintPolicyView(receipt: CashSaleReceiptDto): PrintPolicyView {
  const etaKindLabelAr = getEtaDocumentKindLabelAr(receipt.eta.documentKind);

  if (receipt.printState === 'NOT_PRINTABLE') {
    return {
      canPrint: false,
      showWatermark: false,
      watermarkTextAr: '',
      etaKindLabelAr,
      blockedReasonAr:
        receipt.eta.requiredActionMessageAr ??
        receipt.eta.errorMessageAr ??
        'المستند مرفوض أو غير مصرح بطباعته من مصلحة الضرائب.',
    };
  }

  if (receipt.printState === 'PRINTABLE_PENDING_ETA') {
    return {
      canPrint: true,
      showWatermark: true,
      watermarkTextAr: receipt.printWatermarkAr ?? 'قيد الاعتماد الضريبي',
      etaKindLabelAr,
    };
  }

  return {
    canPrint: true,
    showWatermark: false,
    watermarkTextAr: '',
    etaKindLabelAr,
  };
}
