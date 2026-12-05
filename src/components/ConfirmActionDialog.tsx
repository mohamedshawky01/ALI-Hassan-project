import React, { useEffect, useState } from 'react';
import { AlertCircle, ShieldAlert, X } from 'lucide-react';
import { useAuth } from '../features/auth/AuthProvider';
import { isErpApiError } from '../services/api/errors';
import { idempotencyStore } from '../services/resilience/IdempotencyStore';

export interface ConfirmActionDialogProps<TResult = unknown> {
  isOpen: boolean;
  operationId: string;
  payloadForHash: unknown;
  titleAr: string;
  descriptionAr: string;
  confirmLabelAr: string;
  cancelLabelAr?: string;
  tone?: 'primary' | 'danger';
  summaryItems?: Array<{ labelAr: string; value: React.ReactNode }>;
  onConfirm: (idempotencyKey: string) => Promise<TResult>;
  onSuccess?: (result: TResult) => void;
  onClose: () => void;
}

export function ConfirmActionDialog<TResult = unknown>({
  isOpen,
  operationId,
  payloadForHash,
  titleAr,
  descriptionAr,
  confirmLabelAr,
  cancelLabelAr = 'إلغاء',
  tone = 'primary',
  summaryItems,
  onConfirm,
  onSuccess,
  onClose,
}: ConfirmActionDialogProps<TResult>) {
  const { notifyApiError } = useAuth();
  const [idempotencyKey, setIdempotencyKey] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorAr, setErrorAr] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      const key = idempotencyStore.getOrCreateKey(operationId, payloadForHash, titleAr);
      setIdempotencyKey(key);
      setErrorAr(null);
    }
  }, [isOpen, operationId, payloadForHash, titleAr]);

  if (!isOpen) {
    return null;
  }

  const handleConfirmClick = async () => {
    if (isSubmitting || !idempotencyKey) return;
    setIsSubmitting(true);
    setErrorAr(null);
    idempotencyStore.markInFlight(operationId);

    try {
      const result = await onConfirm(idempotencyKey);
      idempotencyStore.markResolved(operationId);
      onSuccess?.(result);
      onClose();
    } catch (err) {
      if (notifyApiError(err)) {
        // 401 reauth modal opens without losing operation key
        idempotencyStore.getOrCreateKey(operationId, payloadForHash, titleAr);
        setIsSubmitting(false);
        return;
      }

      if (isErpApiError(err) && (err.isTimeoutOrNetwork || err.code === 'UNKNOWN')) {
        idempotencyStore.markUnknownOutcome(operationId, titleAr);
        onClose();
      } else if (isErpApiError(err)) {
        setErrorAr(err.messageAr);
      } else {
        idempotencyStore.markUnknownOutcome(operationId, titleAr);
        onClose();
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const confirmBtnClass =
    tone === 'danger'
      ? 'bg-[#DC2626] hover:bg-[#B91C1C] text-white'
      : 'bg-[#0F766E] hover:bg-[#115E59] text-white';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
    >
      <div className="w-full max-w-lg rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${
                tone === 'danger'
                  ? 'bg-[#DC2626]/10 text-[#DC2626]'
                  : 'bg-[#0F766E]/10 text-[#0F766E]'
              }`}
            >
              <ShieldAlert className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 id="confirm-dialog-title" className="text-base font-bold text-[#0F172A]">
                {titleAr}
              </h2>
              <p className="mt-1 text-sm text-[#64748B]">{descriptionAr}</p>
            </div>
          </div>

          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="إغلاق النافذة"
            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {summaryItems && summaryItems.length > 0 && (
          <dl className="mt-4 divide-y divide-[#E2E8F0] rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-4">
            {summaryItems.map((item) => (
              <div key={item.labelAr} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                <dt className="text-[#64748B]">{item.labelAr}</dt>
                <dd className="font-semibold text-[#0F172A]">{item.value}</dd>
              </div>
            ))}
          </dl>
        )}

        {errorAr && (
          <div
            role="alert"
            className="mt-4 flex items-center gap-2 rounded-lg border border-[#DC2626]/30 bg-[#DC2626]/5 px-3 py-2.5 text-sm text-[#DC2626]"
          >
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{errorAr}</span>
          </div>
        )}

        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            className="min-h-[44px] rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-sm font-semibold text-[#0F172A] hover:bg-[#F8FAFC] disabled:opacity-50"
          >
            {cancelLabelAr}
          </button>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => void handleConfirmClick()}
            className={`min-h-[44px] rounded-lg px-5 py-2 text-sm font-semibold transition-colors disabled:opacity-60 ${confirmBtnClass}`}
          >
            {isSubmitting ? 'جارٍ التنفيذ...' : confirmLabelAr}
          </button>
        </div>
      </div>
    </div>
  );
}
