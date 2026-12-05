import React, { useEffect, useState } from 'react';
import { AlertTriangle, Check, PackageCheck, X } from 'lucide-react';
import { ConfirmActionDialog } from '../../../components/ConfirmActionDialog';
import { LtrText } from '../../../components/LtrText';
import { MoneyDisplay } from '../../../components/MoneyDisplay';
import { useErpApi } from '../../../services/api/ApiClientContext';
import type { SalesOrderDto, StockItemDto } from '../../../services/api/types';
import { formatNumber } from '../../../utils/format';
import {
  getSelectableSerialsForLine,
  validateDeliverySerialSelection,
} from '../orderHelpers';

export interface DeliveryHandoverModalProps {
  isOpen: boolean;
  order: SalesOrderDto | null;
  fridgeStock: StockItemDto[];
  onDelivered: (updated: SalesOrderDto) => void;
  onClose: () => void;
}

export const DeliveryHandoverModal: React.FC<DeliveryHandoverModalProps> = ({
  isOpen,
  order,
  fridgeStock,
  onDelivered,
  onClose,
}) => {
  const api = useErpApi();

  const [serialsByLineId, setSerialsByLineId] = useState<Record<string, string[]>>({});
  const [validationErrorAr, setValidationErrorAr] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  useEffect(() => {
    if (isOpen && order) {
      const initial: Record<string, string[]> = {};
      for (const line of order.lines) {
        if (line.assignedSerials.length > 0) {
          initial[line.id] = [...line.assignedSerials];
        } else {
          const candidates = getSelectableSerialsForLine(line, fridgeStock);
          initial[line.id] = candidates.slice(0, line.quantity).map((c) => c.serial);
        }
      }
      setSerialsByLineId(initial);
      setValidationErrorAr(null);
      setConfirmOpen(false);
    }
  }, [isOpen, order, fridgeStock]);

  if (!isOpen || !order) return null;

  const toggleSerialForLine = (lineId: string, serial: string, maxQty: number) => {
    setValidationErrorAr(null);
    setSerialsByLineId((prev) => {
      const current = prev[lineId] ?? [];
      const exists = current.some((s) => s.toUpperCase() === serial.toUpperCase());
      if (exists) {
        return {
          ...prev,
          [lineId]: current.filter((s) => s.toUpperCase() !== serial.toUpperCase()),
        };
      }
      if (current.length >= maxQty) {
        const next = [...current.slice(1), serial];
        return { ...prev, [lineId]: next };
      }
      return { ...prev, [lineId]: [...current, serial] };
    });
  };

  const handleOpenConfirm = () => {
    const check = validateDeliverySerialSelection(order, serialsByLineId);
    if (!check.valid) {
      setValidationErrorAr(check.errorAr);
      return;
    }
    setConfirmOpen(true);
  };

  const selectedSerialSummary = order.lines
    .flatMap((line) => serialsByLineId[line.id] ?? [])
    .join('، ');

  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="delivery-handover-title"
        className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/50 p-4"
      >
        <div className="max-h-[90dvh] w-full max-w-xl overflow-y-auto rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-xl">
          <div className="flex items-start justify-between gap-3 border-b border-[#E2E8F0] pb-3.5">
            <div className="flex items-start gap-2.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#0F766E]/10 text-[#0F766E]">
                <PackageCheck className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h2 id="delivery-handover-title" className="text-base font-bold text-[#0F172A]">
                  تسليم الطلب وتعيين السيريال (<LtrText>{order.orderNumber}</LtrText>)
                </h2>
                <p className="mt-0.5 text-xs text-[#64748B]">
                  عند تأكيد التسليم يتم خصم الوحدات من المخزون وبدء فترة الضمان (6 أشهر)
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق نافذة التسليم"
              className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-[#64748B] hover:bg-[#F8FAFC]"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          {order.balanceDueEgp > 0 && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2 rounded-lg border border-[#D97706]/40 bg-[#D97706]/10 px-3.5 py-2.5 text-xs font-semibold text-[#B45309]"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                تنبيه: يتبقى رصيد غير مسدد بقيمة{' '}
                <MoneyDisplay amount={order.balanceDueEgp} /> على هذا الطلب.
              </span>
            </div>
          )}

          <div className="mt-4 space-y-4">
            {order.lines.map((line) => {
              const selectable = getSelectableSerialsForLine(line, fridgeStock);
              const selected = serialsByLineId[line.id] ?? [];
              return (
                <div
                  key={line.id}
                  className="space-y-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-sm font-bold text-[#0F172A]">{line.productNameAr}</div>
                    <span className="text-xs font-semibold text-[#0F766E] tabular-nums">
                      مختار {formatNumber(selected.length)} / {formatNumber(line.quantity)}
                    </span>
                  </div>

                  {selectable.length === 0 ? (
                    <div className="rounded-lg border border-[#DC2626]/30 bg-white px-3 py-2 text-xs font-semibold text-[#DC2626]">
                      لا توجد وحدات متاحة بالسيريال لهذا الصنف حالياً. أكمل التصنيع أو الترحيل أولاً.
                    </div>
                  ) : (
                    <ul className="divide-y divide-[#E2E8F0] rounded-lg border border-[#E2E8F0] bg-white">
                      {selectable.map((unit) => {
                        const isChosen = selected.some(
                          (s) => s.toUpperCase() === unit.serial.toUpperCase(),
                        );
                        return (
                          <li key={unit.serial}>
                            <button
                              type="button"
                              onClick={() =>
                                toggleSerialForLine(line.id, unit.serial, line.quantity)
                              }
                              className={`flex min-h-[46px] w-full items-center justify-between gap-3 px-3.5 py-2 text-right transition-colors ${
                                isChosen ? 'bg-[#0F766E]/10 text-[#0F766E]' : 'hover:bg-[#F8FAFC]'
                              }`}
                            >
                              <div className="flex items-center gap-2 text-sm font-bold text-[#0F172A]">
                                <LtrText>{unit.serial}</LtrText>
                                <span className="text-xs font-normal text-[#64748B]">
                                  · {unit.location === 'SHOWROOM' ? 'بالمعرض' : 'بالورشة (مجهز للطلب)'}
                                </span>
                              </div>
                              {isChosen && (
                                <Check className="h-4 w-4 shrink-0 text-[#0F766E]" aria-hidden="true" />
                              )}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>

          {validationErrorAr && (
            <div
              role="alert"
              className="mt-4 flex items-center gap-2 rounded-lg border border-[#DC2626]/30 bg-[#DC2626]/5 px-3 py-2 text-xs font-semibold text-[#DC2626]"
            >
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{validationErrorAr}</span>
            </div>
          )}

          <div className="mt-5 flex items-center justify-end gap-3 border-t border-[#E2E8F0] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-sm font-semibold text-[#0F172A]"
            >
              إلغاء
            </button>
            <button
              type="button"
              onClick={handleOpenConfirm}
              className="min-h-[44px] rounded-lg bg-[#0F766E] px-5 py-2 text-sm font-bold text-white hover:bg-[#115E59]"
            >
              متابعة لتأكيد التسليم
            </button>
          </div>
        </div>
      </div>

      <ConfirmActionDialog<SalesOrderDto>
        isOpen={confirmOpen}
        operationId={`orders.deliver.${order.id}`}
        payloadForHash={{ orderId: order.id, serialsByLineId }}
        titleAr={`تأكيد تسليم الطلب ${order.orderNumber}`}
        descriptionAr="سيتم صرف الوحدات المختارة نهائياً للعميل وبدء فترة ضمان 6 أشهر وإعداد المستند الضريبي."
        confirmLabelAr="تأكيد التسليم النهائي"
        summaryItems={[
          { labelAr: 'العميل', value: order.customerNameAr },
          {
            labelAr: 'السيريالات المسلمة',
            value: <LtrText>{selectedSerialSummary || '—'}</LtrText>,
          },
          {
            labelAr: 'المبلغ المحصل / الإجمالي',
            value: (
              <>
                <MoneyDisplay amount={order.amountPaidEgp} /> /{' '}
                <MoneyDisplay amount={order.grandTotalInclVatEgp} />
              </>
            ),
          },
        ]}
        onConfirm={async (idempotencyKey) => {
          const res = await api.deliverOrder(order.id, serialsByLineId, idempotencyKey);
          return res.data;
        }}
        onSuccess={(updated) => {
          onDelivered(updated);
          onClose();
        }}
        onClose={() => setConfirmOpen(false)}
      />
    </>
  );
};
