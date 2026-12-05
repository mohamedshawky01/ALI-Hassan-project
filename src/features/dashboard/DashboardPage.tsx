import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Barcode,
  Factory,
  FileWarning,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Wrench,
} from 'lucide-react';
import { DataStateContainer } from '../../components/DataStateContainer';
import { EtaStatusBadge } from '../../components/EtaStatusBadge';
import { QuickSerialLookupModal } from '../../components/layout/QuickSerialLookupModal';
import { LtrText } from '../../components/LtrText';
import { MoneyDisplay } from '../../components/MoneyDisplay';
import { OperationRecoveryBanner } from '../../components/OperationRecoveryBanner';
import { useErpApi } from '../../services/api/ApiClientContext';
import { isErpApiError } from '../../services/api/errors';
import type { DashboardSummaryDto, SalesOrderDto, StockItemDto } from '../../services/api/types';
import { formatDateTime, formatNumber, formatPercent } from '../../utils/format';
import { useAuth } from '../auth/AuthProvider';
import { PermissionGate } from '../auth/PermissionGate';

export const DashboardPage: React.FC = () => {
  const api = useErpApi();
  const { session, hasPermission, notifyApiError } = useAuth();

  const [summary, setSummary] = useState<DashboardSummaryDto | null>(null);
  const [stockSnapshot, setStockSnapshot] = useState<StockItemDto[]>([]);
  const [ordersSnapshot, setOrdersSnapshot] = useState<SalesOrderDto[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorAr, setErrorAr] = useState<string | null>(null);
  const [serialModalOpen, setSerialModalOpen] = useState(false);

  const loadDashboard = useCallback(async () => {
    setIsLoading(true);
    setErrorAr(null);
    try {
      const [dashRes, stockRes, ordersRes] = await Promise.all([
        api.getDashboard(),
        api.listStock({ category: 'FINISHED_FRIDGE' }),
        api.listOrders(),
      ]);
      setSummary(dashRes.data);
      setStockSnapshot(stockRes.data);
      setOrdersSnapshot(ordersRes.data);
    } catch (err) {
      if (notifyApiError(err)) return;
      if (isErpApiError(err)) {
        setErrorAr(err.messageAr);
      } else {
        setErrorAr('حدث خطأ غير متوقع أثناء تحميل لوحة المتابعة.');
      }
    } finally {
      setIsLoading(false);
    }
  }, [api, notifyApiError]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard, session?.userId]);

  // Refetch on window focus / reconnect and poll every 45s per architecture spec
  useEffect(() => {
    const handleFocus = () => {
      void loadDashboard();
    };
    window.addEventListener('focus', handleFocus);
    window.addEventListener('online', handleFocus);
    const interval = setInterval(() => {
      void loadDashboard();
    }, 45000);
    return () => {
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('online', handleFocus);
      clearInterval(interval);
    };
  }, [loadDashboard]);

  const isEmpty =
    Boolean(summary) &&
    summary!.kpis.todaySalesCount === 0 &&
    summary!.kpis.draftOrdersCount === 0 &&
    summary!.kpis.openManufacturingOrdersCount === 0 &&
    summary!.kpis.openRepairsCount === 0 &&
    summary!.lowStockHighlights.length === 0 &&
    summary!.recentActivities.length === 0;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-[#0F172A]">لوحة المتابعة التشغيلية</h1>
          <p className="mt-0.5 text-sm text-[#64748B]">
            مؤشرات الأداء اليومية للمعرض والورشة وروابط التنفيذ السريع
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSerialModalOpen(true)}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-sm font-semibold text-[#0F172A] hover:border-[#0F766E] hover:text-[#0F766E]"
          >
            <Barcode className="h-4 w-4 text-[#0F766E]" aria-hidden="true" />
            <span>فحص سيريال</span>
          </button>

          <button
            type="button"
            onClick={() => void loadDashboard()}
            aria-label="تحديث البيانات"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2 text-sm font-semibold text-[#64748B] hover:border-[#0F766E] hover:text-[#0F766E]"
          >
            <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>تحديث</span>
          </button>
        </div>
      </div>

      {/* Unknown-outcome recovery banner */}
      <OperationRecoveryBanner onRecovered={() => void loadDashboard()} />

      <DataStateContainer
        isLoading={isLoading && !summary}
        error={errorAr}
        isEmpty={isEmpty}
        emptyTitleAr="لا توجد حركات مسجلة اليوم بعد"
        emptySubtitleAr="ابدأ بعملية بيع نقدي أو متابعة أوامر التصنيع بالورشة."
        onRetry={() => void loadDashboard()}
      >
        {summary && (
          <div className="space-y-6">
            {/* One-Tap Operational Shortcuts */}
            <section aria-label="اختصارات التشغيل السريعة">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <PermissionGate permission="sale.create">
                  <Link
                    to="/cash-sale"
                    className="flex min-h-[68px] items-center justify-between rounded-xl border border-[#0F766E]/30 bg-white p-4 transition-colors hover:border-[#0F766E] hover:bg-[#0F766E]/5"
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#0F766E] text-white">
                        <ShoppingCart className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <div>
                        <div className="text-sm font-bold text-[#0F172A]">بيع نقدي سريع</div>
                        <div className="text-xs text-[#64748B]">إصدار فاتورة وإيصال المعرض</div>
                      </div>
                    </div>
                    <ArrowLeft className="h-4 w-4 text-[#0F766E]" aria-hidden="true" />
                  </Link>
                </PermissionGate>

                <PermissionGate permission={['mo.create', 'mo.complete']}>
                  <Link
                    to="/manufacturing"
                    className="flex min-h-[68px] items-center justify-between rounded-xl border border-[#E2E8F0] bg-white p-4 transition-colors hover:border-[#0F766E]"
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#0F766E]/10 text-[#0F766E]">
                        <Factory className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <div>
                        <div className="text-sm font-bold text-[#0F172A]">طابور التصنيع</div>
                        <div className="text-xs text-[#64748B]">متابعة التجميع وتسجيل السيريال</div>
                      </div>
                    </div>
                    <ArrowLeft className="h-4 w-4 text-[#64748B]" aria-hidden="true" />
                  </Link>
                </PermissionGate>

                <PermissionGate permission={['order.create', 'order.confirm']}>
                  <Link
                    to="/orders"
                    className="flex min-h-[68px] items-center justify-between rounded-xl border border-[#E2E8F0] bg-white p-4 transition-colors hover:border-[#0F766E]"
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#0F766E]/10 text-[#0F766E]">
                        <ShoppingBag className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <div>
                        <div className="text-sm font-bold text-[#0F172A]">المبيعات وعروض الأسعار</div>
                        <div className="text-xs text-[#64748B]">طلبات المعرض والتصنيع الخاص</div>
                      </div>
                    </div>
                    <ArrowLeft className="h-4 w-4 text-[#64748B]" aria-hidden="true" />
                  </Link>
                </PermissionGate>

                <PermissionGate permission={['repair.create', 'repair.edit']}>
                  <Link
                    to="/warranty"
                    className="flex min-h-[68px] items-center justify-between rounded-xl border border-[#E2E8F0] bg-white p-4 transition-colors hover:border-[#0F766E]"
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#0F766E]/10 text-[#0F766E]">
                        <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <div>
                        <div className="text-sm font-bold text-[#0F172A]">فحص الضمان والصيانة</div>
                        <div className="text-xs text-[#64748B]">ضمان 6 أشهر وأوامر الإصلاح</div>
                      </div>
                    </div>
                    <ArrowLeft className="h-4 w-4 text-[#64748B]" aria-hidden="true" />
                  </Link>
                </PermissionGate>
              </div>
            </section>

            {/* KPI Strip (Backend values only) */}
            <section aria-label="المؤشرات التشغيلية">
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
                <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
                  <div className="text-xs font-semibold text-[#64748B]">مبيعات اليوم</div>
                  <div className="mt-2 text-lg font-bold text-[#0F172A]">
                    <MoneyDisplay amount={summary.kpis.todaySalesTotalEgp} />
                  </div>
                  <div className="mt-1 text-xs text-[#64748B] tabular-nums">
                    {formatNumber(summary.kpis.todaySalesCount)} فواتير نقدية
                  </div>
                </div>

                <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
                  <div className="text-xs font-semibold text-[#64748B]">مسودات الطلبات</div>
                  <div className="mt-2 text-2xl font-bold text-[#0F172A] tabular-nums">
                    {formatNumber(summary.kpis.draftOrdersCount)}
                  </div>
                  <div className="mt-1 text-xs text-[#64748B]">بانتظار التأكيد</div>
                </div>

                <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
                  <div className="text-xs font-semibold text-[#64748B]">أوامر تصنيع مفتوحة</div>
                  <div className="mt-2 text-2xl font-bold text-[#0F172A] tabular-nums">
                    {formatNumber(summary.kpis.openManufacturingOrdersCount)}
                  </div>
                  <div className="mt-1 text-xs text-[#64748B]">قيد العمل بالورشة</div>
                </div>

                <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
                  <div className="text-xs font-semibold text-[#64748B]">أوامر صيانة مفتوحة</div>
                  <div className="mt-2 text-2xl font-bold text-[#0F172A] tabular-nums">
                    {formatNumber(summary.kpis.openRepairsCount)}
                  </div>
                  <div className="mt-1 text-xs text-[#64748B]">بانتظار الإغلاق</div>
                </div>

                <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#D97706]">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>نواقص المخزون</span>
                  </div>
                  <div className="mt-2 text-2xl font-bold text-[#0F172A] tabular-nums">
                    {formatNumber(summary.kpis.lowStockAlertsCount)}
                  </div>
                  <div className="mt-1 text-xs text-[#64748B]">تحت حد إعادة الطلب</div>
                </div>

                {hasPermission('eta.view') && (
                  <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[#DC2626]">
                      <FileWarning className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>مرفوضات ETA</span>
                    </div>
                    <div className="mt-2 text-2xl font-bold text-[#0F172A] tabular-nums">
                      {formatNumber(summary.kpis.etaRejectedCount)}
                    </div>
                    <div className="mt-1 text-xs text-[#64748B]">تتطلب مراجعة وإجراء</div>
                  </div>
                )}
              </div>
            </section>

            {/* Two-Column Operational Feeds: Low Stock Alerts + Recent Activities */}
            <div className="grid gap-6 lg:grid-cols-12">
              {/* Low Stock Highlights */}
              <section className="rounded-xl border border-[#E2E8F0] bg-white lg:col-span-5">
                <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 text-[#D97706]" aria-hidden="true" />
                    <h2 className="text-base font-bold text-[#0F172A]">تنبيهات نقص المخزون</h2>
                  </div>
                  <Link
                    to="/inventory"
                    className="text-xs font-semibold text-[#0F766E] hover:underline"
                  >
                    عرض المخزون
                  </Link>
                </div>

                {summary.lowStockHighlights.length === 0 ? (
                  <div className="p-6 text-center text-sm text-[#64748B]">
                    جميع الأصناف فوق الحد الأدنى للطلب.
                  </div>
                ) : (
                  <ul className="divide-y divide-[#E2E8F0]">
                    {summary.lowStockHighlights.map((alert) => {
                      const targetPath =
                        alert.suggestedAction === 'CREATE_MO' ? '/manufacturing' : '/purchases';
                      const actionLabel =
                        alert.suggestedAction === 'CREATE_MO'
                          ? 'أمر تصنيع للمعرض'
                          : 'أمر شراء مكونات';
                      const canAct =
                        alert.suggestedAction === 'CREATE_MO'
                          ? hasPermission('mo.create')
                          : hasPermission('po.create');

                      return (
                        <li
                          key={alert.productId}
                          className="flex items-center justify-between gap-3 px-5 py-3.5"
                        >
                          <div className="min-w-0">
                            <div className="truncate text-sm font-semibold text-[#0F172A]">
                              {alert.nameAr}
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
                              <span>
                                المتاح:{' '}
                                <strong className="text-[#DC2626] tabular-nums">
                                  {formatNumber(alert.qtyTotal)}
                                </strong>
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>
                                الحد الأدنى:{' '}
                                <span className="tabular-nums">{formatNumber(alert.reorderMinQty)}</span>
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>
                                {alert.category === 'FINISHED_FRIDGE' ? 'ثلاجات عرض' : 'مكونات تجميع'}
                              </span>
                            </div>
                          </div>

                          {canAct && (
                            <Link
                              to={targetPath}
                              className="inline-flex min-h-[36px] shrink-0 items-center rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-xs font-semibold text-[#0F766E] hover:border-[#0F766E]"
                            >
                              {actionLabel}
                            </Link>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>

              {/* Recent Activities */}
              <section className="rounded-xl border border-[#E2E8F0] bg-white lg:col-span-7">
                <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4">
                  <div className="flex items-center gap-2">
                    <Wrench className="h-4 w-4 text-[#0F766E]" aria-hidden="true" />
                    <h2 className="text-base font-bold text-[#0F172A]">آخر الحركات التشغيلية</h2>
                  </div>
                </div>

                {summary.recentActivities.length === 0 ? (
                  <div className="p-6 text-center text-sm text-[#64748B]">
                    لا توجد حركات حديثة.
                  </div>
                ) : (
                  <ul className="divide-y divide-[#E2E8F0]">
                    {summary.recentActivities.map((act) => (
                      <li key={act.id}>
                        <Link
                          to={act.targetRoute}
                          className="flex flex-col gap-2 px-5 py-3.5 transition-colors hover:bg-[#F8FAFC] sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-[#0F172A]">{act.titleAr}</div>
                            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
                              <span>{act.subtitleAr}</span>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">{formatDateTime(act.createdAt)}</span>
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-3">
                            {typeof act.amountEgp === 'number' && act.amountEgp > 0 && (
                              <span className="text-sm font-bold text-[#0F172A]">
                                <MoneyDisplay amount={act.amountEgp} />
                              </span>
                            )}
                            {act.etaStatus && <EtaStatusBadge status={act.etaStatus} />}
                          </div>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>

            {/* Finished Fridges Stock & Orders Margin Snapshot (Demonstrates permission-gated DTO fields) */}
            <div className="grid gap-6 lg:grid-cols-12">
              <section className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white lg:col-span-6">
                <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4">
                  <h2 className="text-base font-bold text-[#0F172A]">موقف ثلاجات العرض الجاهزة</h2>
                  <Link
                    to="/inventory"
                    className="text-xs font-semibold text-[#0F766E] hover:underline"
                  >
                    كامل المخزون
                  </Link>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-right text-sm">
                    <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#64748B]">
                      <tr>
                        <th className="px-4 py-2.5">الصنف</th>
                        <th className="px-3 py-2.5">بالمعرض</th>
                        <th className="px-3 py-2.5">بالورشة</th>
                        <th className="px-3 py-2.5">سعر البيع</th>
                        {hasPermission('cost.view') && (
                          <th className="px-4 py-2.5">تكلفة AVCO</th>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {stockSnapshot.map((item) => (
                        <tr key={item.productId} className="hover:bg-[#F8FAFC]">
                          <td className="px-4 py-3">
                            <div className="font-semibold text-[#0F172A]">{item.nameAr}</div>
                            <div className="mt-0.5 text-xs text-[#64748B]">
                              <LtrText>{item.sku}</LtrText>
                            </div>
                          </td>
                          <td className="px-3 py-3 font-semibold tabular-nums text-[#0F172A]">
                            {formatNumber(item.qtyShowroom)}
                          </td>
                          <td className="px-3 py-3 tabular-nums text-[#64748B]">
                            {formatNumber(item.qtyWorkshop)}
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap font-semibold text-[#0F172A]">
                            {item.salePriceExclVatEgp !== undefined ? (
                              <MoneyDisplay amount={item.salePriceExclVatEgp} />
                            ) : (
                              '—'
                            )}
                          </td>
                          {hasPermission('cost.view') && (
                            <td className="px-4 py-3 whitespace-nowrap font-semibold text-[#0F766E]">
                              {item.unitCostAvcoEgp !== undefined ? (
                                <MoneyDisplay amount={item.unitCostAvcoEgp} />
                              ) : (
                                '—'
                              )}
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              <section className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white lg:col-span-6">
                <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4">
                  <h2 className="text-base font-bold text-[#0F172A]">ملخص طلبات البيع الحالية</h2>
                  <Link
                    to="/orders"
                    className="text-xs font-semibold text-[#0F766E] hover:underline"
                  >
                    عرض الطلبات
                  </Link>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-right text-sm">
                    <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#64748B]">
                      <tr>
                        <th className="px-4 py-2.5">الطلب والعميل</th>
                        <th className="px-3 py-2.5">الإجمالي (شامل الضريبة)</th>
                        <th className="px-3 py-2.5">المتبقي</th>
                        {hasPermission('margin.view') && (
                          <th className="px-4 py-2.5">هامش الربح</th>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {ordersSnapshot.map((order) => (
                        <tr key={order.id} className="hover:bg-[#F8FAFC]">
                          <td className="px-4 py-3">
                            <div className="font-semibold text-[#0F172A]">
                              <LtrText>{order.orderNumber}</LtrText>
                            </div>
                            <div className="mt-0.5 text-xs text-[#64748B]">{order.customerNameAr}</div>
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap font-semibold text-[#0F172A]">
                            <MoneyDisplay amount={order.grandTotalInclVatEgp} />
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap tabular-nums text-[#64748B]">
                            <MoneyDisplay amount={order.balanceDueEgp} />
                          </td>
                          {hasPermission('margin.view') && (
                            <td className="px-4 py-3 whitespace-nowrap font-semibold text-[#059669]">
                              {order.totalMarginEgp !== undefined ? (
                                <div className="flex flex-col">
                                  <MoneyDisplay amount={order.totalMarginEgp} />
                                  {order.totalMarginPercent !== undefined && (
                                    <span className="text-xs text-[#64748B] tabular-nums">
                                      <LtrText mono={false}>
                                        {formatPercent(order.totalMarginPercent)}
                                      </LtrText>
                                    </span>
                                  )}
                                </div>
                              ) : (
                                '—'
                              )}
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          </div>
        )}
      </DataStateContainer>

      <QuickSerialLookupModal
        isOpen={serialModalOpen}
        onClose={() => setSerialModalOpen(false)}
      />
    </div>
  );
};
