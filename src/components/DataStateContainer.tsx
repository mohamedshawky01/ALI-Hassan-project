import React, { useEffect, useState } from 'react';
import { AlertTriangle, Inbox, RefreshCw, WifiOff } from 'lucide-react';

export interface DataStateContainerProps {
  isLoading: boolean;
  error?: string | null;
  isEmpty?: boolean;
  emptyTitleAr?: string;
  emptySubtitleAr?: string;
  emptyAction?: React.ReactNode;
  onRetry?: () => void;
  skeletonCount?: number;
  children: React.ReactNode;
}

export const DataStateContainer: React.FC<DataStateContainerProps> = ({
  isLoading,
  error,
  isEmpty = false,
  emptyTitleAr = 'لا توجد بيانات متاحة حالياً',
  emptySubtitleAr = 'ستظهر السجلات هنا بمجرد إضافتها أو تحديثها.',
  emptyAction,
  onRetry,
  skeletonCount = 4,
  children,
}) => {
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  if (!isOnline && error) {
    return (
      <div
        role="alert"
        className="rounded-xl border border-[#D97706]/40 bg-white p-6 text-center"
      >
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-lg bg-[#D97706]/10 text-[#D97706]">
          <WifiOff className="h-5 w-5" aria-hidden="true" />
        </div>
        <h3 className="mt-3 text-base font-bold text-[#0F172A]">الاتصال بالإنترنت مقطوع</h3>
        <p className="mt-1 text-sm text-[#64748B]">
          تحقق من شبكة المعرض أو بيانات الهاتف ثم أعد المحاولة.
        </p>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#0F766E] px-4 py-2 text-sm font-semibold text-white hover:bg-[#115E59]"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>إعادة المحاولة</span>
          </button>
        )}
      </div>
    );
  }

  if (isLoading) {
    return (
      <div aria-busy="true" aria-label="جارٍ تحميل البيانات" className="space-y-3">
        {Array.from({ length: skeletonCount }).map((_, idx) => (
          <div
            key={idx}
            className="h-20 animate-pulse rounded-xl border border-[#E2E8F0] bg-white p-4"
          >
            <div className="h-4 w-1/3 rounded bg-slate-200" />
            <div className="mt-3 h-3 w-2/3 rounded bg-slate-100" />
          </div>
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div
        role="alert"
        className="rounded-xl border border-[#DC2626]/30 bg-white p-6"
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#DC2626]/10 text-[#DC2626]">
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#0F172A]">تعذر تحميل البيانات</h3>
              <p className="mt-0.5 text-sm text-[#DC2626]">{error}</p>
            </div>
          </div>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2 text-sm font-semibold text-[#0F172A] hover:border-[#0F766E] hover:text-[#0F766E]"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>إعادة المحاولة</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  if (isEmpty) {
    return (
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-8 text-center">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-lg bg-[#F8FAFC] text-[#64748B]">
          <Inbox className="h-5 w-5" aria-hidden="true" />
        </div>
        <h3 className="mt-3 text-base font-bold text-[#0F172A]">{emptyTitleAr}</h3>
        <p className="mt-1 text-sm text-[#64748B]">{emptySubtitleAr}</p>
        {emptyAction && <div className="mt-4">{emptyAction}</div>}
      </div>
    );
  }

  return <>{children}</>;
};
