import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { DataStateContainer } from '../../../components/DataStateContainer';
import { LtrText } from '../../../components/LtrText';
import { SlideOverDrawer } from '../../../components/SlideOverDrawer';
import { useErpApi } from '../../../services/api/ApiClientContext';
import { isErpApiError } from '../../../services/api/errors';
import type { SerialTraceDto } from '../../../services/api/types';
import { formatDateTime } from '../../../utils/format';
import { STOCK_LOCATION_LABELS_AR } from '../inventoryHelpers';

export interface SerialTraceDrawerProps {
  isOpen: boolean;
  serial: string;
  onClose: () => void;
}

export const SerialTraceDrawer: React.FC<SerialTraceDrawerProps> = ({ isOpen, serial, onClose }) => {
  const api = useErpApi();
  const [trace, setTrace] = useState<SerialTraceDto | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorAr, setErrorAr] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!isOpen || !serial) return;
    setIsLoading(true);
    setErrorAr(null);
    setTrace(null);
    try {
      const res = await api.traceSerial(serial);
      setTrace(res.data);
    } catch (err) {
      setErrorAr(isErpApiError(err) ? err.messageAr : 'تعذر تحميل سجل تتبع السيريال.');
    } finally {
      setIsLoading(false);
    }
  }, [api, isOpen, serial]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <SlideOverDrawer
      isOpen={isOpen}
      titleId="serial-trace-title"
      titleAr={
        <>
          تتبع السيريال <LtrText>{serial}</LtrText>
        </>
      }
      subtitleAr="المكوّنات المستهلكة، أمر التصنيع، البيع، وسجل الصيانة"
      onClose={onClose}
      footer={
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-sm font-semibold text-[#0F172A] hover:border-[#0F766E] hover:text-[#0F766E]"
        >
          <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>تحديث التتبع</span>
        </button>
      }
    >
      <DataStateContainer
        isLoading={isLoading}
        error={errorAr}
        isEmpty={!isLoading && !errorAr && !trace}
        emptyTitleAr="لا توجد بيانات تتبع"
        emptySubtitleAr="لم يُسجَّل لهذا السيريال أمر تصنيع أو استهلاك لوطات."
        onRetry={() => void load()}
        skeletonCount={3}
      >
        {trace && (
          <div className="space-y-5">
            <section className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
              <dl className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[#64748B]">الموديل</dt>
                  <dd className="font-semibold text-[#0F172A]">{trace.productNameAr}</dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[#64748B]">تاريخ التصنيع</dt>
                  <dd className="tabular-nums font-semibold text-[#0F172A]">
                    {formatDateTime(trace.manufacturedAt)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[#64748B]">أمر التصنيع</dt>
                  <dd className="font-semibold text-[#0F172A]">
                    {trace.moNumber ? <LtrText>{trace.moNumber}</LtrText> : '—'}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[#64748B]">الموقع الحالي</dt>
                  <dd className="font-semibold text-[#0F172A]">
                    {STOCK_LOCATION_LABELS_AR[trace.currentLocation]}
                  </dd>
                </div>
              </dl>
            </section>

            <section>
              <h3 className="text-sm font-bold text-[#0F172A]">المكوّنات ولوطاتها</h3>
              {trace.consumedLots.length === 0 ? (
                <p className="mt-2 text-xs text-[#64748B]">لا توجد لوطات مسجلة.</p>
              ) : (
                <div className="mt-2 overflow-x-auto rounded-lg border border-[#E2E8F0]">
                  <table className="w-full text-right text-xs">
                    <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]">
                      <tr>
                        <th className="px-3 py-2">المكوّن</th>
                        <th className="px-3 py-2">اللوط</th>
                        <th className="px-3 py-2">دفعة المورد</th>
                        <th className="px-3 py-2">أمر الشراء</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {trace.consumedLots.map((lot) => (
                        <tr key={`${lot.componentId}-${lot.lotNumber}`}>
                          <td className="px-3 py-2 font-semibold text-[#0F172A]">
                            {lot.componentNameAr}
                          </td>
                          <td className="px-3 py-2">
                            <LtrText>{lot.lotNumber}</LtrText>
                          </td>
                          <td className="px-3 py-2 text-[#64748B]">
                            {lot.supplierBatchRef ? <LtrText>{lot.supplierBatchRef}</LtrText> : '—'}
                          </td>
                          <td className="px-3 py-2 text-[#64748B]">
                            {lot.poNumber ? <LtrText>{lot.poNumber}</LtrText> : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section>
              <h3 className="text-sm font-bold text-[#0F172A]">البيع</h3>
              {trace.sale ? (
                <dl className="mt-2 space-y-1.5 rounded-lg border border-[#E2E8F0] bg-white p-3 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-[#64748B]">رقم المستند</dt>
                    <dd className="font-semibold">
                      <LtrText>{trace.sale.documentNumber}</LtrText>
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-[#64748B]">تاريخ البيع</dt>
                    <dd className="tabular-nums">{formatDateTime(trace.sale.soldAt)}</dd>
                  </div>
                  {trace.sale.customerNameAr && (
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-[#64748B]">العميل</dt>
                      <dd className="font-semibold">{trace.sale.customerNameAr}</dd>
                    </div>
                  )}
                  {trace.sale.customerPhone && (
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-[#64748B]">الهاتف</dt>
                      <dd>
                        <LtrText>{trace.sale.customerPhone}</LtrText>
                      </dd>
                    </div>
                  )}
                </dl>
              ) : (
                <p className="mt-2 text-xs text-[#64748B]">لم تُبَع هذه الوحدة بعد.</p>
              )}
            </section>

            <section>
              <h3 className="text-sm font-bold text-[#0F172A]">سجل الصيانة</h3>
              {trace.repairs.length === 0 ? (
                <p className="mt-2 text-xs text-[#64748B]">لا توجد أوامر صيانة لهذه الوحدة.</p>
              ) : (
                <ul className="mt-2 divide-y divide-[#E2E8F0] rounded-lg border border-[#E2E8F0]">
                  {trace.repairs.map((repair) => (
                    <li key={repair.repairNumber} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-xs">
                      <div>
                        <LtrText className="font-semibold text-[#0F172A]">
                          {repair.repairNumber}
                        </LtrText>
                        <div className="mt-0.5 text-[#64748B]">
                          {repair.billingSummaryAr ?? '—'}
                        </div>
                      </div>
                      <span className="tabular-nums text-[#64748B]">
                        {formatDateTime(repair.openedAt)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {errorAr && (
              <div className="flex items-center gap-2 text-xs text-[#DC2626]">
                <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                <span>{errorAr}</span>
              </div>
            )}
          </div>
        )}
      </DataStateContainer>
    </SlideOverDrawer>
  );
};
