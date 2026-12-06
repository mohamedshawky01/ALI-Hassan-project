import React, { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { useErpApi } from '../../../services/api/ApiClientContext';
import { isErpApiError } from '../../../services/api/errors';
import type { WarrantyCheckDto } from '../../../services/api/types';
import {
  WARRANTY_STATUS_LABELS_AR,
  validateSerialCheckInput,
} from '../warrantyHelpers';

export const SerialCheckPanel: React.FC = () => {
  const api = useErpApi();
  const [serial, setSerial] = useState('');
  const [result, setResult] = useState<WarrantyCheckDto | null>(null);
  const [errorAr, setErrorAr] = useState<string | null>(null);

  const handleCheck = async (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateSerialCheckInput(serial);
    if (!validation.valid) {
      setErrorAr(validation.errorAr ?? 'تحقق من بيانات الفحص.');
      setResult(null);
      return;
    }
    setErrorAr(null);
    try {
      const res = await api.checkWarranty(serial.trim());
      setResult(res.data);
    } catch (err) {
      if (isErpApiError(err)) {
        setResult(null);
        setErrorAr(err.messageAr);
      } else {
        setErrorAr('تعذر تنفيذ فحص الضمان.');
      }
    }
  };

  return (
    <section
      aria-label="فحص سيريال الضمان"
      className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white"
    >
      <div className="flex items-center gap-2 border-b border-[#E2E8F0] px-4 py-3">
        <ShieldCheck className="h-4 w-4 text-[#0F766E]" aria-hidden="true" />
        <h2 className="text-sm font-bold text-[#0F172A]">فحص سيريال الضمان</h2>
      </div>
      <form
        onSubmit={(e) => void handleCheck(e)}
        className="space-y-3 p-4"
      >
        <div>
          <label htmlFor="serial-check-input" className="block text-xs font-bold text-[#0F172A]">
            رقم السيريال
          </label>
          <input
            id="serial-check-input"
            type="text"
            value={serial}
            onChange={(e) => setSerial(e.target.value)}
            placeholder="مثال: DF-150-2026-0412"
            className="min-h-[44px] w-full rounded-lg border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A]"
          />
        </div>
        <button
          type="submit"
          className="min-h-[44px] rounded-lg bg-[#0F766E] px-5 py-2 text-sm font-bold text-white hover:bg-[#115E59]"
        >
          فحص
        </button>
        {errorAr && (
          <div className="rounded-lg border border-[#DC2626]/30 bg-[#DC2626]/5 px-3 py-2 text-xs font-semibold text-[#DC2626]">
            {errorAr}
          </div>
        )}
      </form>

      {result && (
        <div className="border-t border-[#E2E8F0] p-4">
          <div className="grid gap-1.5 text-sm">
            <div>
              <span className="text-[#64748B]">الحالة: </span>
              <span className="font-semibold text-[#0F172A]">
                {result.found ? WARRANTY_STATUS_LABELS_AR[result.status] : 'غير موجود'}
              </span>
            </div>
            {result.found && (
              <>
                <div>
                  <span className="text-[#64748B]">المنتج: </span>
                  <span className="font-semibold text-[#0F172A]">{result.productNameAr}</span>
                </div>
                <div>
                  <span className="text-[#64748B]">صلاحية الضمان حتى: </span>
                  <span className="font-semibold text-[#0F172A]">
                    {result.warrantyExpiresAt ? new Date(result.warrantyExpiresAt).toLocaleDateString('ar-EG') : '—'}
                  </span>
                </div>
              </>
            )}
            <div>
              <span className="text-[#64748B]">الحكم: </span>
              <span className="font-semibold text-[#0F172A]">{result.verdictLabelAr}</span>
            </div>
          </div>
          {result.activeExclusions.length > 0 && (
            <div className="mt-3 space-y-1.5">
              <div className="text-xs font-bold text-[#64748B]">استثناءات الضمان النشطة</div>
              {result.activeExclusions.map((ex) => (
                <div key={ex.id} className="rounded-lg border border-[#E2E8F0] px-3 py-2 text-xs">
                  <div className="font-semibold text-[#0F172A]">{ex.nameAr}</div>
                  <div className="text-[#64748B]">{ex.reasonAr}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
