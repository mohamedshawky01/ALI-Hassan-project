import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  CheckCircle2,
  Clock,
  PackageCheck,
  RefreshCw,
  ShieldAlert,
  Truck,
} from 'lucide-react';
import { DataStateContainer } from '../../components/DataStateContainer';
import { LtrText } from '../../components/LtrText';
import { MoneyDisplay } from '../../components/MoneyDisplay';
import { OperationRecoveryBanner } from '../../components/OperationRecoveryBanner';
import { useErpApi } from '../../services/api/ApiClientContext';
import { isErpApiError } from '../../services/api/errors';
import type {
  OperationStatusDto,
  PurchaseOrderDto,
  StockItemDto,
  SupplierDto,
} from '../../services/api/types';
import { idempotencyStore } from '../../services/resilience/IdempotencyStore';
import { formatDate } from '../../utils/format';
import { useAuth } from '../auth/AuthProvider';
import { PermissionGate } from '../auth/PermissionGate';
import { CreatePoDrawer } from './components/CreatePoDrawer';
import { ReceivePoModal } from './components/ReceivePoModal';
import { PO_STATUS_LABELS_AR, isPoReceivable, remainingQty } from './purchasesHelpers';

function statusIcon(status: PurchaseOrderDto['status']) {
  if (status === 'RECEIVED') return <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />;
  if (status === 'PARTIAL_RECEIVED') return <PackageCheck className="h-3.5 w-3.5" aria-hidden="true" />;
  if (status === 'DRAFT') return <Clock className="h-3.5 w-3.5" aria-hidden="true" />;
  return <Truck className="h-3.5 w-3.5" aria-hidden="true" />;
}

function statusClass(status: PurchaseOrderDto['status']): string {
  if (status === 'RECEIVED') return 'text-[#059669]';
  if (status === 'PARTIAL_RECEIVED') return 'text-[#0F766E]';
  if (status === 'DRAFT') return 'text-[#64748B]';
  return 'text-[#D97706]';
}

