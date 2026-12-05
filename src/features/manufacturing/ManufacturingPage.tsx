import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Factory, RefreshCw, Search, ShieldAlert } from 'lucide-react';
import { DataStateContainer } from '../../components/DataStateContainer';
import { LtrText } from '../../components/LtrText';
import { OperationRecoveryBanner } from '../../components/OperationRecoveryBanner';
import { useErpApi } from '../../services/api/ApiClientContext';
import { isErpApiError } from '../../services/api/errors';
import type {
  FulfillmentRoute,
  ManufacturingOrderDto,
  MoStatus,
  OperationStatusDto,
  StockItemDto,
} from '../../services/api/types';
import { idempotencyStore } from '../../services/resilience/IdempotencyStore';
import { formatDateTime } from '../../utils/format';
import { useAuth } from '../auth/AuthProvider';
import { PermissionGate } from '../auth/PermissionGate';
import { CompleteMoModal } from './components/CompleteMoModal';
import { CreateMoDrawer } from './components/CreateMoDrawer';
import { MoDetailPanel } from './components/MoDetailPanel';
import { MO_ROUTE_LABELS, MO_STATUS_META } from './manufacturingHelpers';

const STATUS_FILTERS: Array<{ value: MoStatus | 'ALL'; labelAr: string }> = [
  { value: 'ALL', labelAr: 'الكل' },
  { value: 'PLANNED', labelAr: 'مخطط' },
  { value: 'IN_PROGRESS', labelAr: 'قيد التجميع' },
  { value: 'DONE', labelAr: 'مكتمل (بالورشة)' },
  { value: 'TRANSFERRED', labelAr: 'مُرحّل للمعرض' },
  { value: 'CANCELLED', labelAr: 'ملغى' },
];

const ROUTE_FILTERS: Array<{ value: FulfillmentRoute | 'ALL'; labelAr: string }> = [
  { value: 'ALL', labelAr: 'كل المسارات' },
  { value: 'MTO', labelAr: 'حسب الطلب (MTO)' },
  { value: 'MTS', labelAr: 'للمعرض (MTS)' },
];

