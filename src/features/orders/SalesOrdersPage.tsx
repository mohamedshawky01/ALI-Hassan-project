import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Plus, RefreshCw, Search, ShieldAlert } from 'lucide-react';
import { DataStateContainer } from '../../components/DataStateContainer';
import { LtrText } from '../../components/LtrText';
import { MoneyDisplay } from '../../components/MoneyDisplay';
import { OperationRecoveryBanner } from '../../components/OperationRecoveryBanner';
import { useErpApi } from '../../services/api/ApiClientContext';
import { isErpApiError } from '../../services/api/errors';
import type {
  CustomerDto,
  ManufacturingOrderDto,
  OperationStatusDto,
  OrderStatus,
  SalesOrderDto,
  StockItemDto,
} from '../../services/api/types';
import { idempotencyStore } from '../../services/resilience/IdempotencyStore';
import { formatDateTime, formatPercent } from '../../utils/format';
import { useAuth } from '../auth/AuthProvider';
import { PermissionGate } from '../auth/PermissionGate';
import { DeliveryHandoverModal } from './components/DeliveryHandoverModal';
import { OrderBuilderDrawer } from './components/OrderBuilderDrawer';
import { OrderDetailPanel } from './components/OrderDetailPanel';
import { RecordPaymentModal } from './components/RecordPaymentModal';
import { ORDER_STATUS_META, PAYMENT_STATUS_META } from './orderHelpers';

const STATUS_FILTERS: Array<{ value: OrderStatus | 'ALL'; labelAr: string }> = [
  { value: 'ALL', labelAr: 'الكل' },
  { value: 'DRAFT', labelAr: 'مسودات' },
  { value: 'CONFIRMED', labelAr: 'مؤكد' },
  { value: 'IN_ASSEMBLY', labelAr: 'قيد التصنيع' },
  { value: 'READY', labelAr: 'جاهز للتسليم' },
  { value: 'DELIVERED', labelAr: 'تم التسليم' },
  { value: 'CANCELLED', labelAr: 'ملغى' },
];

