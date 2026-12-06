import React, { useEffect, useState } from 'react';
import { AlertTriangle, SlidersHorizontal, X } from 'lucide-react';
import { ConfirmActionDialog } from '../../../components/ConfirmActionDialog';
import { LtrText } from '../../../components/LtrText';
import { useErpApi } from '../../../services/api/ApiClientContext';
import type { StockAdjustmentPayload, StockItemDto } from '../../../services/api/types';
import { ADJUSTMENT_REASON_LABELS_AR, validateStockAdjustment } from '../inventoryHelpers';

export interface StockAdjustmentModalProps {
  isOpen: boolean;
  item: StockItemDto | null;
  onUpdated: (item: StockItemDto) => void;
  onClose: () => void;
}

export const StockAdjustmentModal: React.FC<StockAdjustmentModalProps> = ({
  isOpen,
  item,
  onUpdated,
  onClose,
}) => {
  const api = useErpApi();

  const [location, setLocation] = useState<'SHOWROOM' | 'WORKSHOP'>('WORKSHOP');
  const [qtyDeltaText, setQtyDeltaText] = useState('');
  const [reasonCode, setReasonCode] =
    useState<StockAdjustmentPayload['reasonCode']>('COUNT_CORRECTION');
  const [noteAr, setNoteAr] = useState('');
  const [errorAr, setErrorAr] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setLocation(item?.category === 'FINISHED_FRIDGE' ? 'SHOWROOM' : 'WORKSHOP');
      setQtyDeltaText('');
      setReasonCode('COUNT_CORRECTION');
      setNoteAr('');
      setErrorAr(null);
      setConfirmOpen(false);
    }
  }, [isOpen, item?.productId, item?.category]);

  if (!isOpen || !item) return null;

  const handlePrepareConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateStockAdjustment({ qtyDeltaText, noteAr });
    if (!validation.valid) {
      setErrorAr(validation.errorAr ?? 'تحقق من بيانات التسوية.');
      return;
    }
    setErrorAr(null);
    setConfirmOpen(true);
  };

  const qtyDelta = validateStockAdjustment({ qtyDeltaText, noteAr }).qtyDelta ?? 0;

  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="stock-adjust-title"
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      >
        <div className="w-full max-w-lg rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-xl">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#0F766E]/10 text-[#0F766E]">
                <SlidersHorizontal className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h2 id="stock-adjust-title" className="text-base font-bold text-[#0F172A]">
                  تسوية مخزنية
                </h2>
                <p className="mt-0.5 text-xs text-[#64748B]">
                  {item.nameAr} · <LtrText>{item.sku}</LtrText>
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق نافذة التسوية"
              className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-[#64748B] hover:bg-[#F8FAFC]"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          <form onSubmit={handlePrepareConfirm} className="mt-4 space-y-4">
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { value: 'SHOWROOM', labelAr: 'المعرض' },
                  { value: 'WORKSHOP', labelAr: 'الورشة' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={location === opt.value}
                  onClick={() => setLocation(opt.value)}
                  className={`min-h-[44px] rounded-lg border px-3 text-sm font-semibold ${
                    location === opt.value
                      ? 'border-[#0F766E] bg-[#0F766E] text-white'
                      : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A]'
                  }`}
                >
                  {opt.labelAr}
                </button>
              ))}
            </div>

            <div>
              <label htmlFor="stock-adjust-delta" className="block text-xs font-bold text-[#0F172A]">
                فرق الكمية (+ إضافة / − خصم) <span className="text-[#DC2626]">*</span>
              </label>
              <input
                id="stock-adjust-delta"
                type="number"
                dir="ltr"
                step={1}
                value={qtyDeltaText}
                onChange={(e) => setQtyDeltaText(e.target.value)}
                placeholder="-1"
                className="mt-1 min-h-[44px] w-full rounded-lg border border-[#E2E8F0] bg-white px-3 text-left font-mono-tabular text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
              />
              <p className="mt-1 text-[11px] text-[#64748B] tabular-nums">
                الرصيد الحالي بالمكان المختار:{' '}
                {location === 'SHOWROOM' ? item.qtyShowroom : item.qtyWorkshop}
              </p>
            </div>

            <div>
              <label htmlFor="stock-adjust-reason" className="block text-xs font-bold text-[#0F172A]">
                نوع السبب
              </label>
              <select
                id="stock-adjust-reason"
                value={reasonCode}
                onChange={(e) =>
                  setReasonCode(e.target.value as StockAdjustmentPayload['reasonCode'])
                }
                className="mt-1 min-h-[44px] w-full rounded-lg border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
              >
                {Object.entries(ADJUSTMENT_REASON_LABELS_AR).map(([value, labelAr]) => (
                  <option key={value} value={value}>
                    {labelAr}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="stock-adjust-note" className="block text-xs font-bold text-[#0F172A]">
                سبب التسوية (إلزامي) <span className="text-[#DC2626]">*</span>
              </label>
              <textarea
                id="stock-adjust-note"
                rows={3}
                value={noteAr}
                onChange={(e) => setNoteAr(e.target.value)}
                placeholder="مثال: جرد فعلي أظهر وحدة تالفة أثناء التركيب"
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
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

            <div className="flex items-center justify-end gap-3 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-sm font-semibold text-[#0F172A]"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="min-h-[44px] rounded-lg bg-[#0F766E] px-5 py-2 text-sm font-bold text-white hover:bg-[#115E59]"
              >
                متابعة للتأكيد
              </button>
            </div>
          </form>
        </div>
      </div>

      <ConfirmActionDialog<StockItemDto>
        isOpen={confirmOpen}
        operationId="inventory.adjustStock"
        payloadForHash={{ productId: item.productId, location, qtyDelta, reasonCode, noteAr: noteAr.trim() }}
        titleAr="تأكيد التسوية المخزنية"
        descriptionAr="سيتم تعديل رصيد المخزون نهائياً وتُسجَّل التسوية باسمك ووقتها."
        confirmLabelAr="تأكيد التسوية"
        tone="danger"
        summaryItems={[
          { labelAr: 'الصنف', value: item.nameAr },
          { labelAr: 'الموقع', value: location === 'SHOWROOM' ? 'المعرض' : 'الورشة' },
          { labelAr: 'فرق الكمية', value: <LtrText mono={false}>{qtyDelta > 0 ? `+${qtyDelta}` : String(qtyDelta)}</LtrText> },
          { labelAr: 'السبب', value: ADJUSTMENT_REASON_LABELS_AR[reasonCode] },
        ]}
        onConfirm={async (idempotencyKey) => {
          const res = await api.adjustStock({
            productId: item.productId,
            location,
            qtyDelta,
            reasonCode,
            noteAr: noteAr.trim(),
            idempotencyKey,
          });
          return res.data;
        }}
        onSuccess={(updated) => {
          onUpdated(updated);
          onClose();
        }}
        onClose={() => setConfirmOpen(false)}
      />
    </>
  );
};
