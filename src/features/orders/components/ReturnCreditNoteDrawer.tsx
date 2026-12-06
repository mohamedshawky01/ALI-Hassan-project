import React, { useEffect, useState } from 'react';
import { useErpApi } from '../../../services/api/ApiClientContext';
import { idempotencyStore } from '../../../services/resilience/IdempotencyStore';
import { useAuth } from '../../auth/AuthProvider';
import { MoneyDisplay } from '../../../components/MoneyDisplay';
import type {
  CreateReturnPayload,
  PaymentMethod,
  ReversalAction,
  ReversalOptionsDto,
  ReturnedUnitDisposition,
  ReturnPreviewDto,
  ReturnPreviewPayload,
  ReversibleDocumentType,
} from '../../../services/api/types';

const ACTION_LABELS_AR: Record<ReversalAction, string> = {
  CANCEL_BEFORE_DELIVERY: 'إلغاء قبل التسليم',
  RETURN_AND_CREDIT_NOTE: 'إرجاع وعمل إشعار دائن',
  CANCEL_AND_REISSUE: 'إلغاء وإعادة إصدار مستند',
  WARRANTY_REPLACEMENT: 'استبدال بجزء جديد',
};

const REASON_CODE_OPTIONS: Array<{ value: ReturnPreviewPayload['reasonCode']; labelAr: string }> = [
  { value: 'CUSTOMER_CHANGED_MIND', labelAr: 'تغيير العلاقة مع العميل' },
  { value: 'DEFECT', labelAr: 'عيب' },
  { value: 'WRONG_ITEM', labelAr: 'خطأ في العنصر' },
  { value: 'OTHER', labelAr: 'سبب آخر' },
];

const DISPOSITION_OPTIONS: Array<{ value: ReturnedUnitDisposition; labelAr: string }> = [
  { value: 'RESTOCK_SHOWROOM', labelAr: 'إعادة تجميع في المعرض' },
  { value: 'WORKSHOP_INSPECTION', labelAr: 'فحص في الورشة' },
  { value: 'QUARANTINE', labelAr: 'قيد الحجر' },
  { value: 'SCRAP', labelAr: 'تخلص' },
];

export interface ReturnCreditNoteDrawerProps {
  isOpen: boolean;
  documentType: ReversibleDocumentType;
  documentId: string;
  documentNumber?: string;
  onClose: () => void;
}