export const SalesOrdersPage: React.FC = () => {
  const api = useErpApi();
  const navigate = useNavigate();
  const { id: routeOrderId } = useParams<{ id?: string }>();
  const { session, hasPermission, notifyApiError } = useAuth();

  const canAccessOrders = hasPermission([
    'order.create',
    'order.confirm',
    'payment.record',
    'order.deliver',
    'order.cancel',
  ]);
  const canViewMargin = hasPermission('margin.view');

  const [orders, setOrders] = useState<SalesOrderDto[]>([]);
  const [customers, setCustomers] = useState<CustomerDto[]>([]);
  const [fridgeStock, setFridgeStock] = useState<StockItemDto[]>([]);
  const [manufacturingOrders, setManufacturingOrders] = useState<ManufacturingOrderDto[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorAr, setErrorAr] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<OrderStatus | 'ALL'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [hasUnresolvedOp, setHasUnresolvedOp] = useState(() =>
    idempotencyStore.getUnresolvedOperations().some((r) => r.operationId.startsWith('orders.')),
  );

  // Drawers & Modals
  const [builderOpen, setBuilderOpen] = useState(false);
  const [editingOrder, setEditingOrder] = useState<SalesOrderDto | null>(null);
  const [paymentOrder, setPaymentOrder] = useState<SalesOrderDto | null>(null);
  const [deliveryOrder, setDeliveryOrder] = useState<SalesOrderDto | null>(null);

  useEffect(() => {
    return idempotencyStore.subscribe(() => {
      setHasUnresolvedOp(
        idempotencyStore.getUnresolvedOperations().some((r) => r.operationId.startsWith('orders.')),
      );
    });
  }, []);

  const loadOrdersWorkspace = useCallback(async () => {
    if (!canAccessOrders) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setErrorAr(null);
    try {
      const [ordersRes, customersRes, stockRes, mosRes] = await Promise.all([
        api.listOrders(),
        api.listCustomers(),
        api.listStock({ category: 'FINISHED_FRIDGE' }),
        api.listManufacturingOrders(),
      ]);
      setOrders(ordersRes.data);
      setCustomers(customersRes.data);
      setFridgeStock(stockRes.data);
      setManufacturingOrders(mosRes.data);
    } catch (err) {
      if (notifyApiError(err)) return;
      setErrorAr(isErpApiError(err) ? err.messageAr : 'تعذر تحميل أوامر البيع وعروض الأسعار.');
    } finally {
      setIsLoading(false);
    }
  }, [api, canAccessOrders, notifyApiError]);

  useEffect(() => {
    void loadOrdersWorkspace();
  }, [loadOrdersWorkspace, session?.userId]);

  useEffect(() => {
    const onFocus = () => {
      void loadOrdersWorkspace();
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [loadOrdersWorkspace]);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((order) => {
      if (statusFilter !== 'ALL' && order.status !== statusFilter) return false;
      if (!q) return true;
      return (
        order.orderNumber.toLowerCase().includes(q) ||
        order.customerNameAr.toLowerCase().includes(q) ||
        order.customerPhone.includes(q)
      );
    });
  }, [orders, statusFilter, searchQuery]);

  const activeOrder = useMemo(() => {
    if (routeOrderId) {
      const matched = orders.find((o) => o.id === routeOrderId);
      if (matched) return matched;
    }
    return filteredOrders[0] ?? orders[0] ?? null;
  }, [orders, filteredOrders, routeOrderId]);

  const handleOrderSavedOrUpdated = useCallback(
    async (saved: SalesOrderDto) => {
      await loadOrdersWorkspace();
      if (saved.id && saved.id !== routeOrderId) {
        navigate(`/orders/${saved.id}`, { replace: true });
      }
    },
    [loadOrdersWorkspace, navigate, routeOrderId],
  );

  const handleRecovered = useCallback(
    async (status?: OperationStatusDto) => {
      await loadOrdersWorkspace();
      if (status?.state === 'SUCCEEDED' && status.resultRef?.id) {
        if (
          status.resultRef.type === 'ORDER' ||
          status.resultRef.type.startsWith('ORDER_')
        ) {
          navigate(`/orders/${status.resultRef.id}`, { replace: true });
        }
      }
    },
    [loadOrdersWorkspace, navigate],
  );

  if (!canAccessOrders) {
    return (
      <div className="rounded-xl border border-[#DC2626]/30 bg-white p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-lg bg-[#DC2626]/10 text-[#DC2626]">
          <ShieldAlert className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="mt-3 text-lg font-bold text-[#0F172A]">
          ليس لديك صلاحية المبيعات وعروض الأسعار
        </h1>
        <p className="mt-1 text-sm text-[#64748B]">
          حسابك الحالي لا يملك صلاحية عرض أو إنشاء أوامر البيع.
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
          <h1 className="text-xl font-bold text-[#0F172A]">المبيعات وعروض الأسعار</h1>
          <p className="mt-0.5 text-sm text-[#64748B]">
            إدارة عروض الأسعار، طلبات المعرض والتصنيع حسب الطلب (MTS/MTO)، العربون، والتسليم
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadOrdersWorkspace()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2 text-sm font-semibold text-[#64748B] hover:border-[#0F766E] hover:text-[#0F766E]"
          >
            <RefreshCw
              className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>تحديث</span>
          </button>

          <PermissionGate permission="order.create">
            <button
              type="button"
              disabled={hasUnresolvedOp}
              onClick={() => {
                setEditingOrder(null);
                setBuilderOpen(true);
              }}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#0F766E] px-4 py-2 text-sm font-bold text-white hover:bg-[#115E59] disabled:opacity-50"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>طلب بيع جديد</span>
            </button>
          </PermissionGate>
        </div>
      </div>

      <OperationRecoveryBanner onRecovered={(status) => void handleRecovered(status)} />

      {/* Search & Status Filters */}
      <div className="flex flex-col gap-3 rounded-xl border border-[#E2E8F0] bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative flex-1 lg:max-w-sm">
          <Search
            className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-[#64748B]"
            aria-hidden="true"
          />
          <input
            id="orders-search-input"
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="بحث برقم الطلب أو اسم العميل أو الهاتف..."
            className="min-h-[44px] w-full rounded-lg border border-[#E2E8F0] bg-white pr-9 pl-3 text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {STATUS_FILTERS.map((opt) => {
            const active = statusFilter === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => setStatusFilter(opt.value)}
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

      <DataStateContainer
        isLoading={isLoading && orders.length === 0}
        error={errorAr}
        isEmpty={!isLoading && !errorAr && filteredOrders.length === 0}
        emptyTitleAr="لا توجد أوامر بيع مطابقة"
        emptySubtitleAr="ابدأ بإنشاء عرض سعر أو طلب بيع جديد لعميل المعرض."
        onRetry={() => void loadOrdersWorkspace()}
      >
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Orders List Column */}
          <div className="min-w-0 lg:col-span-5">
            <section
              aria-label="قائمة أوامر البيع"
              className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white"
            >
              <div className="border-b border-[#E2E8F0] px-4 py-3 text-xs font-bold text-[#64748B]">
                الطلبات ({filteredOrders.length})
              </div>
              <ul className="divide-y divide-[#E2E8F0]">
                {filteredOrders.map((order) => {
                  const isSelected = activeOrder?.id === order.id;
                  const meta = ORDER_STATUS_META[order.status];
                  const payMeta = PAYMENT_STATUS_META[order.paymentStatus];
                  const routesLabel = order.lines.some((l) => l.fulfillmentRoute === 'MTO')
                    ? 'تصنيع حسب الطلب (MTO)'
                    : 'متاح بالمعرض (MTS)';

                  return (
                    <li key={order.id}>
                      <button
                        type="button"
                        onClick={() => navigate(`/orders/${order.id}`)}
                        className={`flex w-full flex-col gap-2 px-4 py-3.5 text-right transition-colors ${
                          isSelected ? 'bg-[#0F766E]/10' : 'hover:bg-[#F8FAFC]'
                        }`}
                      >
                        <div className="flex w-full items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2 text-sm font-bold text-[#0F172A]">
                              <LtrText>{order.orderNumber}</LtrText>
                              <span className={`text-xs font-semibold ${meta.textColor}`}>
                                · {meta.labelAr}
                              </span>
                            </div>
                            <div className="mt-0.5 truncate text-xs font-semibold text-[#0F172A]">
                              {order.customerNameAr}
                            </div>
                          </div>

                          <div className="shrink-0 text-left">
                            <div className="text-sm font-bold text-[#0F766E]">
                              <MoneyDisplay amount={order.grandTotalInclVatEgp} />
                            </div>
                            <div className={`text-[11px] font-semibold ${payMeta.textColor}`}>
                              {payMeta.labelAr}
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748B]">
                          <span>
                            {routesLabel} · {formatDateTime(order.createdAt)}
                          </span>
                          {canViewMargin && order.totalMarginPercent !== undefined && (
                            <span
                              data-testid="order-list-margin"
                              className="font-semibold text-[#059669]"
                            >
                              هامش: <LtrText mono={false}>{formatPercent(order.totalMarginPercent)}</LtrText>
                            </span>
                          )}
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          </div>

          {/* Active Order Detail Column */}
          <div className="min-w-0 lg:col-span-7">
            {activeOrder ? (
              <OrderDetailPanel
                order={activeOrder}
                linkedMos={manufacturingOrders}
                hasUnresolvedOperation={hasUnresolvedOp}
                onEditDraft={(ord) => {
                  setEditingOrder(ord);
                  setBuilderOpen(true);
                }}
                onOpenPayment={(ord) => setPaymentOrder(ord)}
                onOpenDelivery={(ord) => setDeliveryOrder(ord)}
                onOrderUpdated={(updated) => void handleOrderSavedOrUpdated(updated)}
              />
            ) : (
              <div className="rounded-xl border border-[#E2E8F0] bg-white p-8 text-center text-sm text-[#64748B]">
                اختر طلباً من القائمة لعرض تفاصيله.
              </div>
            )}
          </div>
        </div>
      </DataStateContainer>

      <OrderBuilderDrawer
        isOpen={builderOpen}
        editingOrder={editingOrder}
        customers={customers}
        fridgeStock={fridgeStock}
        onCustomerCreated={(newCust) => setCustomers((prev) => [newCust, ...prev])}
        onSaved={(saved) => void handleOrderSavedOrUpdated(saved)}
        onClose={() => setBuilderOpen(false)}
      />

      <RecordPaymentModal
        isOpen={Boolean(paymentOrder)}
        order={paymentOrder}
        onSuccess={(updated) => void handleOrderSavedOrUpdated(updated)}
        onClose={() => setPaymentOrder(null)}
      />

      <DeliveryHandoverModal
        isOpen={Boolean(deliveryOrder)}
        order={deliveryOrder}
        fridgeStock={fridgeStock}
        onDelivered={(updated) => void handleOrderSavedOrUpdated(updated)}
        onClose={() => setDeliveryOrder(null)}
      />
    </div>
  );
};
