import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, RefreshCw } from 'lucide-react';
import { useErpApi } from '../services/api/ApiClientContext';
import { idempotencyStore, type IdempotencyRecord } from '../services/resilience/IdempotencyStore';
import type { OperationStatusDto } from '../services/api/types';
import { LtrText } from './LtrText';

export interface OperationRecoveryBannerProps {
  onRecovered?: (status?: OperationStatusDto) => void;
}

export const OperationRecoveryBanner: React.FC<OperationRecoveryBannerProps> = ({
  onRecovered,
}) => {
  const api = useErpApi();
  const [unresolved, setUnresolved] = useState<IdempotencyRecord[]>(() =>
    idempotencyStore.getUnresolvedOperations(),
  );
  const [checkingKey, setCheckingKey] = useState<string | null>(null);
  const [resolvedNoticeAr, setResolvedNoticeAr] = useState<string | null>(null);

  useEffect(() => {
    void idempotencyStore.hydrateFromMirror();
    return idempotencyStore.subscribe(() => {
      setUnresolved(idempotencyStore.getUnresolvedOperations());
    });
  }, []);

  const checkOperation = useCallback(
    async (record: IdempotencyRecord) => {
      setCheckingKey(record.idempotencyKey);
      try {
        const res = await api.getOperationStatus(record.idempotencyKey);
        if (res.data.state === 'SUCCEEDED') {
          idempotencyStore.markResolved(record.operationId);
          setResolvedNoticeAr(`تم التحقق: العملية "${record.labelAr}" نُفذت بنجاح على الخادم.`);
          onRecovered?.(res.data);
        } else if (res.data.state === 'FAILED' || res.data.state === 'NOT_FOUND') {
          idempotencyStore.markResolved(record.operationId);
          setResolvedNoticeAr(
            res.data.errorMessageAr ??
              `تم التحقق: العملية "${record.labelAr}" لم تُسجل على الخادم ويمكن إعادة المحاولة بأمان.`,
          );
          onRecovered?.(res.data);
        }
      } catch {
        // Keep in UNKNOWN_OUTCOME until network recovers
      } finally {
        setCheckingKey(null);
      }
    },
    [api, onRecovered],
  );

  // Automatic exponential backoff polling while unresolved operations exist
  useEffect(() => {
    if (unresolved.length === 0) return;
    let attempt = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let cancelled = false;

    const schedule = () => {
      const delayMs = Math.min(15000, 2500 * Math.pow(2, attempt));
      timer = setTimeout(async () => {
        if (cancelled) return;
        const first = unresolved[0];
        if (first) {
          await checkOperation(first);
        }
        attempt += 1;
        if (!cancelled && idempotencyStore.getUnresolvedOperations().length > 0) {
          schedule();
        }
      }, delayMs);
    };

    schedule();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [unresolved, checkOperation]);

  if (unresolved.length === 0 && !resolvedNoticeAr) {
    return null;
  }

  return (
    <div className="space-y-2">
      {resolvedNoticeAr && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-xl border border-[#059669]/30 bg-white px-4 py-3 text-sm text-[#059669]"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="font-semibold text-[#0F172A]">{resolvedNoticeAr}</span>
          </div>
          <button
            type="button"
            onClick={() => setResolvedNoticeAr(null)}
            className="min-h-[36px] px-2 text-xs font-semibold text-[#64748B] hover:text-[#0F172A]"
          >
            إغلاق
          </button>
        </div>
      )}

      {unresolved.map((record) => (
        <div
          key={record.idempotencyKey}
          role="alert"
          className="flex flex-col gap-3 rounded-xl border border-[#D97706]/50 bg-white p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#D97706]/10 text-[#D97706]">
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#0F172A]">نتيجة العملية غير مؤكدة</h3>
              <p className="mt-0.5 text-sm text-[#64748B]">
                {record.labelAr} · مرجع الطلب: <LtrText>{record.idempotencyKey.slice(0, 18)}</LtrText>
              </p>
              <p className="mt-1 text-xs text-[#D97706]">
                لا تعِد إرسال العملية يدوياً لتفادي التكرار؛ يتم التحقق من حالة التنفيذ تلقائياً.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={checkingKey === record.idempotencyKey}
            onClick={() => void checkOperation(record)}
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-lg bg-[#D97706] px-4 py-2 text-sm font-semibold text-white hover:bg-[#B45309] disabled:opacity-60"
          >
            <RefreshCw
              className={`h-4 w-4 ${checkingKey === record.idempotencyKey ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>تحقق من حالة العملية</span>
          </button>
        </div>
      ))}
    </div>
  );
};
