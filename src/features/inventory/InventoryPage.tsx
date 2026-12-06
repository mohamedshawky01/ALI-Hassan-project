import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeftRight,
  Boxes,
  Package,
  RefreshCw,
  Search,
  ShieldAlert,
  SlidersHorizontal,
  Snowflake,
  Truck,
} from 'lucide-react';
import { DataStateContainer } from '../../components/DataStateContainer';
import { LtrText } from '../../components/LtrText';
import { MoneyDisplay } from '../../components/MoneyDisplay';
import { useErpApi } from '../../services/api/ApiClientContext';
import { isErpApiError } from '../../services/api/errors';
import type { SerialUnitDto, StockItemDto } from '../../services/api/types';
import { formatDateTime } from '../../utils/format';
import { useAuth } from '../auth/AuthProvider';
import { PermissionGate } from '../auth/PermissionGate';
import { InternalTransferModal } from './components/InternalTransferModal';
import { LotTraceDrawer } from './components/LotTraceDrawer';
import { SerialTraceDrawer } from './components/SerialTraceDrawer';
import { StockAdjustmentModal } from './components/StockAdjustmentModal';
import {
  STOCK_LOCATION_LABELS_AR,
  filterSerials,
  lowStockSuggestedRoute,
} from './inventoryHelpers';

type InventoryTab = 'FINISHED_FRIDGE' | 'RAW_COMPONENT' | 'ALERTS';

const TABS: Array<{ value: InventoryTab; labelAr: string }> = [
  { value: 'FINISHED_FRIDGE', labelAr: 'الثلاجات الجاهزة (سيريال)' },
  { value: 'RAW_COMPONENT', labelAr: 'المكونات الخام (لوطات)' },
  { value: 'ALERTS', labelAr: 'تنبيهات المخزون' },
];

const LOCATION_FILTERS: Array<{ value: SerialUnitDto['location'] | 'ALL'; labelAr: string }> = [
  { value: 'ALL', labelAr: 'كل المواقع' },
  { value: 'SHOWROOM', labelAr: 'المعرض' },
  { value: 'WORKSHOP', labelAr: 'الورشة' },
];

