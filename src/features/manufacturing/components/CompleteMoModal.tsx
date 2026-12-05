import React, { useEffect, useState } from 'react';
import { AlertTriangle, Barcode, CheckCircle2, X } from 'lucide-react';
import { ConfirmActionDialog } from '../../../components/ConfirmActionDialog';
import { LtrText } from '../../../components/LtrText';
import { detectArabicKeyboardInput } from '../../../components/scannerUtils';
import { useErpApi } from '../../../services/api/ApiClientContext';
import type { ManufacturingOrderDto } from '../../../services/api/types';
import { formatNumber } from '../../../utils/format';
import { useAuth } from '../../auth/AuthProvider';
import { validateCompleteMoForm } from '../manufacturingHelpers';

export interface CompleteMoModalProps {
  isOpen: boolean;
  mo: ManufacturingOrderDto | null;
  onCompleted: (updated: ManufacturingOrderDto) => void;
  onClose: () => void;
}

export const CompleteMoModal: React.FC<CompleteMoModalProps> = ({
  isOpen,
  mo,
  onCompleted,
  onClose,
}) => {
  const api = useErpApi();
  const { hasPermission } = useAuth();
  const canTransferToShowroom = hasPermission('stock.transfer');

  const [assignedSerial, setAssignedSerial] = useState('');
  const [selectedLots, setSelectedLots] = useState<Record<string, string>>({});
  const [transferToShowroom, setTransferToShowroom] = useState(true);
  const [validationErrorAr, setValidationErrorAr] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  useEffect(() => {
    if (isOpen && mo) {
      setAssignedSerial('');
      const initialLots: Record<string, string> = {};
      for (const req of mo.requiredLots) {
        initialLots[req.componentId] =
          req.selectedLotNumber ?? req.availableLots[0]?.lotNumber ?? '';
      }
      setSelectedLots(initialLots);
      setTransferToShowroom(mo.targetLocation === 'SHOWROOM' && canTransferToShowroom);
      setValidationErrorAr(null);
      setConfirmOpen(false);
    }
  }, [isOpen, mo, canTransferToShowroom]);

  if (!isOpen || !mo) return null;

  const isArabicLayout = detectArabicKeyboardInput(assignedSerial);
  const validation = validateCompleteMoForm(mo, assignedSerial, selectedLots);

  const handleOpenConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validation.valid) {
      setValidationErrorAr(validation.errorAr);
      return;
    }
    setValidationErrorAr(null);
    setConfirmOpen(true);
  };

  const lotSummaryText = validation.consumedLots.map((c) => c.lotNumber).join('، ') || '—';

  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="complete-mo-title"
        className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/50 p-4"
      >
        <div className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-xl">
          <div className="flex items-start justify-between gap-3 border-b border-[#E2E8F0] pb-3.5">
            <div className="flex items-start gap-2.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#059669]/10 text-[#059669]">
                <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h2 id="complete-mo-title" className="text-base font-bold text-[#0F172A]">
                  إتمام التصنيع وتعيين السيريال (<LtrText>{mo.moNumber}</LtrText>)
                </h2>
                <p className="mt-0.5 text-xs text-[#64748B]">{mo.productNameAr}</p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق نافذة إتمام التصنيع"
              className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-[#64748B] hover:bg-[#F8FAFC]"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          <form onSubmit={handleOpenConfirm} className="mt-4 space-y-4">
            {/* Serial Number */}
            <div>
              <label
                htmlFor="mo-complete-serial-input"
                className="flex items-center gap-1.5 text-xs font-bold text-[#0F172A]"
              >
                <Barcode className="h-4 w-4 text-[#0F766E]" aria-hidden="true" />
                <span>رقم السيريال الجديد للوحدة المصنعة</span>
                <span className="text-[#DC2626]">*</span>
              </label>
              <input
                id="mo-complete-serial-input"
                type="text"
                dir="ltr"
                autoFocus
                value={assignedSerial}
                onChange={(e) => {
                  setAssignedSerial(e.target.value);
                  setValidationErrorAr(null);
                }}
                placeholder="DF-150-2026-0991"
                className="mt-1.5 min-h-[46px] w-full rounded-lg border border-[#E2E8F0] bg-white px-3 text-left font-mono-tabular text-sm font-semibold text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
              />
              {isArabicLayout && (
                <p className="mt-1.5 text-xs font-semibold text-[#B45309]">
                  غيّر لغة الكيبورد إلى English لقراءة السيريال بشكل صحيح.
                </p>
              )}
            </div>

            {/* Required Component Lots */}
            {mo.requiredLots.length > 0 && (
              <div className="space-y-3">
                <div className="text-xs font-bold text-[#0F172A]">
                  لوطات المكونات المستهلكة في التجميع
                </div>

                <div className="space-y-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
                  {mo.requiredLots.map((req) => (
                    <div key={req.componentId}>
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <label
                          htmlFor={`mo-lot-${req.componentId}`}
                          className="font-semibold text-[#0F172A]"
                        >
                          {req.componentNameAr}
                        </label>
                        <span className="text-[#64748B] tabular-nums">
                          الكمية المطلوبة: {formatNumber(req.qtyRequired)}
                        </span>
                      </div>

                      {req.availableLots.length === 0 ? (
                        <div className="mt-1.5 rounded-lg border border-[#DC2626]/30 bg-white px-3 py-2 text-xs font-semibold text-[#DC2626]">
                          لا توجد لوطات متاحة لهذا المكون في الورشة.
                        </div>
                      ) : (
                        <select
                          id={`mo-lot-${req.componentId}`}
                          dir="ltr"
                          value={selectedLots[req.componentId] ?? ''}
                          onChange={(e) => {
                            setValidationErrorAr(null);
                            setSelectedLots((prev) => ({
                              ...prev,
                              [req.componentId]: e.target.value,
                            }));
                          }}
                          className="mt-1.5 min-h-[44px] w-full rounded-lg border border-[#E2E8F0] bg-white px-3 text-left font-mono-tabular text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
                        >
                          {req.availableLots.map((lot) => (
                            <option key={lot.lotNumber} value={lot.lotNumber}>
                              {lot.lotNumber} (متاح: {formatNumber(lot.qtyAvailable)})
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Showroom Transfer Toggle */}
            {canTransferToShowroom ? (
              <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-sm font-semibold text-[#0F172A]">
                <input
                  id="mo-complete-transfer-checkbox"
                  type="checkbox"
                  checked={transferToShowroom}
                  onChange={(e) => setTransferToShowroom(e.target.checked)}
                  className="h-4 w-4 accent-[#0F766E]"
                />
                <span>ترحيل مباشر إلى المعرض فور الإتمام (متاح للبيع)</span>
              </label>
            ) : (
              <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-xs text-[#64748B]">
                ستبقى الوحدة المصنعة في الورشة لحين ترحيلها أو تسليمها.
              </div>
            )}

            {validationErrorAr && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-[#DC2626]/30 bg-[#DC2626]/5 px-3 py-2 text-xs font-semibold text-[#DC2626]"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{validationErrorAr}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-3 border-t border-[#E2E8F0] pt-4">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-sm font-semibold text-[#0F172A]"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="min-h-[44px] rounded-lg bg-[#059669] px-5 py-2 text-sm font-bold text-white hover:bg-[#047857]"
              >
                متابعة لتأكيد الإتمام
              </button>
            </div>
          </form>
        </div>
      </div>

      <ConfirmActionDialog<ManufacturingOrderDto>
        isOpen={confirmOpen}
        operationId={`manufacturing.complete.${mo.id}`}
        payloadForHash={{
          moId: mo.id,
          assignedSerial: validation.normalizedSerial,
          consumedLots: validation.consumedLots,
          transferToShowroom: canTransferToShowroom ? transferToShowroom : false,
        }}
        titleAr={`تأكيد إتمام أمر التصنيع ${mo.moNumber}`}
        descriptionAr="سيتم تسجيل السيريال الجديد وربطه بلوطات المكونات المستهلكة وخصمها من مخزون الورشة."
        confirmLabelAr="تأكيد الإتمام النهائي"
        summaryItems={[
          { labelAr: 'الموديل', value: mo.productNameAr },
          {
            labelAr: 'السيريال المعين',
            value: <LtrText>{validation.normalizedSerial}</LtrText>,
          },
          {
            labelAr: 'اللوطات المستهلكة',
            value: <LtrText>{lotSummaryText}</LtrText>,
          },
          {
            labelAr: 'الوجهة بعد الإتمام',
            value:
              canTransferToShowroom && transferToShowroom
                ? 'ترحيل مباشر إلى المعرض'
                : 'مخزون الورشة / التجهيز للتسليم',
          },
        ]}
        onConfirm={async (idempotencyKey) => {
          const res = await api.completeManufacturingOrder(mo.id, {
            assignedSerial: validation.normalizedSerial,
            consumedLots: validation.consumedLots,
            transferToShowroom: canTransferToShowroom ? transferToShowroom : false,
            idempotencyKey,
          });
          return res.data;
        }}
        onSuccess={(updated) => {
          onCompleted(updated);
          onClose();
        }}
        onClose={() => setConfirmOpen(false)}
      />
    </>
  );
};
