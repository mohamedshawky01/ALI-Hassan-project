import React, { useEffect, useState } from 'react';
import { AlertTriangle, ArrowLeftRight, X } from 'lucide-react';
import { ConfirmActionDialog } from '../../../components/ConfirmActionDialog';
import { LtrText } from '../../../components/LtrText';
import { useErpApi } from '../../../services/api/ApiClientContext';
import type { StockItemDto } from '../../../services/api/types';
import { serialsAtLocation, validateInternalTransfer } from '../inventoryHelpers';

export interface InternalTransferModalProps {
  isOpen: boolean;
  item: StockItemDto | null;
  onUpdated: (item: StockItemDto) => void;
  onClose: () => void;
}

type Location = 'SHOWROOM' | 'WORKSHOP';

export const InternalTransferModal: React.FC<InternalTransferModalProps> = ({
  isOpen,
  item,
  onUpdated,
  onClose,
}) => {
  const api = useErpApi();

  const [from, setFrom] = useState<Location>('WORKSHOP');
  const [to, setTo] = useState<Location>('SHOWROOM');
  const [qtyText, setQtyText] = useState('1');
  const [serials, setSerials] = useState<string[]>([]);
  const [errorAr, setErrorAr] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  useEffect(() => {
    if (isOpen) {
      const firstWithStock =
        item && item.qtyWorkshop > 0 ? 'WORKSHOP' : item && item.qtyShowroom > 0 ? 'SHOWROOM' : 'WORKSHOP';
      setFrom(firstWithStock);
      setTo(firstWithStock === 'WORKSHOP' ? 'SHOWROOM' : 'WORKSHOP');
      setQtyText('1');
      setSerials([]);
      setErrorAr(null);
      setConfirmOpen(false);
    }
  }, [isOpen, item?.productId, item?.qtyShowroom, item?.qtyWorkshop]);

  if (!isOpen || !item) return null;

  const isSerialTracked = item.trackingType === 'SERIAL';
  const selectableSerials = serialsAtLocation(item, from);
  const validation = validateInternalTransfer({ item, from, to, qtyText, serials });

  const handlePrepareConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validation.valid) {
      setErrorAr(validation.errorAr ?? 'تحقق من بيانات التحويل.');
      return;
    }
    setErrorAr(null);
    setConfirmOpen(true);
  };

  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="transfer-title"
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      >
        <div className="w-full max-w-lg rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-xl">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#0F766E]/10 text-[#0F766E]">
                <ArrowLeftRight className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h2 id="transfer-title" className="text-base font-bold text-[#0F172A]">
                  تحويل داخلي بين المعرض والورشة
                </h2>
                <p className="mt-0.5 text-xs text-[#64748B]">
                  {item.nameAr} · <LtrText>{item.sku}</LtrText>
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق نافذة التحويل"
              className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-[#64748B] hover:bg-[#F8FAFC]"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          <form onSubmit={handlePrepareConfirm} className="mt-4 space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="transfer-from" className="block text-xs font-bold text-[#0F172A]">
                  من
                </label>
                <select
                  id="transfer-from"
                  value={from}
                  onChange={(e) => {
                    setFrom(e.target.value as Location);
                    setSerials([]);
                  }}
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
                >
                  <option value="SHOWROOM">المعرض ({item.qtyShowroom})</option>
                  <option value="WORKSHOP">الورشة ({item.qtyWorkshop})</option>
                </select>
              </div>
              <div>
                <label htmlFor="transfer-to" className="block text-xs font-bold text-[#0F172A]">
                  إلى
                </label>
                <select
                  id="transfer-to"
                  value={to}
                  onChange={(e) => setTo(e.target.value as Location)}
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
                >
                  <option value="SHOWROOM">المعرض</option>
                  <option value="WORKSHOP">الورشة</option>
                </select>
              </div>
            </div>

            {isSerialTracked ? (
              <div>
                <span className="block text-xs font-bold text-[#0F172A]">
                  اختر السيريالات ({selectableSerials.length} متاح)
                </span>
                {selectableSerials.length === 0 ? (
                  <p className="mt-1 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs text-[#64748B]">
                    لا توجد وحدات بالسيريال في الموقع المصدر.
                  </p>
                ) : (
                  <ul className="mt-1.5 max-h-44 divide-y divide-[#E2E8F0] overflow-y-auto rounded-lg border border-[#E2E8F0]">
                    {selectableSerials.map((unit) => {
                      const checked = serials.includes(unit.serial);
                      return (
                        <li key={unit.serial}>
                          <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 px-3 py-2 hover:bg-[#F8FAFC]">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) =>
                                setSerials((prev) =>
                                  e.target.checked
                                    ? [...prev, unit.serial]
                                    : prev.filter((s) => s !== unit.serial),
                                )
                              }
                              className="h-4 w-4 accent-[#0F766E]"
                            />
                            <LtrText className="text-sm font-semibold text-[#0F172A]">
                              {unit.serial}
                            </LtrText>
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            ) : (
              <div>
                <label htmlFor="transfer-qty" className="block text-xs font-bold text-[#0F172A]">
                  الكمية
                </label>
                <input
                  id="transfer-qty"
                  type="number"
                  dir="ltr"
                  min={1}
                  step={1}
                  value={qtyText}
                  onChange={(e) => setQtyText(e.target.value)}
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-[#E2E8F0] bg-white px-3 text-left font-mono-tabular text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
                />
              </div>
            )}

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
        operationId="inventory.transferStock"
        payloadForHash={{ productId: item.productId, from, to, serials, qty: validation.qty }}
        titleAr="تأكيد التحويل الداخلي"
        descriptionAr="سيتم نقل الكميات المحددة وتحديث مواقع الوحدات في المخزون."
        confirmLabelAr="تأكيد التحويل"
        summaryItems={[
          { labelAr: 'الصنف', value: item.nameAr },
          { labelAr: 'من', value: from === 'SHOWROOM' ? 'المعرض' : 'الورشة' },
          { labelAr: 'إلى', value: to === 'SHOWROOM' ? 'المعرض' : 'الورشة' },
          {
            labelAr: isSerialTracked ? 'السيريالات' : 'الكمية',
            value: isSerialTracked ? (
              <LtrText>{serials.join(', ')}</LtrText>
            ) : (
              <LtrText mono={false}>{String(validation.qty ?? 0)}</LtrText>
            ),
          },
        ]}
        onConfirm={async (idempotencyKey) => {
          const res = await api.transferStock({
            productId: item.productId,
            from,
            to,
            serials: isSerialTracked ? serials : undefined,
            qty: isSerialTracked ? undefined : validation.qty,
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
