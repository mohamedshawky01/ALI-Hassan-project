import React, { useEffect, useState } from 'react';
import { AlertTriangle, Banknote, Building2, CreditCard, X } from 'lucide-react';
import { LtrText } from '../../../components/LtrText';
import { MoneyDisplay } from '../../../components/MoneyDisplay';
import { useErpApi } from '../../../services/api/ApiClientContext';
import { isErpApiError } from '../../../services/api/errors';
import type { PaymentMethod, SalesOrderDto } from '../../../services/api/types';
import { idempotencyStore } from '../../../services/resilience/IdempotencyStore';
import { useAuth } from '../../auth/AuthProvider';

export interface RecordPaymentModalProps {
  isOpen: boolean;
  order: SalesOrderDto | null;
  onSuccess: (updated: SalesOrderDto) => void;
  onClose: () => void;
}

const ORDER_PAYMENT_OP_ID = 'orders.recordPayment';

const METHODS: Array<{
  value: PaymentMethod;
  labelAr: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  { value: 'CASH', labelAr: 'نقدي', Icon: Banknote },
  { value: 'CARD', labelAr: 'شبكة / بطاقة', Icon: CreditCard },
  { value: 'BANK_TRANSFER', labelAr: 'تحويل بنكي', Icon: Building2 },
];

export const RecordPaymentModal: React.FC<RecordPaymentModalProps> = ({
  isOpen,
  order,
  onSuccess,
  onClose,
}) => {
  const api = useErpApi();
  const { notifyApiError } = useAuth();

  const [kind, setKind] = useState<'DEPOSIT' | 'BALANCE'>('DEPOSIT');
  const [method, setMethod] = useState<PaymentMethod>('CASH');
  const [amountText, setAmountText] = useState('');
  const [reference, setReference] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorAr, setErrorAr] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && order) {
      setKind(order.amountPaidEgp > 0 ? 'BALANCE' : 'DEPOSIT');
      setMethod('CASH');
      setAmountText(String(order.balanceDueEgp));
      setReference('');
      setErrorAr(null);
    }
  }, [isOpen, order]);

  if (!isOpen || !order) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    const amountEgp = Number(amountText);
    if (!Number.isFinite(amountEgp) || amountEgp <= 0) {
      setErrorAr('يرجى إدخال قيمة دفعة صحيحة أكبر من صفر.');
      return;
    }

    setErrorAr(null);
    setIsSubmitting(true);

    const payloadWithoutKey = {
      amountEgp,
      method,
      kind,
      reference: reference.trim() || undefined,
    };
    const label = `تسجيل دفعة للطلب ${order.orderNumber}`;
    const key = idempotencyStore.getOrCreateKey(
      ORDER_PAYMENT_OP_ID,
      { orderId: order.id, ...payloadWithoutKey },
      label,
    );
    idempotencyStore.markInFlight(ORDER_PAYMENT_OP_ID);

    try {
      const res = await api.recordOrderPayment(order.id, {
        ...payloadWithoutKey,
        idempotencyKey: key,
      });
      idempotencyStore.markResolved(ORDER_PAYMENT_OP_ID);
      onSuccess(res.data);
      onClose();
    } catch (err) {
      if (notifyApiError(err)) {
        idempotencyStore.markResolved(ORDER_PAYMENT_OP_ID);
        return;
      }
      if (
        (isErpApiError(err) && (err.isTimeoutOrNetwork || err.code === 'UNKNOWN')) ||
        !isErpApiError(err)
      ) {
        idempotencyStore.markUnknownOutcome(ORDER_PAYMENT_OP_ID, label);
        onClose();
        return;
      }
      idempotencyStore.markResolved(ORDER_PAYMENT_OP_ID);
      setErrorAr(err.messageAr);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="record-payment-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
    >
      <div className="w-full max-w-md rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="record-payment-title" className="text-base font-bold text-[#0F172A]">
              تسجيل عربون / دفعة مالية
            </h2>
            <p className="mt-0.5 text-xs text-[#64748B]">
              طلب <LtrText>{order.orderNumber}</LtrText> · المتبقي:{' '}
              <strong className="text-[#0F766E]">
                <MoneyDisplay amount={order.balanceDueEgp} />
              </strong>
            </p>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="إغلاق نافذة تسجيل الدفعة"
            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-[#64748B] hover:bg-[#F8FAFC]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-4">
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                { value: 'DEPOSIT', labelAr: 'عربون تصنيع / حجز' },
                { value: 'BALANCE', labelAr: 'سداد باقي المستحق' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                aria-pressed={kind === opt.value}
                disabled={isSubmitting}
                onClick={() => setKind(opt.value)}
                className={`min-h-[44px] rounded-lg border px-3 text-xs font-semibold transition-colors ${
                  kind === opt.value
                    ? 'border-[#0F766E] bg-[#0F766E] text-white'
                    : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A]'
                }`}
              >
                {opt.labelAr}
              </button>
            ))}
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label htmlFor="order-payment-amount" className="text-xs font-bold text-[#0F172A]">
                المبلغ (ج.م)
              </label>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setAmountText(String(order.balanceDueEgp))}
                className="text-xs font-semibold text-[#0F766E] hover:underline"
              >
                تعبئة كامل المتبقي
              </button>
            </div>
            <input
              id="order-payment-amount"
              type="number"
              dir="ltr"
              min={1}
              step={1}
              disabled={isSubmitting}
              value={amountText}
              onChange={(e) => setAmountText(e.target.value)}
              className="mt-1 min-h-[44px] w-full rounded-lg border border-[#E2E8F0] bg-white px-3 text-left font-mono-tabular text-sm font-bold text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
            />
          </div>

          <div>
            <span className="block text-xs font-bold text-[#0F172A]">طريقة التحصيل</span>
            <div className="mt-1.5 grid grid-cols-3 gap-2">
              {METHODS.map(({ value, labelAr, Icon }) => {
                const active = method === value;
                return (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={active}
                    disabled={isSubmitting}
                    onClick={() => setMethod(value)}
                    className={`flex min-h-[48px] flex-col items-center justify-center gap-1 rounded-lg border px-2 py-2 text-xs font-semibold ${
                      active
                        ? 'border-[#0F766E] bg-[#0F766E]/10 text-[#0F766E]'
                        : 'border-[#E2E8F0] bg-white text-[#0F172A]'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{labelAr}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label htmlFor="order-payment-ref" className="block text-xs font-semibold text-[#0F172A]">
              مرجع التحويل / الإيصال (اختياري)
            </label>
            <input
              id="order-payment-ref"
              type="text"
              dir="ltr"
              disabled={isSubmitting}
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder="TRX-2026-8841"
              className="mt-1 min-h-[44px] w-full rounded-lg border border-[#E2E8F0] bg-white px-3 text-left font-mono-tabular text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
            />
          </div>

          {errorAr && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-[#DC2626]/30 bg-[#DC2626]/5 px-3 py-2 text-xs font-semibold text-[#DC2626]"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{errorAr}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              className="min-h-[44px] rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-sm font-semibold text-[#0F172A]"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="min-h-[44px] rounded-lg bg-[#0F766E] px-5 py-2 text-sm font-bold text-white hover:bg-[#115E59] disabled:opacity-60"
            >
              {isSubmitting ? 'جارٍ الحفظ...' : 'تسجيل الدفعة'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