export const PurchasesPage: React.FC = () => {
  const api = useErpApi();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { session, hasPermission, notifyApiError } = useAuth();

  const canAccessPurchases = hasPermission(['po.create', 'po.receive']);
  const canCreatePo = hasPermission('po.create');

  const [purchases, setPurchases] = useState<PurchaseOrderDto[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierDto[]>([]);
  const [components, setComponents] = useState<StockItemDto[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorAr, setErrorAr] = useState<string | null>(null);
  const [hasUnresolvedOp, setHasUnresolvedOp] = useState(() =>
    idempotencyStore.getUnresolvedOperations().some((r) => r.operationId.startsWith('purchases.')),
  );

  const [createOpen, setCreateOpen] = useState(false);
  const [initialProductId, setInitialProductId] = useState<string | undefined>(undefined);
  const [receivePo, setReceivePo] = useState<PurchaseOrderDto | null>(null);

  useEffect(() => {
    return idempotencyStore.subscribe(() => {
      setHasUnresolvedOp(
        idempotencyStore
          .getUnresolvedOperations()
          .some((r) => r.operationId.startsWith('purchases.')),
      );
    });
  }, []);

  const load = useCallback(async () => {
    if (!canAccessPurchases) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setErrorAr(null);
    try {
      const [poRes, suppliersRes, stockRes] = await Promise.all([
        api.listPurchases(),
        api.listSuppliers(),
        api.listStock({ category: 'RAW_COMPONENT' }),
      ]);
      setPurchases(poRes.data);
      setSuppliers(suppliersRes.data);
      setComponents(stockRes.data);
    } catch (err) {
      if (notifyApiError(err)) return;
      setErrorAr(isErpApiError(err) ? err.messageAr : 'تعذر تحميل أوامر الشراء والموردين.');
    } finally {
      setIsLoading(false);
    }
  }, [api, canAccessPurchases, notifyApiError]);

  useEffect(() => {
    void load();
  }, [load, session?.userId]);

  useEffect(() => {
    if (searchParams.get('newPo') === '1' && canCreatePo) {
      setInitialProductId(searchParams.get('productId') ?? undefined);
      setCreateOpen(true);
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams, canCreatePo]);

  const summary = useMemo(() => {
    const open = purchases.filter((po) => po.status === 'SENT' || po.status === 'PARTIAL_RECEIVED');
    return {
      openCount: open.length,
      totalOpenValue: open.reduce((acc, po) => acc + po.totalAmountEgp, 0),
      receivedCount: purchases.filter((po) => po.status === 'RECEIVED').length,
    };
  }, [purchases]);

  const handleRecovered = useCallback(
    async (_status?: OperationStatusDto) => {
      await load();
    },
    [load],
  );

  if (!canAccessPurchases) {
    return (
      <div className="rounded-xl border border-[#DC2626]/30 bg-white p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-lg bg-[#DC2626]/10 text-[#DC2626]">
          <ShieldAlert className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="mt-3 text-lg font-bold text-[#0F172A]">
          ليس لديك صلاحية المشتريات والاستلام
        </h1>
        <p className="mt-1 text-sm text-[#64748B]">
          حسابك الحالي لا يملك صلاحية إنشاء أو استلام أوامر الشراء.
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
          <h1 className="text-xl font-bold text-[#0F172A]">المشتريات والاستلام</h1>
          <p className="mt-0.5 text-sm text-[#64748B]">
            أوامر شراء المكونات، استلام الشحنات بأرقام اللوط، وتغذية مخزون الورشة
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

          <PermissionGate permission="po.create">
            <button
              type="button"
              disabled={hasUnresolvedOp}
              onClick={() => {
                setInitialProductId(undefined);
                setCreateOpen(true);
              }}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#0F766E] px-4 py-2 text-sm font-bold text-white hover:bg-[#115E59] disabled:opacity-50"
            >
              <Truck className="h-4 w-4" aria-hidden="true" />
              <span>أمر شراء جديد</span>
            </button>
          </PermissionGate>
        </div>
      </div>

      <OperationRecoveryBanner onRecovered={(status) => void handleRecovered(status)} />

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
          <div className="text-xs font-semibold text-[#64748B]">أوامر شراء مفتوحة</div>
          <div className="mt-1 text-2xl font-bold tabular-nums text-[#0F172A]">
            {summary.openCount}
          </div>
        </div>
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
          <div className="text-xs font-semibold text-[#64748B]">قيمة المفتوح (من الخادم)</div>
          <div className="mt-1 text-2xl font-bold text-[#0F172A]">
            <MoneyDisplay amount={summary.totalOpenValue} />
          </div>
        </div>
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
          <div className="text-xs font-semibold text-[#64748B]">شحنات مستلمة بالكامل</div>
          <div className="mt-1 text-2xl font-bold tabular-nums text-[#059669]">
            {summary.receivedCount}
          </div>
        </div>
      </div>

      <DataStateContainer
        isLoading={isLoading && purchases.length === 0}
        error={errorAr}
        isEmpty={!isLoading && !errorAr && purchases.length === 0}
        emptyTitleAr="لا توجد أوامر شراء"
        emptySubtitleAr="ابدأ بإنشاء أمر شراء لمكونات التبريد من أحد الموردين."
        onRetry={() => void load()}
      >
        <div className="space-y-3">
          {purchases.map((po) => {
            const receivable = isPoReceivable(po);
            return (
              <section
                key={po.id}
                aria-label={`أمر شراء ${po.poNumber}`}
                className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white"
              >
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E2E8F0] px-4 py-3.5">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-sm font-bold text-[#0F172A]">
                        <LtrText>{po.poNumber}</LtrText>
                      </h2>
                      <span
                        className={`inline-flex items-center gap-1 text-xs font-semibold ${statusClass(po.status)}`}
                      >
                        {statusIcon(po.status)}
                        {PO_STATUS_LABELS_AR[po.status]}
                      </span>
                    </div>
                    <div className="mt-0.5 text-xs text-[#64748B]">
                      {po.supplierNameAr} · متوقع {formatDate(po.expectedDate)}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <div className="text-left">
                      <div className="text-xs text-[#64748B]">الإجمالي</div>
                      <MoneyDisplay amount={po.totalAmountEgp} className="text-sm font-bold text-[#0F172A]" />
                    </div>

                    {receivable && (
                      <PermissionGate permission="po.receive">
                        <button
                          type="button"
                          disabled={hasUnresolvedOp}
                          onClick={() => setReceivePo(po)}
                          className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#0F766E] px-4 py-2 text-sm font-bold text-white hover:bg-[#115E59] disabled:opacity-50"
                        >
                          <PackageCheck className="h-4 w-4" aria-hidden="true" />
                          <span>استلام الشحنة</span>
                        </button>
                      </PermissionGate>
                    )}
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-right text-sm">
                    <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#64748B]">
                      <tr>
                        <th className="px-4 py-2">المكوّن</th>
                        <th className="px-3 py-2">التتبع</th>
                        <th className="px-3 py-2">مطلوب</th>
                        <th className="px-3 py-2">مستلم</th>
                        <th className="px-3 py-2">متبقٍ</th>
                        <th className="px-3 py-2">تكلفة الوحدة</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {po.lines.map((line) => (
                        <tr key={line.lineId}>
                          <td className="px-4 py-2.5 font-semibold text-[#0F172A]">
                            {line.productNameAr}
                          </td>
                          <td className="px-3 py-2.5 text-xs text-[#64748B]">
                            {line.trackingType === 'LOT' ? 'لوط' : 'بدون تتبع'}
                          </td>
                          <td className="px-3 py-2.5 tabular-nums">{line.orderedQty}</td>
                          <td className="px-3 py-2.5 tabular-nums">{line.receivedQty}</td>
                          <td className="px-3 py-2.5 tabular-nums font-semibold">
                            {remainingQty(line)}
                          </td>
                          <td className="px-3 py-2.5">
                            <MoneyDisplay amount={line.unitCostEgp} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            );
          })}
        </div>
      </DataStateContainer>

      <CreatePoDrawer
        isOpen={createOpen}
        suppliers={suppliers}
        components={components}
        initialProductId={initialProductId}
        onCreated={(po) => {
          void load();
          navigate(`/purchases?received=${encodeURIComponent(po.poNumber)}`, { replace: true });
        }}
        onClose={() => setCreateOpen(false)}
      />

      <ReceivePoModal
        isOpen={Boolean(receivePo)}
        po={receivePo}
        onReceived={() => void load()}
        onClose={() => setReceivePo(null)}
      />
    </div>
  );
};
