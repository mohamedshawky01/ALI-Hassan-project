import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
import { useErpApi } from '../../services/api/ApiClientContext';
import { idempotencyStore } from '../../services/resilience/IdempotencyStore';
import type { EtaSubmissionRowDto } from '../../services/api/types';
import { PermissionGate } from '../auth/PermissionGate';
import { etaRequiredActionMessage } from '../warranty/warrantyHelpers';

const ETA_RETRY_OP_ID = 'eta.retry';

const SOURCE_ROUTE: Record<EtaSubmissionRowDto['documentType'], string> = {
  CASH_SALE: '/cash-sale',
  ORDER: '/orders',
  REPAIR: '/warranty',
  CREDIT_NOTE: '/eta',
};

export const EtaDocumentDetailPage: React.FC = () => {
  const { docType, id } = useParams<{ docType: string; id: string }>();
  const api = useErpApi();
  const [row, setRow] = useState<EtaSubmissionRowDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorAr, setErrorAr] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!docType || !id) return;
    try {
      const res = await api.listEtaSubmissions({
        documentType: docType as EtaSubmissionRowDto['documentType'],
      });
      if (res.data) {
        setRow(res.data.find((r) => r.documentId === id) ?? null);
        setErrorAr(null);
      }
    } catch (err) {
      setRow(null);
      setErrorAr(err instanceof Error ? err.message : 'تعذر تحميل تفاصيل مستند ETA.');
    } finally {
      setLoading(false);
    }
  }, [api, docType, id]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleRetry = async () => {
    if (!row) return;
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

  if (loading) {
    return (
      <div className="text-sm font-semibold text-[#64748B]">جارٍ تحميل مستند ETA...</div>
    );
  }

  if (errorAr) {
    return (
      <div className="rounded-lg border border-[#DC2626]/30 bg-[#DC2626]/5 px-4 py-3 text-sm font-semibold text-[#DC2626]">
        {errorAr}
      </div>
    );
  }

  if (!row) {
    return (
      <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 text-sm text-[#64748B]">
        مستند ETA غير موجود.
      </div>
    );
  }

  const eta = row.eta;
  const requiredAction = eta.requiredAction ?? 'NONE';
  const guidance =
    requiredAction === 'RETRY' || requiredAction === 'FIX_DATA' || requiredAction === 'CANCEL_AND_REISSUE'
      ? requiredAction
      : undefined;

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-lg font-bold text-[#0F172A]">
          مستند ETA <span className="text-[#64748B]">{row.documentNumber}</span>
        </h1>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="font-bold text-[#0F172A]">{row.documentType}</span>
          <span className="rounded-full bg-[#0F766E]/10 px-2 py-1 text-xs font-bold text-[#0F766E]">
            {eta.status}
          </span>
          {eta.status === 'REJECTED' && (
            <span className="rounded-full bg-[#DC2626]/10 px-2 py-1 text-xs font-bold text-[#DC2626]">
              مرفوض
            </span>
          )}
        </div>
      </div>

      <section aria-label="تفاصيل مستند ETA" className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white">
        <div className="border-b border-[#E2E8F0] px-4 py-3">
          <h2 className="text-sm font-bold text-[#0F172A]">تفاصيل المستند</h2>
        </div>
        <div className="space-y-1 p-4 text-sm">
          <div>نوع المستند: {eta.documentKind}</div>
          <div>الحالة: {eta.status}</div>
          <div>معرف التسليم: {eta.etaUuid ?? '—'}</div>
          <div>معرف الإرسال: {eta.submissionId ?? '—'}</div>
          <div>آخر تحديث: {eta.lastUpdatedAt ?? '—'}</div>
          {eta.portalUrl ? (
            <div>
              رابط البوابة:{' '}
              <a
                href={eta.portalUrl}
                className="font-bold text-[#0F766E] underline"
                target="_blank"
                rel="noreferrer"
              >
                {eta.portalUrl}
              </a>
            </div>
          ) : null}
        </div>
      </section>

      {eta.status === 'REJECTED' && (
        <div
          role="alert"
          className="rounded-lg border border-[#DC2626]/30 bg-[#DC2626]/5 px-3 py-2 text-sm font-semibold text-[#DC2626]"
        >
          {eta.errorMessageAr ?? 'تم رفض الإرسال.'}
        </div>
      )}

      {guidance === 'RETRY' && (
        <PermissionGate permission="eta.retry" mode="hide">
          <button
            type="button"
            onClick={() => void handleRetry()}
            className="flex min-h-[44px] items-center gap-2 rounded-lg bg-[#0F172A] px-4 py-2 text-sm font-bold text-white"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            إعادة الإرسال
          </button>
        </PermissionGate>
      )}

      {guidance === 'FIX_DATA' && (
        <div className="rounded-lg border border-[#0F766E]/30 bg-[#0F766E]/5 px-4 py-3 text-sm">
          <div className="font-bold text-[#0F172A]">{etaRequiredActionMessage(eta)}</div>
          <div className="mt-1 text-xs text-[#64748B]">
            <Link to={SOURCE_ROUTE[row.documentType]} className="font-bold text-[#0F766E] underline">
              المستند الأصلي
            </Link>
          </div>
        </div>
      )}

      {guidance === 'CANCEL_AND_REISSUE' && (
        <div className="rounded-lg border border-[#0F766E]/30 bg-[#0F766E]/5 px-4 py-3 text-sm">
          <div className="font-bold text-[#0F172A]">{etaRequiredActionMessage(eta)}</div>
          <div className="mt-1 text-xs text-[#64748B]">الإجراء التالي يجب أن يقوم به المستخدم؛ لا يتم تنفيذ أي إجراء تلقائي.</div>
        </div>
      )}

      {requiredAction === 'NONE' && (
        <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 text-sm text-[#64748B]">
          لا حاجة لإجراء إضافي.
        </div>
      )}
    </div>
  );
};
