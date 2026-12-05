import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Factory, X } from 'lucide-react';
import { useErpApi } from '../../../services/api/ApiClientContext';
import { isErpApiError } from '../../../services/api/errors';
import type { ManufacturingOrderDto, StockItemDto } from '../../../services/api/types';
import { idempotencyStore } from '../../../services/resilience/IdempotencyStore';
import { formatNumber } from '../../../utils/format';
import { useAuth } from '../../auth/AuthProvider';

export interface CreateMoDrawerProps {
  isOpen: boolean;
  fridgeStock: StockItemDto[];
  onCreated: (mo: ManufacturingOrderDto) => void;
  onClose: () => void;
}

const CREATE_MO_OP_ID = 'manufacturing.create';

export const CreateMoDrawer: React.FC<CreateMoDrawerProps> = ({
  isOpen,
  fridgeStock,
  onCreated,
  onClose,
}) => {
  const api = useErpApi();
  const { notifyApiError } = useAuth();

  const [productId, setProductId] = useState('');
  const [targetLocation, setTargetLocation] =
    useState<ManufacturingOrderDto['targetLocation']>('SHOWROOM');
  const [noteAr, setNoteAr] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorAr, setErrorAr] = useState<string | null>(null);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      const preferred =
        fridgeStock.find((s) => s.isLowStock)?.productId ?? fridgeStock[0]?.productId ?? '';
      setProductId(preferred);
      setTargetLocation('SHOWROOM');
      setNoteAr('');
      setErrorAr(null);
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, fridgeStock]);

  useEffect(() => {
    if (isOpen && !productId && fridgeStock.length > 0) {
      const preferred =
        fridgeStock.find((s) => s.isLowStock)?.productId ?? fridgeStock[0]?.productId ?? '';
      setProductId(preferred);
    }
  }, [isOpen, productId, fridgeStock]);

  if (!isOpen) return null;

  const selectedProduct = fridgeStock.find((s) => s.productId === productId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    if (!productId) {
      setErrorAr('يرجى اختيار مقاس / نوع الثلاجة المطلوب تصنيعه.');
      return;
    }

    setIsSubmitting(true);
    setErrorAr(null);

    const payloadWithoutKey = {
      productId,
      targetLocation,
      noteAr: noteAr.trim() || undefined,
    };
    const label = `إنشاء أمر تصنيع ${selectedProduct?.nameAr ?? ''}`.trim();
    const idempotencyKey = idempotencyStore.getOrCreateKey(
      CREATE_MO_OP_ID,
      payloadWithoutKey,
      label,
    );
    idempotencyStore.markInFlight(CREATE_MO_OP_ID);

    try {
      const res = await api.createManufacturingOrder({
        ...payloadWithoutKey,
        idempotencyKey,
      });
      idempotencyStore.markResolved(CREATE_MO_OP_ID);
      onCreated(res.data);
      onClose();
    } catch (err) {
      if (notifyApiError(err)) {
        idempotencyStore.markResolved(CREATE_MO_OP_ID);
        return;
      }
      if (
        (isErpApiError(err) && (err.isTimeoutOrNetwork || err.code === 'UNKNOWN')) ||
        !isErpApiError(err)
      ) {
        idempotencyStore.markUnknownOutcome(CREATE_MO_OP_ID, label);
        onClose();
        return;
      }
      idempotencyStore.markResolved(CREATE_MO_OP_ID);
      setErrorAr(err.messageAr);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-mo-title"
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/50"
    >
      <div className="flex h-full w-full max-w-lg flex-col border-r border-[#E2E8F0] bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#0F766E]/10 text-[#0F766E]">
              <Factory className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 id="create-mo-title" className="text-base font-bold text-[#0F172A]">
                أمر تصنيع جديد (تغذية المعرض MTS)
              </h2>
              <p className="mt-0.5 text-xs text-[#64748B]">
                أوامر تصنيع حسب الطلب (MTO) تُنشأ تلقائياً عند تأكيد أمر البيع
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="إغلاق نافذة أمر التصنيع"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[#64748B] hover:bg-[#F8FAFC]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-1 flex-col overflow-hidden">
          <div className="flex-1 space-y-4 overflow-y-auto p-5">
            <div>
              <label htmlFor="create-mo-product" className="block text-xs font-bold text-[#0F172A]">
                موديل ومقاس الثلاجة <span className="text-[#DC2626]">*</span>
              </label>
              <select
                id="create-mo-product"
                disabled={isSubmitting}
                value={productId}
                onChange={(e) => setProductId(e.target.value)}
                className="mt-1.5 min-h-[44px] w-full rounded-lg border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
              >
                {fridgeStock.map((item) => (
                  <option key={item.productId} value={item.productId}>
                    {item.nameAr} (بالمعرض: {formatNumber(item.qtyShowroom)} · بالورشة:{' '}
                    {formatNumber(item.qtyWorkshop)})
                  </option>
                ))}
              </select>
              {selectedProduct?.isLowStock && (
                <div className="mt-1.5 text-xs font-semibold text-[#B45309]">
                  تنبيه نقص مخزون: الرصيد الكلي ({formatNumber(selectedProduct.qtyTotal)}) عند حد إعادة
                  الطلب ({formatNumber(selectedProduct.reorderMinQty)}).
                </div>
              )}
            </div>

            <div>
              <span className="block text-xs font-bold text-[#0F172A]">وجهة الوحدة بعد التجميع</span>
              <div className="mt-1.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {(
                  [
                    { value: 'SHOWROOM', labelAr: 'المعرض (مخزون جاهز)' },
                    { value: 'DELIVERY_STAGING', labelAr: 'الورشة / تجهيز للتسليم' },
                  ] as Array<{ value: ManufacturingOrderDto['targetLocation']; labelAr: string }>
                ).map((opt) => {
                  const active = targetLocation === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      aria-pressed={active}
                      disabled={isSubmitting}
                      onClick={() => setTargetLocation(opt.value)}
                      className={`min-h-[44px] rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                        active
                          ? 'border-[#0F766E] bg-[#0F766E] text-white'
                          : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A] hover:border-[#0F766E]'
                      }`}
                    >
                      {opt.labelAr}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label htmlFor="create-mo-note" className="block text-xs font-bold text-[#0F172A]">
                ملاحظات التجميع للورشة (اختياري)
              </label>
              <textarea
                id="create-mo-note"
                rows={3}
                disabled={isSubmitting}
                value={noteAr}
                onChange={(e) => setNoteAr(e.target.value)}
                placeholder="مثال: تعويض رصيد ثلاجات 150 سم بالمعرض أو تجهيز أرفف إضافية..."
                className="mt-1.5 w-full rounded-lg border border-[#E2E8F0] bg-white p-3 text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
              />
            </div>

            {errorAr && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-[#DC2626]/30 bg-[#DC2626]/5 px-3 py-2.5 text-xs font-semibold text-[#DC2626]"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{errorAr}</span>
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3.5">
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
              disabled={isSubmitting || !productId}
              className="min-h-[44px] rounded-lg bg-[#0F766E] px-5 py-2 text-sm font-bold text-white hover:bg-[#115E59] disabled:opacity-50"
            >
              {isSubmitting ? 'جارٍ الإنشاء...' : 'إصدار أمر التصنيع'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
