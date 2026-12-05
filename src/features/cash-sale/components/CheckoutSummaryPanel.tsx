import React from 'react';
import {
  AlertTriangle,
  Banknote,
  Building2,
  CheckCircle2,
  CreditCard,
  ShieldAlert,
  User,
} from 'lucide-react';
import { MoneyDisplay } from '../../../components/MoneyDisplay';
import type {
  CashSaleTotalsDto,
  CustomerDto,
  PaymentMethod,
} from '../../../services/api/types';
import { useApiClientBundle } from '../../../services/api/ApiClientContext';
import { useAuth } from '../../auth/AuthProvider';
import { validateCashSaleCheckout, type BuyerDraft } from '../cashSaleHelpers';

export interface CheckoutSummaryPanelProps {
  totals: CashSaleTotalsDto | null;
  isCalculating: boolean;
  calcErrorAr: string | null;
  customers: CustomerDto[];
  buyer: BuyerDraft;
  paymentMethod: PaymentMethod;
  amountPaidCustomText: string;
  approvalToken: string;
  isFinalizing: boolean;
  hasUnresolvedOperation: boolean;
  submitErrorAr: string | null;
  onBuyerChange: (next: BuyerDraft) => void;
  onSelectCustomer: (customerId: string) => void;
  onPaymentMethodChange: (method: PaymentMethod) => void;
  onAmountPaidChange: (value: string) => void;
  onApprovalTokenChange: (value: string) => void;
  onFinalize: () => void;
}

const PAYMENT_OPTIONS: Array<{
  value: PaymentMethod;
  labelAr: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  { value: 'CASH', labelAr: 'نقدي', Icon: Banknote },
  { value: 'CARD', labelAr: 'شبكة / بطاقة', Icon: CreditCard },
  { value: 'BANK_TRANSFER', labelAr: 'تحويل بنكي', Icon: Building2 },
];

