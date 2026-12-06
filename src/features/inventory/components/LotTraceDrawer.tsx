import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Printer, RefreshCw } from 'lucide-react';
import { DataStateContainer } from '../../../components/DataStateContainer';
import { LtrText } from '../../../components/LtrText';
import { SlideOverDrawer } from '../../../components/SlideOverDrawer';
import { useErpApi } from '../../../services/api/ApiClientContext';
import { isErpApiError } from '../../../services/api/errors';
import type { LotTraceDto } from '../../../services/api/types';
import { formatDateTime } from '../../../utils/format';
import { STOCK_LOCATION_LABELS_AR, filterLotConsumedSerials } from '../inventoryHelpers';

export interface LotTraceDrawerProps {
  isOpen: boolean;
  lotNumber: string;
  onClose: () => void;
}

type LotFilter = 'ALL' | 'SHOWROOM' | 'SOLD';

const LOT_FILTERS: Array<{ value: LotFilter; labelAr: string }> = [
  { value: 'ALL', labelAr: 'كل الوحدات' },
  { value: 'SHOWROOM', labelAr: 'ما زالت بالمعرض' },
  { value: 'SOLD', labelAr: 'تم بيعها' },
];

export const LotTraceDrawer: React.FC<LotTraceDrawerProps> = ({
  isOpen,
  lotNumber,
  onClose,
}) => {
  const api = useErpApi();
  const [trace, setTrace] = useState<LotTraceDto | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorAr, setErrorAr] = useState<string | null>(null);
  const [filter, setFilter] = useState<LotFilter>('ALL');

  const load = useCallback(async () => {
    if (!isOpen || !lotNumber) return;
    setIsLoading(true);
    setErrorAr(null);
    setTrace(null);
    try {
      const res = await api.traceLot(lotNumber);
      setTrace(res.data);
    } catch (err) {
      setErrorAr(isErpApiError(err) ? err.messageAr : 'تعذر تحميل تتبع اللوط.');
    } finally {
      setIsLoading(false);
    }
  }, [api, isOpen, lotNumber]);

  useEffect(() => {
    void load();
  }, [load]);

  const rows = useMemo(
    () => (trace ? filterLotConsumedSerials(trace.consumedInSerials, filter) : []),
    [trace, filter],
  );

  return (
    <SlideOverDrawer
      isOpen={isOpen}
      titleId="lot-trace-title"
      titleAr={
        <>
          تتبع اللوط / الاستدعاء <LtrText>{lotNumber}</LtrText>
        </>
      }
      subtitleAr="كل سيريال استهلك هذا اللوط وموقعه الحالي والعميل عند البيع"
      onClose={onClose}
      footer={
        <>
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-sm font-semibold text-[#0F172A] hover:border-[#0F766E] hover:text-[#0F766E]"
          >
            <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>تحديث</span>
          </button>
          <button
            type="button"
            disabled={!trace}
            onClick={() => window.print()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#0F766E] px-4 py-2 text-sm font-bold text-white hover:bg-[#115E59] disabled:opacity-50"
          >
            <Printer className="h-4 w-4" aria-hidden="true" />
            <span>طباعة كشف الاستدعاء</span>
          </button>
        </>
      }
    >
      <DataStateContainer
        isLoading={isLoading}
        error={errorAr}
        isEmpty={!isLoading && !errorAr && !trace}
        emptyTitleAr="لا توجد بيانات للوط"
        onRetry={() => void load()}
        skeletonCount={3}
      >
        {trace && (
          <div className="space-y-5">
            <section className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
              <dl className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[#64748B]">المكوّن</dt>
                  <dd className="font-semibold text-[#0F172A]">{trace.componentNameAr}</dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[#64748B]">المورد</dt>
                  <dd className="font-semibold text-[#0F172A]">{trace.supplierNameAr ?? '—'}</dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[#64748B]">أمر الشراء</dt>
                  <dd>{trace.poNumber ? <LtrText>{trace.poNumber}</LtrText> : '—'}</dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[#64748B]">تاريخ الاستلام</dt>
                  <dd className="tabular-nums">{formatDateTime(trace.receivedAt)}</dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[#64748B]">المستلم</dt>
                  <dd className="tabular-nums font-semibold">{trace.qtyReceived}</dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[#64748B]">المتبقي على الرف</dt>
                  <dd className="tabular-nums font-semibold text-[#0F766E]">{trace.qtyOnHand}</dd>
                </div>
              </dl>
            </section>

            <section>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-[#0F172A]">
                  الوحدات التي استهلكت اللوط ({rows.length})
                </h3>
                <div className="flex flex-wrap gap-1.5">
                  {LOT_FILTERS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setFilter(opt.value)}
                      className={`min-h-[36px] rounded-lg px-3 py-1 text-xs font-semibold ${
                        filter === opt.value
                          ? 'bg-[#0F766E] text-white'
                          : 'border border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A]'
                      }`}
                    >
                      {opt.labelAr}
                    </button>
                  ))}
                </div>
              </div>

              {rows.length === 0 ? (
                <p className="mt-2 rounded-lg border border-[#E2E8F0] bg-white px-3 py-3 text-xs text-[#64748B]">
                  لا توجد وحدات مطابقة لهذا التصنيف.
                </p>
              ) : (
                <div className="mt-2 overflow-x-auto rounded-lg border border-[#E2E8F0]">
                  <table className="w-full text-right text-xs">
                    <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]">
                      <tr>
                        <th className="px-3 py-2">السيريال</th>
                        <th className="px-3 py-2">أمر التصنيع</th>
                        <th className="px-3 py-2">الموقع</th>
                        <th className="px-3 py-2">العميل</th>
                        <th className="px-3 py-2">الهاتف</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {rows.map((row) => (
                        <tr key={`${row.serial}-${row.moNumber}`}>
                          <td className="px-3 py-2">
                            <LtrText className="font-semibold text-[#0F172A]">{row.serial}</LtrText>
                          </td>
                          <td className="px-3 py-2">
                            <LtrText>{row.moNumber}</LtrText>
                          </td>
                          <td className="px-3 py-2">
                            {STOCK_LOCATION_LABELS_AR[row.currentLocation]}
                          </td>
                          <td className="px-3 py-2">{row.customerNameAr ?? '—'}</td>
                          <td className="px-3 py-2">
                            {row.customerPhone ? <LtrText>{row.customerPhone}</LtrText> : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        )}
      </DataStateContainer>

      {trace &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="print-only-portal" aria-hidden="true">
            <article className="print-sheet-a4" dir="rtl">
              <h1 className="text-lg font-bold">كشف استدعاء لوط مكوّن</h1>
              <p className="text-xs">
                المكوّن: {trace.componentNameAr} · اللوط: <LtrText>{trace.lotNumber}</LtrText> · المورد:{' '}
                {trace.supplierNameAr ?? '—'} · أمر الشراء:{' '}
                {trace.poNumber ? <LtrText>{trace.poNumber}</LtrText> : '—'}
              </p>
              <table className="mt-3 w-full border-collapse text-right text-xs">
                <thead>
                  <tr>
                    <th className="border px-2 py-1">السيريال</th>
                    <th className="border px-2 py-1">أمر التصنيع</th>
                    <th className="border px-2 py-1">الموقع</th>
                    <th className="border px-2 py-1">العميل</th>
                    <th className="border px-2 py-1">الهاتف</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={`print-${row.serial}`}>
                      <td className="border px-2 py-1">{row.serial}</td>
                      <td className="border px-2 py-1">{row.moNumber}</td>
                      <td className="border px-2 py-1">
                        {STOCK_LOCATION_LABELS_AR[row.currentLocation]}
                      </td>
                      <td className="border px-2 py-1">{row.customerNameAr ?? '—'}</td>
                      <td className="border px-2 py-1">{row.customerPhone ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </article>
          </div>,
          document.body,
        )}
    </SlideOverDrawer>
  );
};
