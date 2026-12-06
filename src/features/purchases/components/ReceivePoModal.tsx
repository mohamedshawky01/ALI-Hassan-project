import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, PackageCheck, X } from 'lucide-react';
import { ConfirmActionDialog } from '../../../components/ConfirmActionDialog';
import { LtrText } from '../../../components/LtrText';
import { MoneyDisplay } from '../../../components/MoneyDisplay';
import { useErpApi } from '../../../services/api/ApiClientContext';
import type { PurchaseOrderDto } from '../../../services/api/types';
import { remainingQty, validateReceivePo, type ReceiveLineInput } from '../purchasesHelpers';

export interface ReceivePoModalProps {
  isOpen: boolean;
  po: PurchaseOrderDto | null;
  onReceived: (po: PurchaseOrderDto) => void;
  onClose: () => void;
}

export const ReceivePoModal: React.FC<ReceivePoModalProps> = ({
  isOpen,
  po,
  onReceived,
  onClose,
}) => {
  const api = useErpApi();

  const [inputs, setInputs] = useState<Record<string, ReceiveLineInput>>({});
  const [errorAr, setErrorAr] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  useEffect(() => {
    if (isOpen && po) {
      const initial: Record<string, ReceiveLineInput> = {};
      for (const line of po.lines) {
        initial[line.lineId] = { qtyText: String(remainingQty(line)), lotNumber: '' };
      }
      setInputs(initial);
      setErrorAr(null);
      setConfirmOpen(false);
    }
  }, [isOpen, po?.id]);

  const validation = useMemo(
    () => (po ? validateReceivePo(po, inputs) : { valid: false }),
    [po, inputs],
  );

  if (!isOpen || !po) return null;

  const handlePrepareConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validation.valid) {
      setErrorAr(validation.errorAr ?? 'تحقق من بيانات الاستلام.');
      return;
    }
    setErrorAr(null);
    setConfirmOpen(true);
  };

  const summaryLines = (validation.lines ?? []).map((line) => {
    const poLine = po.lines.find((l) => l.lineId === line.lineId);
    return {
      labelAr: poLine?.productNameAr ?? line.lineId,
      value: (
        <span className="inline-flex flex-wrap items-center gap-1.5">
          <LtrText mono={false}>{String(line.qtyToReceive)}</LtrText>
          {line.lotNumber && <LtrText>· {line.lotNumber}</LtrText>}
        </span>
      ),
    };
  });

  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="receive-po-title"
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      >
        <div className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xl">
          <div className="flex items-start justify-between gap-3 border-b border-[#E2E8F0] px-5 py-4">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#0F766E]/10 text-[#0F766E]">
                <PackageCheck className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h2 id="receive-po-title" className="text-base font-bold text-[#0F172A]">
                  استلام شحنة مكونات
                </h2>
                <p className="mt-0.5 text-xs text-[#64748B]">
                  <LtrText>{po.poNumber}</LtrText> · {po.supplierNameAr}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق نافذة الاستلام"
              className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-[#64748B] hover:bg-[#F8FAFC]"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          <form
            onSubmit={handlePrepareConfirm}
            className="flex flex-1 flex-col overflow-hidden"
          >
            <div className="flex-1 space-y-4 overflow-y-auto p-5">
              <p className="rounded-lg border border-[#0F766E]/30 bg-[#0F766E]/5 px-3 py-2 text-xs font-semibold text-[#0F766E]">
                رقم اللوط إلزامي للمكونات المتتبعة باللوط. اللوط المستلم يُتاح فوراً في إتمام أوامر
                التصنيع.
              </p>

              {po.lines.map((line) => {
                const remaining = remainingQty(line);
                const input = inputs[line.lineId] ?? { qtyText: '', lotNumber: '' };
                return (
                  <div key={line.lineId} className="rounded-lg border border-[#E2E8F0] p-3.5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-bold text-[#0F172A]">
                          {line.productNameAr}
                        </div>
                        <div className="mt-0.5 text-xs text-[#64748B] tabular-nums">
                          مطلوب {line.orderedQty} · مستلم {line.receivedQty} · متبقٍ {remaining}
                        </div>
                      </div>
                      <MoneyDisplay amount={line.unitCostEgp} className="text-xs text-[#64748B]" />
                    </div>

                    {remaining === 0 ? (
                      <p className="mt-2 text-xs font-semibold text-[#059669]">
                        تم استلام هذا البند بالكامل.
                      </p>
                    ) : (
                      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label
                            htmlFor={`receive-qty-${line.lineId}`}
                            className="block text-xs font-semibold text-[#0F172A]"
                          >
                            كمية الاستلام
                          </label>
                          <input
                            id={`receive-qty-${line.lineId}`}
                            type="number"
                            dir="ltr"
                            min={0}
                            max={remaining}
                            step={1}
                            value={input.qtyText}
                            onChange={(e) =>
                              setInputs((prev) => ({
                                ...prev,
                                [line.lineId]: { ...input, qtyText: e.target.value },
                              }))
                            }
                            className="mt-1 min-h-[44px] w-full rounded-lg border border-[#E2E8F0] bg-white px-3 text-left font-mono-tabular text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor={`receive-lot-${line.lineId}`}
                            className="block text-xs font-semibold text-[#0F172A]"
                          >
                            رقم اللوط{' '}
                            {line.trackingType === 'LOT' ? (
                              <span className="text-[#DC2626]">*</span>
                            ) : (
                              <span className="text-[#64748B]">(غير مطلوب)</span>
                            )}
                          </label>
                          <input
                            id={`receive-lot-${line.lineId}`}
                            type="text"
                            dir="ltr"
                            disabled={line.trackingType !== 'LOT'}
                            value={input.lotNumber}
                            onChange={(e) =>
                              setInputs((prev) => ({
                                ...prev,
                                [line.lineId]: { ...input, lotNumber: e.target.value },
                              }))
                            }
                            placeholder="LOT-CMP-912"
                            className="mt-1 min-h-[44px] w-full rounded-lg border border-[#E2E8F0] bg-white px-3 text-left font-mono-tabular text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none disabled:bg-[#F8FAFC]"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}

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
                onClick={onClose}
                className="min-h-[44px] rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-sm font-semibold text-[#0F172A]"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="min-h-[44px] rounded-lg bg-[#0F766E] px-5 py-2 text-sm font-bold text-white hover:bg-[#115E59]"
              >
                متابعة لتأكيد الاستلام
              </button>
            </div>
          </form>
        </div>
      </div>

      <ConfirmActionDialog<PurchaseOrderDto>
        isOpen={confirmOpen}
        operationId="purchases.receivePo"
        payloadForHash={{ poId: po.id, lines: validation.lines }}
        titleAr="تأكيد استلام الشحنة"
        descriptionAr="سيتم إدخال الكميات واللوطات إلى مخزون الورشة نهائياً."
        confirmLabelAr="تأكيد الاستلام"
        summaryItems={summaryLines}
        onConfirm={async (idempotencyKey) => {
          const res = await api.receivePurchaseOrder(po.id, {
            lines: validation.lines ?? [],
            idempotencyKey,
          });
          return res.data;
        }}
        onSuccess={(updated) => {
          onReceived(updated);
          onClose();
        }}
        onClose={() => setConfirmOpen(false)}
      />
    </>
  );
};