export const ManufacturingPage: React.FC = () => {
  const api = useErpApi();
  const navigate = useNavigate();
  const { id: routeMoId } = useParams<{ id?: string }>();
  const { session, hasPermission, notifyApiError } = useAuth();

  const canAccessManufacturing = hasPermission(['mo.create', 'mo.complete']);

  const [mos, setMos] = useState<ManufacturingOrderDto[]>([]);
  const [fridgeStock, setFridgeStock] = useState<StockItemDto[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorAr, setErrorAr] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<MoStatus | 'ALL'>('ALL');
  const [routeFilter, setRouteFilter] = useState<FulfillmentRoute | 'ALL'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [hasUnresolvedOp, setHasUnresolvedOp] = useState(() =>
    idempotencyStore
      .getUnresolvedOperations()
      .some((r) => r.operationId.startsWith('manufacturing.')),
  );

  const [createOpen, setCreateOpen] = useState(false);
  const [completeMo, setCompleteMo] = useState<ManufacturingOrderDto | null>(null);

  useEffect(() => {
    return idempotencyStore.subscribe(() => {
      setHasUnresolvedOp(
        idempotencyStore
          .getUnresolvedOperations()
          .some((r) => r.operationId.startsWith('manufacturing.')),
      );
    });
  }, []);

  const loadManufacturingWorkspace = useCallback(async () => {
    if (!canAccessManufacturing) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setErrorAr(null);
    try {
      const [mosRes, stockRes] = await Promise.all([
        api.listManufacturingOrders(),
        api.listStock({ category: 'FINISHED_FRIDGE' }),
      ]);
      setMos(mosRes.data);
      setFridgeStock(stockRes.data);
    } catch (err) {
      if (notifyApiError(err)) return;
      setErrorAr(isErpApiError(err) ? err.messageAr : 'تعذر تحميل أوامر التصنيع.');
    } finally {
      setIsLoading(false);
    }
  }, [api, canAccessManufacturing, notifyApiError]);

  useEffect(() => {
    void loadManufacturingWorkspace();
  }, [loadManufacturingWorkspace, session?.userId]);

  useEffect(() => {
    const onFocus = () => {
      void loadManufacturingWorkspace();
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [loadManufacturingWorkspace]);

  const filteredMos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return mos.filter((mo) => {
      if (statusFilter !== 'ALL' && mo.status !== statusFilter) return false;
      if (routeFilter !== 'ALL' && mo.routeOrigin !== routeFilter) return false;
      if (!q) return true;
      return (
        mo.moNumber.toLowerCase().includes(q) ||
        mo.productNameAr.toLowerCase().includes(q) ||
        (mo.linkedOrderNumber && mo.linkedOrderNumber.toLowerCase().includes(q)) ||
        (mo.customerNameAr && mo.customerNameAr.toLowerCase().includes(q)) ||
        (mo.assignedSerial && mo.assignedSerial.toLowerCase().includes(q))
      );
    });
  }, [mos, statusFilter, routeFilter, searchQuery]);

  const activeMo = useMemo(() => {
    if (routeMoId) {
      const matched = mos.find((m) => m.id === routeMoId);
      if (matched) return matched;
    }
    return filteredMos[0] ?? mos[0] ?? null;
  }, [mos, filteredMos, routeMoId]);

  const handleMoUpdated = useCallback(
    async (saved: ManufacturingOrderDto) => {
      await loadManufacturingWorkspace();
      if (saved.id && saved.id !== routeMoId) {
        navigate(`/manufacturing/${saved.id}`, { replace: true });
      }
    },
    [loadManufacturingWorkspace, navigate, routeMoId],
  );

  const handleRecovered = useCallback(
    async (status?: OperationStatusDto) => {
      await loadManufacturingWorkspace();
      if (status?.state === 'SUCCEEDED' && status.resultRef?.id) {
        if (status.resultRef.type.startsWith('MO')) {
          navigate(`/manufacturing/${status.resultRef.id}`, { replace: true });
        }
      }
    },
    [loadManufacturingWorkspace, navigate],
  );

  if (!canAccessManufacturing) {
    return (
      <div className="rounded-xl border border-[#DC2626]/30 bg-white p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-lg bg-[#DC2626]/10 text-[#DC2626]">
          <ShieldAlert className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="mt-3 text-lg font-bold text-[#0F172A]">
          ليس لديك صلاحية أوامر التصنيع والتجميع
        </h1>
        <p className="mt-1 text-sm text-[#64748B]">
          حسابك الحالي لا يملك صلاحية الوصول إلى طابور الورشة وإدارة التصنيع.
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
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-[#0F172A]">أوامر التصنيع والتجميع</h1>
          <p className="mt-0.5 text-sm text-[#64748B]">
            طابور الورشة، خطوات التشغيل، تعيين السيريال ولوطات المكونات، والترحيل للمعرض
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadManufacturingWorkspace()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2 text-sm font-semibold text-[#64748B] hover:border-[#0F766E] hover:text-[#0F766E]"
          >
            <RefreshCw
              className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>تحديث</span>
          </button>

          <PermissionGate permission="mo.create">
            <button
              type="button"
              disabled={hasUnresolvedOp}
              onClick={() => setCreateOpen(true)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#0F766E] px-4 py-2 text-sm font-bold text-white hover:bg-[#115E59] disabled:opacity-50"
            >
              <Factory className="h-4 w-4" aria-hidden="true" />
              <span>أمر تصنيع للمعرض</span>
            </button>
          </PermissionGate>
        </div>
      </div>

      <OperationRecoveryBanner onRecovered={(status) => void handleRecovered(status)} />

      {/* Search & Filters */}
      <div className="space-y-3 rounded-xl border border-[#E2E8F0] bg-white p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative flex-1 lg:max-w-sm">
            <Search
              className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-[#64748B]"
              aria-hidden="true"
            />
            <input
              id="manufacturing-search-input"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="بحث برقم الأمر أو الموديل أو الطلب أو السيريال..."
              className="min-h-[44px] w-full rounded-lg border border-[#E2E8F0] bg-white pr-9 pl-3 text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {ROUTE_FILTERS.map((opt) => {
              const active = routeFilter === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setRouteFilter(opt.value)}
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

        <div className="flex flex-wrap items-center gap-1.5 border-t border-[#E2E8F0] pt-3">
          {STATUS_FILTERS.map((opt) => {
            const active = statusFilter === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => setStatusFilter(opt.value)}
                className={`min-h-[36px] rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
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

      <DataStateContainer
        isLoading={isLoading && mos.length === 0}
        error={errorAr}
        isEmpty={!isLoading && !errorAr && filteredMos.length === 0}
        emptyTitleAr="لا توجد أوامر تصنيع مطابقة"
        emptySubtitleAr="يمكنك إصدار أمر تصنيع داخلي للمعرض أو تأكيد طلب تصنيع حسب الطلب (MTO)."
        onRetry={() => void loadManufacturingWorkspace()}
      >
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Queue List Column */}
          <div className="min-w-0 lg:col-span-5">
            <section
              aria-label="طابور أوامر التصنيع"
              className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white"
            >
              <div className="border-b border-[#E2E8F0] px-4 py-3 text-xs font-bold text-[#64748B]">
                أوامر التصنيع ({filteredMos.length})
              </div>
              <ul className="divide-y divide-[#E2E8F0]">
                {filteredMos.map((mo) => {
                  const isSelected = activeMo?.id === mo.id;
                  const meta = MO_STATUS_META[mo.status];
                  const doneCount = mo.workOrders.filter((w) => w.status === 'DONE').length;

                  return (
                    <li key={mo.id}>
                      <button
                        type="button"
                        onClick={() => navigate(`/manufacturing/${mo.id}`)}
                        className={`flex w-full flex-col gap-1.5 px-4 py-3.5 text-right transition-colors ${
                          isSelected ? 'bg-[#0F766E]/10' : 'hover:bg-[#F8FAFC]'
                        }`}
                      >
                        <div className="flex w-full items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2 text-sm font-bold text-[#0F172A]">
                              <LtrText>{mo.moNumber}</LtrText>
                              <span className={`text-xs font-semibold ${meta.textColor}`}>
                                · {meta.labelAr}
                              </span>
                            </div>
                            <div className="mt-0.5 truncate text-xs font-semibold text-[#0F172A]">
                              {mo.productNameAr}
                            </div>
                          </div>

                          <span className="shrink-0 text-[11px] font-semibold text-[#64748B] tabular-nums">
                            {doneCount}/{mo.workOrders.length} خطوات
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748B]">
                          <span>
                            {MO_ROUTE_LABELS[mo.routeOrigin]}
                            {mo.linkedOrderNumber && (
                              <>
                                {' '}
                                · <LtrText>{mo.linkedOrderNumber}</LtrText>
                              </>
                            )}
                            {mo.customerNameAr && ` · ${mo.customerNameAr}`}
                          </span>
                          <span>
                            {mo.assignedSerial ? (
                              <LtrText className="font-semibold text-[#059669]">
                                {mo.assignedSerial}
                              </LtrText>
                            ) : (
                              formatDateTime(mo.createdAt)
                            )}
                          </span>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          </div>

          {/* Detail Column */}
          <div className="min-w-0 lg:col-span-7">
            {activeMo ? (
              <MoDetailPanel
                mo={activeMo}
                hasUnresolvedOperation={hasUnresolvedOp}
                onOpenComplete={(m) => setCompleteMo(m)}
                onMoUpdated={(updated) => void handleMoUpdated(updated)}
              />
            ) : (
              <div className="rounded-xl border border-[#E2E8F0] bg-white p-8 text-center text-sm text-[#64748B]">
                اختر أمر تصنيع من القائمة لعرض خطوات التجميع.
              </div>
            )}
          </div>
        </div>
      </DataStateContainer>

      <CreateMoDrawer
        isOpen={createOpen}
        fridgeStock={fridgeStock}
        onCreated={(mo) => void handleMoUpdated(mo)}
        onClose={() => setCreateOpen(false)}
      />

      <CompleteMoModal
        isOpen={Boolean(completeMo)}
        mo={completeMo}
        onCompleted={(updated) => void handleMoUpdated(updated)}
        onClose={() => setCompleteMo(null)}
      />
    </div>
  );
};
