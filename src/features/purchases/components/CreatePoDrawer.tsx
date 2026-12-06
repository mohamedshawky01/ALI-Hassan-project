import React, { useEffect, useState } from 'react';
import { AlertTriangle, Plus, Trash2, X } from 'lucide-react';
import { SupplierPicker } from '../../../components/SupplierPicker';
import { useErpApi } from '../../../services/api/ApiClientContext';
import { isErpApiError } from '../../../services/api/errors';
import type { PurchaseOrderDto, StockItemDto, SupplierDto } from '../../../services/api/types';
import { idempotencyStore } from '../../../services/resilience/IdempotencyStore';
import { useAuth } from '../../auth/AuthProvider';
import { validateCreatePo, type CreatePoLineInput } from '../purchasesHelpers';

export interface CreatePoDrawerProps {
  isOpen: boolean;
  suppliers: SupplierDto[];
  components: StockItemDto[];
  initialProductId?: string;
  onCreated: (po: PurchaseOrderDto) => void;
  onClose: () => void;
}

const CREATE_PO_OP_ID = 'purchases.createPo';

export const CreatePoDrawer: React.FC<CreatePoDrawerProps> = ({
  isOpen,
  suppliers,
  components,
  initialProductId,
  onCreated,
  onClose,
}) => {
  const api = useErpApi();
  const { notifyApiError } = useAuth();

  const [supplierId, setSupplierId] = useState('');
  const [lines, setLines] = useState<CreatePoLineInput[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorAr, setErrorAr] = useState<string | null>(null);
  const [lineSeq, setLineSeq] = useState(1);

  useEffect(() => {
    if (isOpen) {
      const productId =
        initialProductId && components.some((c) => c.productId === initialProductId)
          ? initialProductId
          : (components[0]?.productId ?? '');
      setSupplierId(suppliers[0]?.id ?? '');
      setLines([{ key: 'po-line-1', productId, qtyText: '1' }]);
      setLineSeq(1);
      setErrorAr(null);
      setIsSubmitting(false);
    }
  }, [isOpen, initialProductId, components, suppliers]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    const validation = validateCreatePo(supplierId, lines);
    if (!validation.valid || !validation.lines) {
      setErrorAr(validation.errorAr ?? 'تحقق من بيانات أمر الشراء.');
      return;
    }

    setErrorAr(null);
    setIsSubmitting(true);
    const payloadWithoutKey = { supplierId, lines: validation.lines };
    const key = idempotencyStore.getOrCreateKey(CREATE_PO_OP_ID, payloadWithoutKey, 'إنشاء أمر شراء');
    idempotencyStore.markInFlight(CREATE_PO_OP_ID);

    try {
      const res = await api.createPurchaseOrder({ ...payloadWithoutKey, idempotencyKey: key });
      idempotencyStore.markResolved(CREATE_PO_OP_ID);
      onCreated(res.data);
      onClose();
    } catch (err) {
      if (notifyApiError(err)) {
        idempotencyStore.markResolved(CREATE_PO_OP_ID);
        return;
      }
      if (isErpApiError(err) && (err.isTimeoutOrNetwork || err.code === 'UNKNOWN')) {
        idempotencyStore.markUnknownOutcome(CREATE_PO_OP_ID, 'إنشاء أمر شراء');
        onClose();
        return;
      }
      idempotencyStore.markResolved(CREATE_PO_OP_ID);
      setErrorAr(isErpApiError(err) ? err.messageAr : 'تعذر إنشاء أمر الشراء.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-po-title"
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/50"
    >
      <div className="flex h-full w-full max-w-xl flex-col border-r border-[#E2E8F0] bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-[#E2E8F0] px-5 py-4">
          <div>
            <h2 id="create-po-title" className="text-base font-bold text-[#0F172A]">
              أمر شراء مكونات جديد
            </h2>
            <p className="mt-0.5 text-xs text-[#64748B]">
              الأسعار من تكلفة AVCO المعتمدة من الخادم — لا تُحسب في الواجهة
            </p>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="إغلاق نافذة أمر الشراء"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[#64748B] hover:bg-[#F8FAFC]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-1 flex-col overflow-hidden">
          <div className="flex-1 space-y-5 overflow-y-auto p-5">
            <SupplierPicker
              suppliers={suppliers}
              selectedSupplierId={supplierId}
              onSelect={(s) => setSupplierId(s.id)}
              disabled={isSubmitting}
            />

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#0F172A]">بنود الشراء</h3>
                <button
                  type="button"
                  disabled={isSubmitting || components.length === 0}
                  onClick={() => {
                    setLineSeq((prev) => prev + 1);
                    setLines((prev) => [
                      ...prev,
                      {
                        key: `po-line-${lineSeq + 1}`,
                        productId: components[0]?.productId ?? '',
                        qtyText: '1',
                      },
                    ]);
                  }}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#0F766E]/30 bg-white px-3 py-1.5 text-xs font-semibold text-[#0F766E] hover:border-[#0F766E]"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>إضافة بند</span>
                </button>
              </div>

              <div className="divide-y divide-[#E2E8F0] rounded-xl border border-[#E2E8F0]">
                {lines.map((line, index) => (
                  <div key={line.key} className="space-y-2.5 p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[#64748B]">بند #{index + 1}</span>
                      {lines.length > 1 && (
                        <button
                          type="button"
                          disabled={isSubmitting}
                          onClick={() => setLines((prev) => prev.filter((l) => l.key !== line.key))}
                          aria-label={`حذف البند ${index + 1}`}
                          className="inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2 text-xs font-semibold text-[#DC2626] hover:bg-[#DC2626]/10"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>حذف</span>
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                      <div className="sm:col-span-8">
                        <label
                          htmlFor={`po-line-product-${line.key}`}
                          className="block text-xs font-semibold text-[#0F172A]"
                        >
                          المكوّن
                        </label>
                        <select
                          id={`po-line-product-${line.key}`}
                          disabled={isSubmitting}
                          value={line.productId}
                          onChange={(e) =>
                            setLines((prev) =>
                              prev.map((l) =>
                                l.key === line.key ? { ...l, productId: e.target.value } : l,
                              ),
                            )
                          }
                          className="mt-1 min-h-[44px] w-full rounded-lg border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
                        >
                          {components.map((item) => (
                            <option key={item.productId} value={item.productId}>
                              {item.nameAr} (رصيد {item.qtyTotal})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="sm:col-span-4">
                        <label
                          htmlFor={`po-line-qty-${line.key}`}
                          className="block text-xs font-semibold text-[#0F172A]"
                        >
                          الكمية
                        </label>
                        <input
                          id={`po-line-qty-${line.key}`}
                          type="number"
                          dir="ltr"
                          min={1}
                          step={1}
                          disabled={isSubmitting}
                          value={line.qtyText}
                          onChange={(e) =>
                            setLines((prev) =>
                              prev.map((l) =>
                                l.key === line.key ? { ...l, qtyText: e.target.value } : l,
                              ),
                            )
                          }
                          className="mt-1 min-h-[44px] w-full rounded-lg border border-[#E2E8F0] bg-white px-3 text-left font-mono-tabular text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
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
              disabled={isSubmitting || components.length === 0}
              className="min-h-[44px] rounded-lg bg-[#0F766E] px-5 py-2 text-sm font-bold text-white hover:bg-[#115E59] disabled:opacity-60"
            >
              {isSubmitting ? 'جارٍ الإصدار...' : 'إصدار أمر الشراء'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
