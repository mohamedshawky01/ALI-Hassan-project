import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { useErpApi } from '../../../services/api/ApiClientContext';
import type { WarrantyExclusionDto } from '../../../services/api/types';
import { validateExclusionInput } from '../warrantyHelpers';

export interface ExclusionsFormProps {
  isOpen: boolean;
  exclusion: WarrantyExclusionDto | null;
  onUpdated: (exclusions: WarrantyExclusionDto[]) => void;
  onClose: () => void;
}

export const ExclusionsForm: React.FC<ExclusionsFormProps> = ({
  isOpen,
  exclusion,
  onUpdated,
  onClose,
}) => {
  const api = useErpApi();
  const [productOrCategoryId, setProductOrCategoryId] = useState('');
  const [nameAr, setNameAr] = useState('');
  const [reasonAr, setReasonAr] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [errorAr, setErrorAr] = useState<string | null>(null);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      setProductOrCategoryId(exclusion?.productOrCategoryId ?? '');
      setNameAr(exclusion?.nameAr ?? '');
      setReasonAr(exclusion?.reasonAr ?? '');
      setIsActive(exclusion?.isActive ?? true);
      setErrorAr(null);
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, exclusion]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateExclusionInput({
      productOrCategoryId,
      nameAr,
      reasonAr,
      isActive,
    });
    if (!validation.valid) {
      setErrorAr(validation.errorAr ?? 'تحقق من بيانات الاستثناء.');
      return;
    }
    await api.updateWarrantyExclusion(exclusion?.id ?? null, {
      productOrCategoryId: productOrCategoryId.trim(),
      nameAr: nameAr.trim(),
      reasonAr: reasonAr.trim(),
      isActive,
    });
    const listRes = await api.listWarrantyExclusions();
    onUpdated(listRes.data);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="exclusions-form-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
    >
      <div className="w-full max-w-lg rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="exclusions-form-title" className="text-base font-bold text-[#0F172A]">
              {exclusion ? 'تعديل استثناء ضمان' : 'إضافة استثناء ضمان'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق نافذة الاستثناءات"
            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-[#64748B] hover:bg-[#F8FAFC]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-4">
          <div>
            <label htmlFor="exclusions-form-id" className="block text-xs font-bold text-[#0F172A]">
              المعرّف أو الفئة *
            </label>
            <input
              id="exclusions-form-id"
              type="text"
              value={productOrCategoryId}
              onChange={(e) => setProductOrCategoryId(e.target.value)}
              className="min-h-[44px] w-full rounded-lg border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A]"
            />
          </div>
          <div>
            <label htmlFor="exclusions-form-name" className="block text-xs font-bold text-[#0F172A]">
              الاسم *
            </label>
            <input
              id="exclusions-form-name"
              type="text"
              value={nameAr}
              onChange={(e) => setNameAr(e.target.value)}
              className="min-h-[44px] w-full rounded-lg border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A]"
            />
          </div>
          <div>
            <label htmlFor="exclusions-form-reason" className="block text-xs font-bold text-[#0F172A]">
              السبب *
            </label>
            <textarea
              id="exclusions-form-reason"
              value={reasonAr}
              onChange={(e) => setReasonAr(e.target.value)}
              rows={2}
              className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0F172A]"
            />
          </div>
          <label className="flex min-h-[44px] items-center gap-2 text-sm font-semibold text-[#0F172A]">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
            />
            الاستثناء مفعّل
          </label>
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
              حفظ الاستثناء
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
