import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { useErpApi } from '../../../services/api/ApiClientContext';
import { isErpApiError } from '../../../services/api/errors';
import { idempotencyStore } from '../../../services/resilience/IdempotencyStore';
import { useAuth } from '../../auth/AuthProvider';
import type { RepairOrderDto } from '../../../services/api/types';
import {
  validateCreateRepairInput,
} from '../warrantyHelpers';

export interface CreateRepairDrawerProps {
  isOpen: boolean;
  onCreated: (repair: RepairOrderDto) => void;
  onClose: () => void;
}

const CREATE_REPAIR_OP_ID = 'warranty.repairCreate';

export const CreateRepairDrawer: React.FC<CreateRepairDrawerProps> = ({
  isOpen,
  onCreated,
  onClose,
}) => {
  const api = useErpApi();
  const { notifyApiError } = useAuth();

  const [serial, setSerial] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [complaintAr, setComplaintAr] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorAr, setErrorAr] = useState<string | null>(null);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      setSerial('');
      setCustomerPhone('');
      setComplaintAr('');
      setErrorAr(null);
    }
    wasOpenRef.current = isOpen;
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    const validation = validateCreateRepairInput({ serial, customerPhone, complaintAr });
    if (!validation.valid) {
      setErrorAr(validation.errorAr ?? 'تحقق من بيانات الأمر.');
      return;
    }
    setIsSubmitting(true);
    setErrorAr(null);

    const payloadWithoutKey = {
      serial: serial.trim(),
      customerPhone: customerPhone.trim(),
      complaintAr: complaintAr.trim(),
    };
    const idempotencyKey = idempotencyStore.getOrCreateKey(
      CREATE_REPAIR_OP_ID,
      payloadWithoutKey,
      'إنشاء أمر صيانة',
    );
    idempotencyStore.markInFlight(CREATE_REPAIR_OP_ID);

    try {
      const res = await api.createRepairOrder({
        ...payloadWithoutKey,
        idempotencyKey,
      });
      idempotencyStore.markResolved(CREATE_REPAIR_OP_ID);
      onCreated(res.data);
      onClose();
    } catch (err) {
      if (notifyApiError(err)) {
        idempotencyStore.markResolved(CREATE_REPAIR_OP_ID);
        return;
      }
      if (
        (isErpApiError(err) && (err.isTimeoutOrNetwork || err.code === 'UNKNOWN')) ||
        !isErpApiError(err)
      ) {
        idempotencyStore.markUnknownOutcome(CREATE_REPAIR_OP_ID, 'إنشاء أمر صيانة');
        onClose();
        return;
      }
      idempotencyStore.markResolved(CREATE_REPAIR_OP_ID);
      setErrorAr(err.messageAr ?? 'تعذر إنشاء أمر الصيانة.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-repair-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
    >
      <div className="w-full max-w-lg rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#0F766E]/10 text-[#0F766E]">
              <X className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 id="create-repair-title" className="text-base font-bold text-[#0F172A]">
                إنشاء أمر صيانة
              </h2>
              <p className="mt-0.5 text-xs text-[#64748B]">سيريال خارج الضمان أو مرتجع</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق نافذة إنشاء أمر الصيانة"
            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-[#64748B] hover:bg-[#F8FAFC]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label htmlFor="create-repair-serial" className="block text-xs font-bold text-[#0F172A]">
              السيريال *
            </label>
            <input
              id="create-repair-serial"
              type="text"
              value={serial}
              onChange={(e) => setSerial(e.target.value)}
              className="min-h-[44px] w-full rounded-lg border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A]"
            />
          </div>
          <div>
            <label htmlFor="create-repair-phone" className="block text-xs font-bold text-[#0F172A]">
              رقم هاتف العميل *
            </label>
            <input
              id="create-repair-phone"
              type="tel"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              className="min-h-[44px] w-full rounded-lg border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A]"
            />
          </div>
          <div>
            <label htmlFor="create-repair-complaint" className="block text-xs font-bold text-[#0F172A]">
              وصف الشكوى *
            </label>
            <textarea
              id="create-repair-complaint"
              value={complaintAr}
              onChange={(e) => setComplaintAr(e.target.value)}
              rows={2}
              className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0F172A]"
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
            <button
              type="submit"
              disabled={isSubmitting}
              className="min-h-[44px] rounded-lg bg-[#0F766E] px-5 py-2 text-sm font-bold text-white hover:bg-[#115E59] disabled:opacity-50"
            >
              إنشاء أمر صيانة
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
