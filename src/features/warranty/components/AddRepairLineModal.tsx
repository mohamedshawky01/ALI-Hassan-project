import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { useErpApi } from '../../../services/api/ApiClientContext';
import type { RepairOrderDto, StockItemDto } from '../../../services/api/types';
import { validateAddRepairLineInput, type RepairLineKind } from '../warrantyHelpers';

export interface AddRepairLineModalProps {
  isOpen: boolean;
  repair: RepairOrderDto | null;
  components: StockItemDto[];
  onUpdated: (repair: RepairOrderDto) => void;
  onClose: () => void;
}

export const AddRepairLineModal: React.FC<AddRepairLineModalProps> = ({
  isOpen,
  repair,
  components,
  onUpdated,
  onClose,
}) => {
  const api = useErpApi();
  const [lineType, setLineType] = useState<RepairLineKind>('SPARE_PART');
  const [productId, setProductId] = useState('');
  const [descriptionAr, setDescriptionAr] = useState('');
  const [lotNumber, setLotNumber] = useState('');
  const [quantityText, setQuantityText] = useState('');
  const [errorAr, setErrorAr] = useState<string | null>(null);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      setLineType('SPARE_PART');
      setProductId('');
      setDescriptionAr('');
      setLotNumber('');
      setQuantityText('');
      setErrorAr(null);
    }
    wasOpenRef.current = isOpen;
  }, [isOpen]);

  if (!isOpen || !repair) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const quantity = Number.parseInt(quantityText, 10);
    const validation = validateAddRepairLineInput({
      lineType,
      productId: lineType === 'SPARE_PART' ? productId : undefined,
      descriptionAr,
      lotNumber: lotNumber.trim() || undefined,
      quantity,
    });
    if (!validation.valid) {
      setErrorAr(validation.errorAr ?? 'تحقق من بيانات البند.');
      return;
    }
    const res = await api.addRepairLine(repair.id, {
      lineType,
      productId: lineType === 'SPARE_PART' ? productId : undefined,
      descriptionAr: descriptionAr.trim(),
      lotNumber: lotNumber.trim() || undefined,
      quantity,
    });
    onUpdated(res.data);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-repair-line-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
    >
      <div className="w-full max-w-lg rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="add-repair-line-title" className="text-base font-bold text-[#0F172A]">
              إضافة بند إلى أمر الصيانة
            </h2>
            <p className="mt-0.5 text-xs text-[#64748B]">
              {repair.repairNumber} · {repair.serial}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق نافذة إضافة البند"
            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-[#64748B] hover:bg-[#F8FAFC]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-4">
          <div>
            <span className="block text-xs font-bold text-[#0F172A]">نوع البند</span>
            <div className="flex gap-2">
              {(['SPARE_PART', 'LABOR'] as const).map((kind) => (
                <button
                  key={kind}
                  type="button"
                  aria-pressed={lineType === kind}
                  onClick={() => setLineType(kind)}
                  className={`min-h-[44px] rounded-lg border px-3 text-sm font-semibold ${
                    lineType === kind
                      ? 'border-[#0F766E] bg-[#0F766E] text-white'
                      : 'border-[#E2E8F0] bg-white text-[#0F172A]'
                  }`}
                >
                  {kind === 'SPARE_PART' ? 'جزء مخصص' : 'عمل'}
                </button>
              ))}
            </div>
          </div>
          {lineType === 'SPARE_PART' && (
            <div>
              <label htmlFor="add-repair-line-product" className="block text-xs font-bold text-[#0F172A]">
                المنتج *
              </label>
              <select
                id="add-repair-line-product"
                value={productId}
                onChange={(e) => setProductId(e.target.value)}
                className="min-h-[44px] w-full rounded-lg border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A]"
              >
                <option value="">اختر المنتج</option>
                {components.map((c) => (
                  <option key={c.productId} value={c.productId}>
                    {c.nameAr}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label htmlFor="add-repair-line-description" className="block text-xs font-bold text-[#0F172A]">
              الوصف *
            </label>
            <input
              id="add-repair-line-description"
              type="text"
              value={descriptionAr}
              onChange={(e) => setDescriptionAr(e.target.value)}
              className="min-h-[44px] w-full rounded-lg border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A]"
            />
          </div>
          <div>
            <label htmlFor="add-repair-line-lot" className="block text-xs font-bold text-[#0F172A]">
              رقم اللوط (اختياري)
            </label>
            <input
              id="add-repair-line-lot"
              type="text"
              value={lotNumber}
              onChange={(e) => setLotNumber(e.target.value)}
              className="min-h-[44px] w-full rounded-lg border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A]"
            />
          </div>
          <div>
            <label htmlFor="add-repair-line-qty" className="block text-xs font-bold text-[#0F172A]">
              الكمية *
            </label>
            <input
              id="add-repair-line-qty"
              type="number"
              min={1}
              value={quantityText}
              onChange={(e) => setQuantityText(e.target.value)}
              className="min-h-[44px] w-full rounded-lg border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A]"
            />
          </div>
          {errorAr && (
            <div className="rounded-lg border border-[#DC2626]/30 bg-[#DC2626]/5 px-3 py-2 text-xs font-semibold text-[#DC2626]">
              {errorAr}
            </div>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-lg border border-[#E2E8F0] bg-white px-5 py-2 text-sm font-bold text-[#0F172A]"
            >
              إلغاء
            </button>
            <button type="submit" className="min-h-[44px] rounded-lg bg-[#0F766E] px-5 py-2 text-sm font-bold text-white hover:bg-[#115E59]">
              إضافة البند
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
