import type {
  CashSaleCalculatePayload,
  CashSaleTotalsDto,
  FinalizeCashSalePayload,
  FridgeSizeVariant,
  PaymentMethod,
} from '../../services/api/types';

export const CASH_SALE_FINALIZE_OP_ID = 'cash-sale:finalize';

export interface CartDraftLine {
  productId: string;
  serial: string;
  productNameAr: string;
  sizeVariant: FridgeSizeVariant;
  discountPercent?: number;
}

export interface BuyerDraft {
  customerNameAr: string;
  customerPhone: string;
  customerTaxId: string;
  customerNationalId: string;
}

export const EMPTY_BUYER_DRAFT: BuyerDraft = {
  customerNameAr: '',
  customerPhone: '',
  customerTaxId: '',
  customerNationalId: '',
};

export function buildCalculatePayload(
  lines: CartDraftLine[],
  orderDiscountText: string,
): CashSaleCalculatePayload {
  const parsedOrderDiscount = Number(orderDiscountText);
  const orderDiscountEgp =
    orderDiscountText.trim() !== '' && Number.isFinite(parsedOrderDiscount)
      ? parsedOrderDiscount
      : undefined;

  return {
    items: lines.map((line) => ({
      productId: line.productId,
      serial: line.serial,
      discountPercent: line.discountPercent,
    })),
    orderDiscountEgp,
  };
}

export function buildFinalizePayloadWithoutKey(params: {
  lines: CartDraftLine[];
  orderDiscountText: string;
  totals: CashSaleTotalsDto;
  buyer: BuyerDraft;
  paymentMethod: PaymentMethod;
  amountPaidCustomText: string;
  approvalToken: string;
}): Omit<FinalizeCashSalePayload, 'idempotencyKey'> {
  const calc = buildCalculatePayload(params.lines, params.orderDiscountText);
  const parsedAmount = Number(params.amountPaidCustomText);
  const amountPaidEgp =
    params.amountPaidCustomText.trim() !== '' && Number.isFinite(parsedAmount)
      ? parsedAmount
      : params.totals.grandTotalInclVatEgp;

  return {
    ...calc,
    calculationId: params.totals.calculationId,
    customerNameAr: params.buyer.customerNameAr.trim() || undefined,
    customerPhone: params.buyer.customerPhone.trim() || undefined,
    customerTaxId: params.buyer.customerTaxId.trim() || undefined,
    customerNationalId: params.buyer.customerNationalId.trim() || undefined,
    paymentMethod: params.paymentMethod,
    amountPaidEgp,
    approvalToken: params.approvalToken.trim() || undefined,
  };
}

export function validateCashSaleCheckout(params: {
  totals: CashSaleTotalsDto | null;
  isCalculating: boolean;
  hasUnresolvedOperation: boolean;
  buyer: BuyerDraft;
  canApproveDiscount: boolean;
  approvalToken: string;
}): { canSubmit: boolean; reasonAr?: string } {
  const { totals, isCalculating, hasUnresolvedOperation, buyer, canApproveDiscount, approvalToken } =
    params;

  if (hasUnresolvedOperation) {
    return {
      canSubmit: false,
      reasonAr: 'توجد عملية بيع معلقة قيد التحقق من حالتها على الخادم لتفادي التكرار.',
    };
  }

  if (!totals || isCalculating) {
    return {
      canSubmit: false,
      reasonAr: 'يرجى إضافة وحدة واحدة على الأقل وانتظار احتساب الخادم.',
    };
  }

  if (totals.discountStatus === 'EXCEEDS_LIMIT') {
    return {
      canSubmit: false,
      reasonAr: totals.discountMessageAr ?? 'الخصم يتجاوز الحد الأقصى المسموح به.',
    };
  }

  if (totals.discountStatus === 'NEEDS_APPROVAL' && !canApproveDiscount && !approvalToken.trim()) {
    return {
      canSubmit: false,
      reasonAr: 'الخصم يتجاوز الحد المسموح ويتطلب إدخال رمز اعتماد المدير.',
    };
  }

  if (totals.buyerDataRequirement === 'REQUIRED') {
    const hasName = Boolean(buyer.customerNameAr.trim());
    const hasId = Boolean(buyer.customerTaxId.trim() || buyer.customerNationalId.trim());
    if (!hasName || !hasId) {
      return {
        canSubmit: false,
        reasonAr:
          totals.buyerDataRequirementReasonAr ??
          'اسم المشتري والرقم الضريبي أو القومي مطلوبان لهذه الفاتورة.',
      };
    }
  }

  return { canSubmit: true };
}