export const ReturnCreditNoteDrawer: React.FC<ReturnCreditNoteDrawerProps> = ({
  isOpen,
  documentType,
  documentId,
  documentNumber,
  onClose,
}) => {
  const api = useErpApi();
  const { notifyApiError } = useAuth();

  const [options, setOptions] = useState<ReversalOptionsDto | null>(null);
  const [optionsErrorAr, setOptionsErrorAr] = useState<string | null>(null);
  const [action, setAction] = useState<ReversalAction | ''>('');
  const [replacementSerial, setReplacementSerial] = useState('');
  const [serialsText, setSerialsText] = useState('');
  const [reasonCode, setReasonCode] = useState<ReturnPreviewPayload['reasonCode']>('CUSTOMER_CHANGED_MIND');
  const [disposition, setDisposition] = useState<ReturnedUnitDisposition>('RESTOCK_SHOWROOM');
  const [noteAr, setNoteAr] = useState('');
  const [preview, setPreview] = useState<ReturnPreviewDto | null>(null);
  const [refundMethod, setRefundMethod] = useState<PaymentMethod | undefined>(undefined);
  const [approvalToken, setApprovalToken] = useState('');
  const [errorAr, setErrorAr] = useState<string | null>(null);
  const [resultNote, setResultNote] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setOptions(null);
    setPreview(null);
    setAction('');
    setReplacementSerial('');
    setApprovalToken('');
    setErrorAr(null);
    setResultNote(null);
    void (async () => {
      try {
        const res = await api.getReversalOptions(documentType, documentId);
        if (cancelled) return;
        if (res.data) {
          setOptions(res.data);
          setAction(res.data.allowedActions[0] ?? '');
        }
      } catch (err) {
        if (!cancelled) {
          setOptionsErrorAr(err instanceof Error ? err.message : 'تعذر تحميل خيارات الإرجاع.');
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isOpen, api, documentType, documentId]);

  if (!isOpen) return null;

  const serials = serialsText
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  const handleShowPreview = async () => {
    setErrorAr(null);
    if (!options || !action) {
      setErrorAr('اختر إجراء الإرجاع/اللغاء.');
      return;
    }
    try {
      const previewRes = await api.previewReturn({
        documentType,
        documentId,
        action,
        serials,
        reasonCode,
        noteAr: noteAr.trim() || undefined,
      });
      setPreview(previewRes.data);
      if (previewRes.data) {
        setRefundMethod((previewRes.data.refundMethodOptions[0] ?? 'CASH'));
      }
    } catch (err) {
      setErrorAr(err instanceof Error ? err.message : 'تعذر عرض تفاصيل الإرجاع.');
    }
  };

  const handleSubmit = async () => {
    if (!options || !action || !preview) {
      setErrorAr('عرض التفاصيل أولاً.');
      return;
    }
    if (action === 'WARRANTY_REPLACEMENT' && !replacementSerial.trim()) {
      setErrorAr('أدخل السيريال المستبدل بجزء جديد.');
      return;
    }
    if (preview.requiresApproval && !approvalToken.trim()) {
      setErrorAr('هذا الإجراء يتطلب موافقة — أدخل رمز الموافقة.');
      return;
    }
    const payloadWithoutKey: Omit<CreateReturnPayload, 'idempotencyKey'> = {
      documentType,
      documentId,
      action,
      serials,
      reasonCode,
      disposition,
      noteAr: noteAr.trim() || undefined,
      ...(action === 'RETURN_AND_CREDIT_NOTE' ? { refundMethod } : {}),
      ...(action === 'WARRANTY_REPLACEMENT' ? { replacementSerial: replacementSerial.trim() } : {}),
      ...(preview.requiresApproval ? { approvalToken: approvalToken.trim() } : {}),
    };
    const idempotencyKey = idempotencyStore.getOrCreateKey(
      'orders.returnCreate',
      payloadWithoutKey,
      'إنشاء إرجاع/إلغاء مستند',
    );
    idempotencyStore.markInFlight('orders.returnCreate');
    try {
      const res = await api.createReturn({ ...payloadWithoutKey, idempotencyKey });
      idempotencyStore.markResolved('orders.returnCreate');
      setResultNote(
        res.data.creditNoteNumber
          ? `تم إنشاء ${res.data.creditNoteNumber} (${res.data.returnId}).`
          : `تم إنشاء ${res.data.returnId}.`,
      );
    } catch (err) {
      if (notifyApiError(err)) {
        idempotencyStore.markResolved('orders.returnCreate');
        return;
      }
      idempotencyStore.markUnknownOutcome('orders.returnCreate', 'إنشاء إرجاع/إلغاء');
      onClose();
    }
  };

  if (optionsErrorAr) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
        <div className="w-full max-w-md rounded-xl border border-[#E2E8F0] bg-white p-6">
          <p className="text-sm font-semibold text-[#DC2626]">{optionsErrorAr}</p>
          <button
            type="button"
            onClick={onClose}
            className="mt-4 min-h-[44px] rounded-lg bg-[#0F766E] px-4 py-2 text-sm font-bold text-white"
          >
            إغلاق
          </button>
        </div>
      </div>
    );
  }

  if (!options) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
        <div className="w-full max-w-md rounded-xl border border-[#E2E8F0] bg-white p-6 text-sm text-[#64748B]">
          جارٍ تحميل خيارات الإرجاع...
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="w-full max-w-lg rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#0F172A]">
              إلغاء / مرتجع — {documentNumber ?? documentId}
            </h2>
            <p className="mt-0.5 text-xs text-[#64748B]">الإجراء المطلوب حسب خيارات المستند</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق نافذة الإرجاع"
            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-[#64748B] hover:bg-[#F8FAFC]"
          >
            ✕
          </button>
        </div>

        <div className="mt-4 space-y-4">
          {options.blockedReasonAr && (
            <div className="rounded-lg border border-[#DC2626]/30 bg-[#DC2626]/5 px-3 py-2 text-xs font-semibold text-[#DC2626]">
              {options.blockedReasonAr}
            </div>
          )}
          <div className="space-y-1.5">
            <div className="text-xs font-bold text-[#0F172A]">الإجراء</div>
            {options.allowedActions.map((a) => (
              <button
                key={a}
                type="button"
                aria-pressed={action === a}
                onClick={() => setAction(a)}
                className={`min-h-[44px] w-full rounded-lg border px-3 text-sm font-semibold ${
                  action === a
                    ? 'border-[#0F766E] bg-[#0F766E] text-white'
                    : 'border-[#E2E8F0] bg-white text-[#0F172A]'
                }`}
              >
                {ACTION_LABELS_AR[a]}
              </button>
            ))}
          </div>

          <div>
            <label htmlFor="return-serials" className="block text-xs font-bold text-[#0F172A]">
              رموز السيريالات المرتبطة (مفصّلة بفاصلة)
            </label>
            <input
              id="return-serials"
              type="text"
              value={serialsText}
              onChange={(e) => setSerialsText(e.target.value)}
              className="min-h-[44px] w-full rounded-lg border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A]"
            />
          </div>

          {action === 'WARRANTY_REPLACEMENT' && (
            <div>
              <label htmlFor="return-replacement-serial" className="block text-xs font-bold text-[#0F172A]">
                السيريال المستبدل بجزء جديد *
              </label>
              <input
                id="return-replacement-serial"
                type="text"
                value={replacementSerial}
                onChange={(e) => setReplacementSerial(e.target.value)}
                className="min-h-[44px] w-full rounded-lg border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A]"
              />
            </div>
          )}

          <div>
            <label htmlFor="return-reason" className="block text-xs font-bold text-[#0F172A]">
              سبب الإرجاع
            </label>
            <select
              id="return-reason"
              value={reasonCode}
              onChange={(e) => setReasonCode(e.target.value as ReturnPreviewPayload['reasonCode'])}
              className="min-h-[44px] w-full rounded-lg border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A]"
            >
              {REASON_CODE_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.labelAr}
                </option>
              ))}
            </select>
          </div>

          {action === 'RETURN_AND_CREDIT_NOTE' && (
            <div>
              <label htmlFor="return-disposition" className="block text-xs font-bold text-[#0F172A]">
                طريقة إعادة توزيع الوحدات
              </label>
              <select
                id="return-disposition"
                value={disposition}
                onChange={(e) => setDisposition(e.target.value as ReturnedUnitDisposition)}
                className="min-h-[44px] w-full rounded-lg border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A]"
              >
                {DISPOSITION_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.labelAr}
                  </option>
                ))}
              </select>
            </div>
          )}

          {preview && action === 'RETURN_AND_CREDIT_NOTE' && (
            <div>
              <label htmlFor="return-refund-method" className="block text-xs font-bold text-[#0F172A]">
                طريقة الاسترداد
              </label>
              <select
                id="return-refund-method"
                value={refundMethod}
                onChange={(e) => setRefundMethod(e.target.value as PaymentMethod)}
                className="min-h-[44px] w-full rounded-lg border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A]"
              >
                {(preview.refundMethodOptions ?? ['CASH']).map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label htmlFor="return-note" className="block text-xs font-bold text-[#0F172A]">
              ملاحظة (اختياري)
            </label>
            <textarea
              id="return-note"
              value={noteAr}
              onChange={(e) => setNoteAr(e.target.value)}
              rows={2}
              className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0F172A]"
            />
          </div>

          {preview ? (
            <div className="rounded-lg border border-[#0F766E]/30 bg-[#0F766E]/5 p-4 text-xs">
              <div>مجموع الائتمان (شامل الضريبة): <MoneyDisplay amount={preview.creditTotalInclVatEgp} /></div>
              <div>{preview.etaImpactAr}</div>
            </div>
          ) : null}

          {preview && preview.requiresApproval && (
            <div>
              <label htmlFor="return-approval-token" className="block text-xs font-bold text-[#0F172A]">
                رمز الموافقة *
              </label>
              <input
                id="return-approval-token"
                type="text"
                value={approvalToken}
                onChange={(e) => setApprovalToken(e.target.value)}
                className="min-h-[44px] w-full rounded-lg border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A]"
              />
            </div>
          )}

          {errorAr && (
            <div className="rounded-lg border border-[#DC2626]/30 bg-[#DC2626]/5 px-3 py-2 text-xs font-semibold text-[#DC2626]">
              {errorAr}
            </div>
          )}
          {resultNote && <div className="rounded-lg border border-[#0F766E]/30 bg-[#0F766E]/5 px-3 py-2 text-xs font-semibold text-[#0F766E]">{resultNote}</div>}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-lg border border-[#E2E8F0] bg-white px-5 py-2 text-sm font-bold text-[#0F172A]"
            >
              إلغاء
            </button>
            {!preview ? (
              <button
                type="button"
                onClick={() => void handleShowPreview()}
                className="min-h-[44px] rounded-lg border border-[#0F172A] bg-white px-5 py-2 text-sm font-bold text-[#0F172A]"
              >
                عرض تفاصيل الإرجاع
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleSubmit()}
                className="min-h-[44px] rounded-lg bg-[#0F766E] px-5 py-2 text-sm font-bold text-white hover:bg-[#115E59]"
              >
                إرسال المستند
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