export const InventoryPage: React.FC = () => {
  const api = useErpApi();
  const navigate = useNavigate();
  const { session, hasPermission, notifyApiError } = useAuth();

  const canAccessInventory = hasPermission(['lot.trace', 'stock.adjust', 'stock.transfer']);

  const [stockItems, setStockItems] = useState<StockItemDto[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorAr, setErrorAr] = useState<string | null>(null);

  const [tab, setTab] = useState<InventoryTab>('FINISHED_FRIDGE');
  const [searchQuery, setSearchQuery] = useState('');
  const [locationFilter, setLocationFilter] = useState<SerialUnitDto['location'] | 'ALL'>('ALL');

  const [traceSerial, setTraceSerial] = useState<string | null>(null);
  const [traceLot, setTraceLot] = useState<string | null>(null);
  const [adjustItem, setAdjustItem] = useState<StockItemDto | null>(null);
  const [transferItem, setTransferItem] = useState<StockItemDto | null>(null);

  const load = useCallback(async () => {
    if (!canAccessInventory) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setErrorAr(null);
    try {
      const res = await api.listStock();
      setStockItems(res.data);
    } catch (err) {
      if (notifyApiError(err)) return;
      setErrorAr(isErpApiError(err) ? err.messageAr : 'تعذر تحميل بيانات المخزون.');
    } finally {
      setIsLoading(false);
    }
  }, [api, canAccessInventory, notifyApiError]);

  useEffect(() => {
    void load();
  }, [load, session?.userId]);

  useEffect(() => {
    const onFocus = () => void load();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [load]);

  const fridges = useMemo(
    () => stockItems.filter((i) => i.category === 'FINISHED_FRIDGE'),
    [stockItems],
  );
  const components = useMemo(
    () => stockItems.filter((i) => i.category === 'RAW_COMPONENT'),
    [stockItems],
  );
  const lowStockItems = useMemo(() => stockItems.filter((i) => i.isLowStock), [stockItems]);

  const allSerials = useMemo(
    () => fridges.flatMap((item) => item.availableSerials ?? []),
    [fridges],
  );
  const visibleSerials = useMemo(
    () => filterSerials(allSerials, locationFilter, searchQuery),
    [allSerials, locationFilter, searchQuery],
  );

  const visibleComponents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return components.filter((item) => {
      if (!q) return true;
      return (
        item.nameAr.toLowerCase().includes(q) ||
        item.sku.toLowerCase().includes(q) ||
        (item.availableLots ?? []).some((lot) => lot.lotNumber.toLowerCase().includes(q))
      );
    });
  }, [components, searchQuery]);

  const visibleAlerts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return lowStockItems;
    return lowStockItems.filter(
      (item) => item.nameAr.toLowerCase().includes(q) || item.sku.toLowerCase().includes(q),
    );
  }, [lowStockItems, searchQuery]);

  const replaceItem = (updated: StockItemDto) => {
    setStockItems((prev) => prev.map((item) => (item.productId === updated.productId ? updated : item)));
    void load();
  };

  if (!canAccessInventory) {
    return (
      <div className="rounded-xl border border-[#DC2626]/30 bg-white p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-lg bg-[#DC2626]/10 text-[#DC2626]">
          <ShieldAlert className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="mt-3 text-lg font-bold text-[#0F172A]">
          ليس لديك صلاحية المخزون والتتبع
        </h1>
        <p className="mt-1 text-sm text-[#64748B]">
          حسابك الحالي لا يملك صلاحية عرض تتبع السيريال أو اللوطات أو تعديل المخزون.
        </p>
        <Link
          to="/"
          className="mt-5 inline-flex min-h-[44px] items-center rounded-lg bg-[#0F766E] px-5 py-2 text-sm font-semibold text-white hover:bg-[#115E59]"
        >
          العودة للوحة المتابعة
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-[#0F172A]">المخزون والسيريال واللوطات</h1>
          <p className="mt-0.5 text-sm text-[#64748B]">
            الثلاجات الجاهزة بالسيريال، مكونات التجميع باللوط، تنبيهات إعادة الطلب، والتتبع
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2 text-sm font-semibold text-[#64748B] hover:border-[#0F766E] hover:text-[#0F766E]"
          >
            <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>تحديث</span>
          </button>

          <PermissionGate permission="stock.adjust">
            <button
              type="button"
              onClick={() => setAdjustItem(fridges[0] ?? components[0] ?? null)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#D97706]/40 bg-white px-4 py-2 text-sm font-semibold text-[#B45309] hover:border-[#D97706]"
            >
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
              <span>تسوية مخزنية</span>
            </button>
          </PermissionGate>

          <PermissionGate permission="stock.transfer">
            <button
              type="button"
              onClick={() => setTransferItem(fridges[0] ?? components[0] ?? null)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#0F766E] px-4 py-2 text-sm font-bold text-white hover:bg-[#115E59]"
            >
              <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
              <span>تحويل داخلي</span>
            </button>
          </PermissionGate>
        </div>
      </div>

      <div className="space-y-3 rounded-xl border border-[#E2E8F0] bg-white p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative flex-1 lg:max-w-sm">
            <Search
              className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-[#64748B]"
              aria-hidden="true"
            />
            <input
              id="inventory-search-input"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="بحث بالسيريال أو اللوط أو اسم الصنف أو SKU..."
              className="min-h-[44px] w-full rounded-lg border border-[#E2E8F0] bg-white pr-9 pl-3 text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {TABS.map((opt) => {
              const active = tab === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setTab(opt.value)}
                  className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-[#0F766E] text-white'
                      : 'border border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A] hover:border-[#0F766E]'
                  }`}
                >
                  {opt.labelAr}
                </button>
              );
            })}
          </div>
        </div>

        {tab === 'FINISHED_FRIDGE' && (
          <div className="flex flex-wrap items-center gap-1.5 border-t border-[#E2E8F0] pt-3">
            {LOCATION_FILTERS.map((opt) => {
              const active = locationFilter === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setLocationFilter(opt.value)}
                  className={`min-h-[36px] rounded-lg px-3 py-1 text-xs font-semibold ${
                    active
                      ? 'bg-[#0F766E]/10 text-[#0F766E]'
                      : 'border border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A]'
                  }`}
                >
                  {opt.labelAr}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <DataStateContainer
        isLoading={isLoading && stockItems.length === 0}
        error={errorAr}
        isEmpty={
          !isLoading &&
          !errorAr &&
          (tab === 'ALERTS' ? visibleAlerts.length === 0 : tab === 'FINISHED_FRIDGE'
            ? visibleSerials.length === 0
            : visibleComponents.length === 0)
        }
        emptyTitleAr={
          tab === 'ALERTS' ? 'لا توجد تنبيهات إعادة طلب' : 'لا توجد أصناف مطابقة'
        }
        emptySubtitleAr={
          tab === 'ALERTS'
            ? 'كل الأصناف أعلى من حد إعادة الطلب.'
            : 'جرّب تغيير البحث أو التصنيف.'
        }
        onRetry={() => void load()}
      >
        {tab === 'FINISHED_FRIDGE' && (
          <div className="space-y-4">
            {visibleSerials.length > 0 && (
              <section
                aria-label="وحدات الثلاجات بالسيريال"
                className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white"
              >
                <div className="flex items-center gap-2 border-b border-[#E2E8F0] px-4 py-3">
                  <Snowflake className="h-4 w-4 text-[#0F766E]" aria-hidden="true" />
                  <h2 className="text-sm font-bold text-[#0F172A]">
                    الوحدات بالسيريال ({visibleSerials.length})
                  </h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-right text-sm">
                    <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#64748B]">
                      <tr>
                        <th className="px-4 py-2.5">السيريال</th>
                        <th className="px-3 py-2.5">الموديل</th>
                        <th className="px-3 py-2.5">الموقع</th>
                        <th className="px-3 py-2.5">قيمة البيع قبل الضريبة</th>
                        <th className="px-4 py-2.5 text-left">التتبع</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {visibleSerials.map((unit) => (
                        <tr key={unit.serial} className="hover:bg-[#F8FAFC]">
                          <td className="px-4 py-3">
                            <LtrText className="font-bold text-[#0F172A]">{unit.serial}</LtrText>
                          </td>
                          <td className="px-3 py-3">{unit.productNameAr}</td>
                          <td className="px-3 py-3 text-xs font-semibold text-[#64748B]">
                            {STOCK_LOCATION_LABELS_AR[unit.location]}
                          </td>
                          <td className="px-3 py-3">
                            <MoneyDisplay amount={unit.unitPriceExclVatEgp} />
                          </td>
                          <td className="px-4 py-3 text-left">
                            <PermissionGate permission="lot.trace">
                              <button
                                type="button"
                                onClick={() => setTraceSerial(unit.serial)}
                                className="min-h-[40px] rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F172A] hover:border-[#0F766E] hover:text-[#0F766E]"
                              >
                                تتبع السيريال
                              </button>
                            </PermissionGate>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            <section
              aria-label="أرصدة الثلاجات حسب المقاس"
              className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white"
            >
              <div className="flex items-center gap-2 border-b border-[#E2E8F0] px-4 py-3">
                <Boxes className="h-4 w-4 text-[#0F766E]" aria-hidden="true" />
                <h2 className="text-sm font-bold text-[#0F172A]">أرصدة الموديلات</h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-right text-sm">
                  <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#64748B]">
                    <tr>
                      <th className="px-4 py-2.5">الصنف</th>
                      <th className="px-3 py-2.5">SKU</th>
                      <th className="px-3 py-2.5">المعرض</th>
                      <th className="px-3 py-2.5">الورشة</th>
                      <th className="px-3 py-2.5">الإجمالي / حد الطلب</th>
                      <th className="px-3 py-2.5">تكلفة AVCO</th>
                      <th className="px-4 py-2.5 text-left">إجراءات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {fridges
                      .filter(
                        (item) =>
                          !searchQuery.trim() ||
                          item.nameAr.includes(searchQuery.trim()) ||
                          item.sku.toLowerCase().includes(searchQuery.trim().toLowerCase()),
                      )
                      .map((item) => (
                        <tr key={item.productId} className="hover:bg-[#F8FAFC]">
                          <td className="px-4 py-3 font-semibold text-[#0F172A]">{item.nameAr}</td>
                          <td className="px-3 py-3 text-xs">
                            <LtrText>{item.sku}</LtrText>
                          </td>
                          <td className="px-3 py-3 tabular-nums">{item.qtyShowroom}</td>
                          <td className="px-3 py-3 tabular-nums">{item.qtyWorkshop}</td>
                          <td className="px-3 py-3 tabular-nums">
                            <span className={item.isLowStock ? 'font-bold text-[#B45309]' : ''}>
                              {item.qtyTotal}
                            </span>{' '}
                            / {item.reorderMinQty}
                          </td>
                          <td className="px-3 py-3">
                            {item.unitCostAvcoEgp !== undefined ? (
                              <MoneyDisplay amount={item.unitCostAvcoEgp} />
                            ) : (
                              <span className="text-xs text-[#94A3B8]">غير متاح</span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-left">
                            <div className="flex flex-wrap justify-end gap-1.5">
                              <PermissionGate permission="stock.adjust">
                                <button
                                  type="button"
                                  onClick={() => setAdjustItem(item)}
                                  className="min-h-[38px] rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-xs font-semibold text-[#0F172A] hover:border-[#D97706] hover:text-[#B45309]"
                                >
                                  تسوية
                                </button>
                              </PermissionGate>
                              <PermissionGate permission="stock.transfer">
                                <button
                                  type="button"
                                  onClick={() => setTransferItem(item)}
                                  className="min-h-[38px] rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-xs font-semibold text-[#0F172A] hover:border-[#0F766E] hover:text-[#0F766E]"
                                >
                                  تحويل
                                </button>
                              </PermissionGate>
                            </div>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}

        {tab === 'RAW_COMPONENT' && (
          <div className="space-y-4">
            {visibleComponents.map((item) => (
              <section
                key={item.productId}
                aria-label={`مكوّن ${item.nameAr}`}
                className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white"
              >
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E2E8F0] px-4 py-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Package className="h-4 w-4 text-[#0F766E]" aria-hidden="true" />
                      <h2 className="text-sm font-bold text-[#0F172A]">{item.nameAr}</h2>
                      <span className="text-xs text-[#64748B]">
                        <LtrText>{item.sku}</LtrText>
                      </span>
                      {item.isLowStock && (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-[#B45309]">
                          <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                          تحت حد الطلب ({item.qtyTotal}/{item.reorderMinQty})
                        </span>
                      )}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#64748B] tabular-nums">
                      <span>الورشة: {item.qtyWorkshop}</span>
                      <span aria-hidden="true">·</span>
                      <span>المعرض: {item.qtyShowroom}</span>
                      {item.unitCostAvcoEgp !== undefined && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>
                            AVCO: <MoneyDisplay amount={item.unitCostAvcoEgp} />
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    <PermissionGate permission="stock.adjust">
                      <button
                        type="button"
                        onClick={() => setAdjustItem(item)}
                        className="min-h-[38px] rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-xs font-semibold text-[#0F172A] hover:border-[#D97706] hover:text-[#B45309]"
                      >
                        تسوية
                      </button>
                    </PermissionGate>
                    <PermissionGate permission="stock.transfer">
                      <button
                        type="button"
                        onClick={() => setTransferItem(item)}
                        className="min-h-[38px] rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-xs font-semibold text-[#0F172A] hover:border-[#0F766E] hover:text-[#0F766E]"
                      >
                        تحويل
                      </button>
                    </PermissionGate>
                  </div>
                </div>

                {(item.availableLots ?? []).length === 0 ? (
                  <p className="px-4 py-3 text-xs text-[#64748B]">
                    لا توجد لوطات مسجلة لهذا المكوّن.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-right text-sm">
                      <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#64748B]">
                        <tr>
                          <th className="px-4 py-2.5">رقم اللوط</th>
                          <th className="px-3 py-2.5">دفعة المورد</th>
                          <th className="px-3 py-2.5">الرصيد</th>
                          <th className="px-3 py-2.5">تاريخ الاستلام</th>
                          <th className="px-4 py-2.5 text-left">التتبع</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0]">
                        {item.availableLots?.map((lot) => (
                          <tr key={lot.lotNumber} className="hover:bg-[#F8FAFC]">
                            <td className="px-4 py-3">
                              <LtrText className="font-bold text-[#0F172A]">
                                {lot.lotNumber}
                              </LtrText>
                            </td>
                            <td className="px-3 py-3 text-xs text-[#64748B]">
                              {lot.supplierBatchRef ? <LtrText>{lot.supplierBatchRef}</LtrText> : '—'}
                            </td>
                            <td className="px-3 py-3 tabular-nums">
                              <span
                                className={
                                  lot.qtyOnHand < item.reorderMinQty
                                    ? 'font-bold text-[#B45309]'
                                    : ''
                                }
                              >
                                {lot.qtyOnHand}
                              </span>
                            </td>
                            <td className="px-3 py-3 text-xs tabular-nums text-[#64748B]">
                              {formatDateTime(lot.receivedAt)}
                            </td>
                            <td className="px-4 py-3 text-left">
                              <PermissionGate permission="lot.trace">
                                <button
                                  type="button"
                                  onClick={() => setTraceLot(lot.lotNumber)}
                                  className="min-h-[40px] rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F172A] hover:border-[#0F766E] hover:text-[#0F766E]"
                                >
                                  تتبع اللوط
                                </button>
                              </PermissionGate>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            ))}
          </div>
        )}

        {tab === 'ALERTS' && (
          <div className="grid gap-3 sm:grid-cols-2">
            {visibleAlerts.map((item) => {
              const suggestion = lowStockSuggestedRoute(item);
              return (
                <article
                  key={item.productId}
                  className="rounded-xl border border-[#D97706]/40 bg-white p-4"
                >
                  <div className="flex items-start gap-2.5">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#D97706]/10 text-[#B45309]">
                      <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-sm font-bold text-[#0F172A]">{item.nameAr}</h2>
                      <p className="mt-0.5 text-xs font-semibold text-[#B45309] tabular-nums">
                        الرصيد {item.qtyTotal} · حد إعادة الطلب {item.reorderMinQty}
                      </p>
                      <p className="mt-0.5 text-xs text-[#64748B]">
                        <LtrText>{item.sku}</LtrText> ·{' '}
                        {item.category === 'FINISHED_FRIDGE' ? 'ثلاجة جاهزة' : 'مكوّن خام'}
                      </p>
                    </div>
                  </div>

                  {suggestion && (
                    <button
                      type="button"
                      onClick={() => navigate(suggestion.route)}
                      className="mt-3 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#0F766E] px-4 py-2 text-xs font-bold text-white hover:bg-[#115E59]"
                    >
                      {item.category === 'FINISHED_FRIDGE' ? (
                        <Snowflake className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Truck className="h-4 w-4" aria-hidden="true" />
                      )}
                      <span>{suggestion.labelAr}</span>
                    </button>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </DataStateContainer>

      <SerialTraceDrawer
        isOpen={Boolean(traceSerial)}
        serial={traceSerial ?? ''}
        onClose={() => setTraceSerial(null)}
      />

      <LotTraceDrawer
        isOpen={Boolean(traceLot)}
        lotNumber={traceLot ?? ''}
        onClose={() => setTraceLot(null)}
      />

      <StockAdjustmentModal
        isOpen={Boolean(adjustItem)}
        item={adjustItem}
        onUpdated={replaceItem}
        onClose={() => setAdjustItem(null)}
      />

      <InternalTransferModal
        isOpen={Boolean(transferItem)}
        item={transferItem}
        onUpdated={replaceItem}
        onClose={() => setTransferItem(null)}
      />
    </div>
  );
};