export const CheckoutSummaryPanel: React.FC<CheckoutSummaryPanelProps> = ({
  totals,
  isCalculating,
  calcErrorAr,
  customers,
  buyer,
  paymentMethod,
  amountPaidCustomText,
  approvalToken,
  isFinalizing,
  hasUnresolvedOperation,
  submitErrorAr,
  onBuyerChange,
  onSelectCustomer,
  onPaymentMethodChange,
  onAmountPaidChange,
  onApprovalTokenChange,
  onFinalize,
}) => {
  const { mode } = useApiClientBundle();
  const { hasPermission } = useAuth();
  const canApproveDiscount = hasPermission('discount.approve');

  const checkoutValidation = validateCashSaleCheckout({
    totals,
    isCalculating,
    hasUnresolvedOperation,
    buyer,
    canApproveDiscount,
    approvalToken,
  });

  const buyerRequired = totals?.buyerDataRequirement === 'REQUIRED';
  const showBuyerSection = !totals || totals.buyerDataRequirement !== 'NONE';

  return (
    <aside
      aria-label="ملخص الدفع وإصدار المستند"
      className="space-y-4 rounded-xl border border-[#E2E8F0] bg-white p-4 sm:p-5"
    >
      <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
        <h2 className="text-base font-bold text-[#0F172A]">ملخص الفاتورة والدفع</h2>
        {isCalculating && (
          <span className="text-xs font-semibold text-[#0F766E]">جارٍ الاحتساب...</span>
        )}
      </div>

      {/* Backend Calculation Error */}
      {calcErrorAr && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-[#DC2626]/30 bg-[#DC2626]/5 px-3 py-2.5 text-xs font-semibold text-[#DC2626]"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{calcErrorAr}</span>
        </div>
      )}

      {/* Backend Totals Display */}
      {!totals ? (
        <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-4 text-center text-xs text-[#64748B]">
          {isCalculating
            ? 'يتم احتساب الإجمالي والضريبة من الخادم...'
            : 'أضف وحدة إلى السلة لعرض الضريبة والإجمالي النهائي.'}
        </div>
      ) : (
        <dl className="space-y-2 border-b border-[#E2E8F0] pb-4 text-sm">
          <div className="flex items-center justify-between text-[#64748B]">
            <dt>الإجمالي قبل الضريبة</dt>
            <dd className="font-semibold text-[#0F172A]">
              <MoneyDisplay amount={totals.subtotalExclVatEgp} />
            </dd>
          </div>

          {totals.totalDiscountEgp > 0 && (
            <div className="flex items-center justify-between text-[#059669]">
              <dt>إجمالي الخصم</dt>
              <dd className="font-semibold">
                <MoneyDisplay amount={totals.totalDiscountEgp} />
              </dd>
            </div>
          )}

          <div className="flex items-center justify-between text-[#64748B]">
            <dt>ضريبة القيمة المضافة</dt>
            <dd className="font-semibold text-[#0F172A]">
              <MoneyDisplay amount={totals.totalVatEgp} />
            </dd>
          </div>

          <div className="flex items-center justify-between border-t border-[#E2E8F0] pt-3 text-base font-bold text-[#0F172A]">
            <dt>الإجمالي النهائي شامل الضريبة</dt>
            <dd className="text-lg text-[#0F766E]">
              <MoneyDisplay amount={totals.grandTotalInclVatEgp} />
            </dd>
          </div>
        </dl>
      )}

      {/* Discount Policy Status from Backend */}
      {totals?.discountStatus === 'EXCEEDS_LIMIT' && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-[#DC2626]/30 bg-[#DC2626]/5 px-3 py-2.5 text-xs font-semibold text-[#DC2626]"
        >
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{totals.discountMessageAr ?? 'الخصم يتجاوز الحد الأقصى المسموح به.'}</span>
        </div>
      )}

      {totals?.discountStatus === 'NEEDS_APPROVAL' && (
        <div
          role="alert"
          className="space-y-2.5 rounded-lg border border-[#D97706]/40 bg-[#D97706]/10 p-3 text-xs"
        >
          <div className="flex items-start gap-2 font-semibold text-[#B45309]">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{totals.discountMessageAr ?? 'الخصم يتطلب اعتماد المدير.'}</span>
          </div>

          {canApproveDiscount ? (
            <div className="flex items-center gap-1.5 font-semibold text-[#059669]">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>صلاحيتك تعتمد هذا الخصم تلقائياً عند الإصدار.</span>
            </div>
          ) : (
            <div>
              <label
                htmlFor="cash-sale-approval-token"
                className="block text-xs font-bold text-[#0F172A]"
              >
                رمز اعتماد المدير
              </label>
              <input
                id="cash-sale-approval-token"
                type="password"
                dir="ltr"
                value={approvalToken}
                onChange={(e) => onApprovalTokenChange(e.target.value)}
                placeholder={
                  mode === 'mock' ? 'أدخل رمز الاعتماد (مثال: MGR-123)' : 'أدخل رمز اعتماد المدير'
                }
                className="mt-1 min-h-[44px] w-full rounded-lg border border-[#D97706]/50 bg-white px-3 text-left font-mono-tabular text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
              />
            </div>
          )}
        </div>
      )}

      {/* Dynamic Buyer Data Section Driven by Backend */}
      {showBuyerSection && (
        <div
          className={`space-y-3 rounded-lg border p-3.5 ${
            buyerRequired
              ? 'border-[#D97706]/50 bg-[#D97706]/5'
              : 'border-[#E2E8F0] bg-[#F8FAFC]'
          }`}
        >
          <div className="flex items-start gap-2">
            <User
              className={`mt-0.5 h-4 w-4 shrink-0 ${
                buyerRequired ? 'text-[#D97706]' : 'text-[#0F766E]'
              }`}
              aria-hidden="true"
            />
            <div>
              <h3 className="text-xs font-bold text-[#0F172A]">
                {buyerRequired
                  ? 'بيانات المشتري إلزامية لهذه الفاتورة *'
                  : 'بيانات العميل (اختيارية)'}
              </h3>
              {buyerRequired && totals?.buyerDataRequirementReasonAr && (
                <p className="mt-0.5 text-[11px] font-semibold text-[#B45309]">
                  {totals.buyerDataRequirementReasonAr}
                </p>
              )}
            </div>
          </div>

          <div>
            <label htmlFor="cash-sale-customer-select" className="block text-xs font-semibold text-[#64748B]">
              اختيار عميل مسجل (اختياري)
            </label>
            <select
              id="cash-sale-customer-select"
              defaultValue=""
              onChange={(e) => onSelectCustomer(e.target.value)}
              className="mt-1 min-h-[44px] w-full rounded-lg border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
            >
              <option value="">عميل نقدي مباشر أو إدخال يدوي...</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nameAr}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="cash-sale-buyer-name" className="block text-xs font-semibold text-[#0F172A]">
                اسم المشتري {buyerRequired ? <span className="text-[#DC2626]">*</span> : null}
              </label>
              <input
                id="cash-sale-buyer-name"
                type="text"
                value={buyer.customerNameAr}
                onChange={(e) => onBuyerChange({ ...buyer, customerNameAr: e.target.value })}
                placeholder="عميل نقدي بالمعرض"
                className="mt-1 min-h-[44px] w-full rounded-lg border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="cash-sale-buyer-tax-id" className="block text-xs font-semibold text-[#0F172A]">
                الرقم الضريبي {buyerRequired ? '*' : ''}
              </label>
              <input
                id="cash-sale-buyer-tax-id"
                type="text"
                dir="ltr"
                value={buyer.customerTaxId}
                onChange={(e) => onBuyerChange({ ...buyer, customerTaxId: e.target.value })}
                placeholder="301-442-819"
                className="mt-1 min-h-[44px] w-full rounded-lg border border-[#E2E8F0] bg-white px-3 text-left font-mono-tabular text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="cash-sale-buyer-national-id"
                className="block text-xs font-semibold text-[#0F172A]"
              >
                أو الرقم القومي {buyerRequired ? '*' : ''}
              </label>
              <input
                id="cash-sale-buyer-national-id"
                type="text"
                dir="ltr"
                value={buyer.customerNationalId}
                onChange={(e) => onBuyerChange({ ...buyer, customerNationalId: e.target.value })}
                placeholder="29501011234567"
                className="mt-1 min-h-[44px] w-full rounded-lg border border-[#E2E8F0] bg-white px-3 text-left font-mono-tabular text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="cash-sale-buyer-phone" className="block text-xs font-semibold text-[#0F172A]">
                رقم الهاتف
              </label>
              <input
                id="cash-sale-buyer-phone"
                type="tel"
                dir="ltr"
                value={buyer.customerPhone}
                onChange={(e) => onBuyerChange({ ...buyer, customerPhone: e.target.value })}
                placeholder="01012345678"
                className="mt-1 min-h-[44px] w-full rounded-lg border border-[#E2E8F0] bg-white px-3 text-left font-mono-tabular text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
              />
            </div>
          </div>
        </div>
      )}

      {/* Payment Method Segmented Buttons */}
      <div>
        <span className="block text-xs font-bold text-[#0F172A]">طريقة التحصيل</span>
        <div className="mt-1.5 grid grid-cols-3 gap-2">
          {PAYMENT_OPTIONS.map(({ value, labelAr, Icon }) => {
            const active = paymentMethod === value;
            return (
              <button
                key={value}
                type="button"
                aria-pressed={active}
                onClick={() => onPaymentMethodChange(value)}
                className={`flex min-h-[48px] flex-col items-center justify-center gap-1 rounded-lg border px-2 py-2 text-xs font-semibold transition-colors ${
                  active
                    ? 'border-[#0F766E] bg-[#0F766E]/10 text-[#0F766E]'
                    : 'border-[#E2E8F0] bg-white text-[#0F172A] hover:border-[#0F766E]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{labelAr}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Amount Paid Input */}
      <div>
        <label htmlFor="cash-sale-amount-paid" className="block text-xs font-bold text-[#0F172A]">
          المبلغ المحصل (ج.م)
        </label>
        <input
          id="cash-sale-amount-paid"
          type="number"
          dir="ltr"
          min={0}
          step={10}
          value={amountPaidCustomText}
          onChange={(e) => onAmountPaidChange(e.target.value)}
          placeholder={totals ? String(totals.grandTotalInclVatEgp) : '0'}
          className="mt-1 min-h-[44px] w-full rounded-lg border border-[#E2E8F0] bg-white px-3 text-left font-mono-tabular text-sm font-bold text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
        />
      </div>

      {/* Submit error */}
      {submitErrorAr && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-[#DC2626]/30 bg-[#DC2626]/5 px-3 py-2.5 text-xs font-semibold text-[#DC2626]"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{submitErrorAr}</span>
        </div>
      )}

      {/* Blocking reason hint before submit */}
      {!checkoutValidation.canSubmit && totals && checkoutValidation.reasonAr && (
        <div className="text-xs font-semibold text-[#D97706]">{checkoutValidation.reasonAr}</div>
      )}

      {/* One-Tap Finalize CTA (No ConfirmActionDialog) */}
      <button
        type="button"
        disabled={!checkoutValidation.canSubmit || isFinalizing}
        onClick={onFinalize}
        className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-lg bg-[#0F766E] px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-[#115E59] disabled:cursor-not-allowed disabled:opacity-50"
      >
        <span>{isFinalizing ? 'جارٍ إصدار المستند...' : 'إتمام البيع وإصدار المستند'}</span>
      </button>
    </aside>
  );
};
