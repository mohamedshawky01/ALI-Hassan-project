import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
import { MoneyDisplay } from '../../components/MoneyDisplay';
import { useErpApi } from '../../services/api/ApiClientContext';
import { idempotencyStore } from '../../services/resilience/IdempotencyStore';
import type { EtaStatus, EtaSubmissionRowDto } from '../../services/api/types';
import { PermissionGate } from '../auth/PermissionGate';
import { etaRequiredActionMessage } from '../warranty/warrantyHelpers';

const ETA_RETRY_OP_ID = 'eta.retry';

const ETA_STATUS_OPTIONS: Array<{ value: EtaStatus | ''; labelAr: string }> = [
  { value: '', labelAr: 'الكل' },
  { value: 'PENDING', labelAr: 'قيد الإرسال' },
  { value: 'SENT', labelAr: 'مرسل' },
  { value: 'VALID', labelAr: 'صالح' },
  { value: 'REJECTED', labelAr: 'مرفوض' },
  { value: 'NOT_APPLICABLE', labelAr: 'غير مطلوب' },
];

export const EtaConsolePage: React.FC = () => {
  const api = useErpApi();
  const [submissions, setSubmissions] = useState<EtaSubmissionRowDto[]>([]);
  const [statusFilter, setStatusFilter] = useState<'' | EtaStatus>('');

  const load = useCallback(async () => {
    const res = await api.listEtaSubmissions({ status: statusFilter || undefined });
    if (res.data) setSubmissions(res.data);
  }, [api, statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleRetry = async (row: EtaSubmissionRowDto) => {
    const idempotencyKey = idempotencyStore.getOrCreateKey(
      ETA_RETRY_OP_ID,
      { documentType: row.documentType, documentId: row.documentId },
      'إعادة إرسال فاتورة إلكترونية',
    );
    idempotencyStore.markInFlight(ETA_RETRY_OP_ID);
    try {
      await api.retryEtaSubmission(row.documentType, row.documentId, idempotencyKey);
      idempotencyStore.markResolved(ETA_RETRY_OP_ID);
      await load();
    } catch {
      idempotencyStore.markUnknownOutcome(ETA_RETRY_OP_ID, 'إعادة إرسال فاتورة إلكترونية');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-lg font-bold text-[#0F172A]">الفاتورة الإلكترونية (ETA)</h1>
        <label className="text-xs font-bold text-[#64748B]">
          الحالة
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as '' | EtaStatus)}
            className="min-h-[44px] rounded-lg border border-[#E2E8F0] bg-white px-2 text-sm text-[#0F172A]"
          >
            {ETA_STATUS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.labelAr}
              </option>
            ))}
          </select>
        </label>
      </div>

      <section aria-label="سجل الإرسال للفاتورة الإلكترونية" className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white">
        <div className="border-b border-[#E2E8F0] px-4 py-3">
          <h2 className="text-sm font-bold text-[#0F172A]">سجل الإرسال</h2>
        </div>
        {submissions.length === 0 && (
          <div className="px-4 py-6 text-xs text-[#64748B]">لا توجد إرسالات في سجل الفاتورة الإلكترونية.</div>
        )}
        {submissions.map((row) => (
          <div key={`${row.documentType}-${row.documentId}`} className="border-t border-[#E2E8F0] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm">
                <span className="font-bold text-[#0F172A]">{row.documentNumber}</span>
                <span className="text-[#64748B]"> · {row.documentType}</span>
                {row.customerNameAr && <div className="text-[#0F172A]">{row.customerNameAr}</div>}
              </div>
              <div className="text-sm">
                <MoneyDisplay amount={row.amountEgp} />
              </div>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
              <span
                className={`rounded-full px-2 py-1 font-bold ${
                  row.eta.status === 'REJECTED'
                    ? 'bg-[#DC2626]/10 text-[#DC2626]'
                    : row.eta.status === 'SENT' || row.eta.status === 'VALID'
                      ? 'bg-[#0F766E]/10 text-[#0F766E]'
                      : 'bg-[#E2E8F0] text-[#64748B]'
                }`}
              >
                {row.eta.status}
              </span>
              {row.eta.status === 'REJECTED' && (
                <span className="text-[#DC2626]">{row.eta.errorMessageAr ?? 'تم رفض الإرسال.'}</span>
              )}
              {row.eta.requiredAction && row.eta.requiredAction !== 'NONE' && (
                <span className="text-[#64748B]">{etaRequiredActionMessage(row.eta)}</span>
              )}
            </div>
            {row.eta.status === 'REJECTED' && (
              <div className="mt-2 rounded-lg border border-[#DC2626]/30 bg-[#DC2626]/5 px-3 py-2 text-xs text-[#DC2626]">
                {etaRequiredActionMessage(row.eta)}
              </div>
            )}
            <div className="mt-2">
              <Link
                to={`/eta/${row.documentType}/${row.documentId}`}
                className="text-sm font-bold text-[#0F766E] underline"
              >
                تفاصيل المستند
              </Link>
            </div>
            <div className="mt-2">
              <PermissionGate permission="eta.retry" mode="hide">
                <button
                  type="button"
                  onClick={() => void handleRetry(row)}
                  className="min-h-[44px] rounded-lg bg-[#0F172A] px-4 py-2 text-sm font-bold text-white"
                >
                  إعادة الإرسال
                </button>
              </PermissionGate>
            </div>
          </div>
        ))}
      </section>

      <button
        type="button"
        onClick={() => void load()}
        className="flex min-h-[44px] items-center gap-2 rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-sm font-bold text-[#0F172A]"
      >
        <RefreshCw className="h-4 w-4" aria-hidden="true" />
        تحديث القائمة
      </button>
    </div>
  );
};
