import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { RefreshCw, ShieldAlert } from 'lucide-react';
import { DataStateContainer } from '../../components/DataStateContainer';
import { OperationRecoveryBanner } from '../../components/OperationRecoveryBanner';
import { PrintDocumentModal } from '../../components/PrintDocumentModal';
import { ScannerSerialSelector } from '../../components/ScannerSerialSelector';
import { useErpApi } from '../../services/api/ApiClientContext';
import { isErpApiError } from '../../services/api/errors';
import type {
  CashSaleReceiptDto,
  CashSaleTotalsDto,
  CustomerDto,
  OperationStatusDto,
  PaymentMethod,
  SerialUnitDto,
  StockItemDto,
} from '../../services/api/types';
import { idempotencyStore } from '../../services/resilience/IdempotencyStore';
import { RequestSequencer } from '../../services/resilience/RequestSequencer';
import { useAuth } from '../auth/AuthProvider';
import {
  buildCalculatePayload,
  buildFinalizePayloadWithoutKey,
  CASH_SALE_FINALIZE_OP_ID,
  EMPTY_BUYER_DRAFT,
  type BuyerDraft,
  type CartDraftLine,
} from './cashSaleHelpers';
import { CashSaleCartPanel } from './components/CashSaleCartPanel';
import { CheckoutSummaryPanel } from './components/CheckoutSummaryPanel';
import { RecentCashSalesList } from './components/RecentCashSalesList';
import { ReturnCreditNoteDrawer } from '../orders/components/ReturnCreditNoteDrawer';
import { SerialConflictDialog } from './components/SerialConflictDialog';

export const CashSalePage: React.FC = () => {
  const api = useErpApi();
  const { session, reauthRequired, hasPermission, notifyApiError } = useAuth();
  const canSell = hasPermission('sale.create');
  const canReturn = hasPermission('returns.create');

  // Workspace reference data
  const [stockItems, setStockItems] = useState<StockItemDto[]>([]);
  const [customers, setCustomers] = useState<CustomerDto[]>([]);
  const [recentSales, setRecentSales] = useState<CashSaleReceiptDto[]>([]);
  const [isLoadingInitial, setIsLoadingInitial] = useState(true);
  const [initialErrorAr, setInitialErrorAr] = useState<string | null>(null);

  // Preserved draft state (retained across 401 re-auth)
  const [cartLines, setCartLines] = useState<CartDraftLine[]>([]);
  const [orderDiscountText, setOrderDiscountText] = useState('');
  const [buyer, setBuyer] = useState<BuyerDraft>(EMPTY_BUYER_DRAFT);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('CASH');
  const [amountPaidCustomText, setAmountPaidCustomText] = useState('');
  const [approvalToken, setApprovalToken] = useState('');

  // Server calculation & finalize states
  const calcSequencerRef = useRef(new RequestSequencer());
  const [totals, setTotals] = useState<CashSaleTotalsDto | null>(null);
  const [isCalculating, setIsCalculating] = useState(false);
  const [calcErrorAr, setCalcErrorAr] = useState<string | null>(null);
  const [isFinalizing, setIsFinalizing] = useState(false);
  const [submitErrorAr, setSubmitErrorAr] = useState<string | null>(null);
  const [hasUnresolvedOp, setHasUnresolvedOp] = useState(() =>
    idempotencyStore
      .getUnresolvedOperations()
      .some((r) => r.operationId === CASH_SALE_FINALIZE_OP_ID),
  );

  // Dialogs & modals
  const [conflictState, setConflictState] = useState<{
    open: boolean;
    serials: string[];
    messageAr: string;
  }>({ open: false, serials: [], messageAr: '' });
  const [printModalReceipt, setPrintModalReceipt] = useState<CashSaleReceiptDto | null>(null);
  const [returnDrawerFor, setReturnDrawerFor] = useState<CashSaleReceiptDto | null>(null);

  const prevUserIdRef = useRef<string | null>(null);

  useEffect(() => {
    return idempotencyStore.subscribe(() => {
      setHasUnresolvedOp(
        idempotencyStore
          .getUnresolvedOperations()
          .some((r) => r.operationId === CASH_SALE_FINALIZE_OP_ID),
      );
    });
  }, []);

  // Only reset draft if a DIFFERENT user logs in (never on 401 re-auth by same user)
  useEffect(() => {
    const currentUserId = session?.userId ?? null;
    if (
      prevUserIdRef.current !== null &&
      currentUserId !== null &&
      prevUserIdRef.current !== currentUserId
    ) {
      setCartLines([]);
      setTotals(null);
      setOrderDiscountText('');
      setBuyer(EMPTY_BUYER_DRAFT);
      setPaymentMethod('CASH');
      setAmountPaidCustomText('');
      setApprovalToken('');
      setCalcErrorAr(null);
      setSubmitErrorAr(null);
    }
    if (currentUserId !== null) {
      prevUserIdRef.current = currentUserId;
    }
  }, [session?.userId]);

  const loadWorkspaceData = useCallback(async () => {
    if (!canSell) {
      setIsLoadingInitial(false);
      return;
    }
    setIsLoadingInitial(true);
    setInitialErrorAr(null);
    try {
      const [stockRes, custRes, salesRes] = await Promise.all([
        api.listStock({ category: 'FINISHED_FRIDGE' }),
        api.listCustomers(),
        api.listCashSales(),
      ]);
      setStockItems(stockRes.data);
      setCustomers(custRes.data);
      setRecentSales(salesRes.data);
    } catch (err) {
      if (notifyApiError(err)) return;
      setInitialErrorAr(
        isErpApiError(err) ? err.messageAr : 'تعذر تحميل بيانات المعرض والمبيعات النقدية.',
      );
    } finally {
      setIsLoadingInitial(false);
    }
  }, [api, canSell, notifyApiError]);

  useEffect(() => {
    void loadWorkspaceData();
  }, [loadWorkspaceData, session?.userId]);

  const availableShowroomSerials = useMemo<SerialUnitDto[]>(() => {
    const units: SerialUnitDto[] = [];
    for (const item of stockItems) {
      if (!item.availableSerials) continue;
      for (const unit of item.availableSerials) {
        if (unit.location === 'SHOWROOM') {
          units.push(unit);
        }
      }
    }
    return units;
  }, [stockItems]);

  const selectedSerials = useMemo(() => cartLines.map((l) => l.serial), [cartLines]);

  const runServerCalculation = useCallback(
    async (linesToCalc: CartDraftLine[], orderDiscText: string) => {
      if (linesToCalc.length === 0) {
        calcSequencerRef.current.cancelAll();
        setTotals(null);
        setCalcErrorAr(null);
        setIsCalculating(false);
        return;
      }

      setIsCalculating(true);
      setCalcErrorAr(null);
      const payload = buildCalculatePayload(linesToCalc, orderDiscText);
      const result = await calcSequencerRef.current.run(() => api.calculateCashSale(payload));

      if (result.status === 'superseded') {
        return;
      }

      setIsCalculating(false);
      if (result.status === 'ok') {
        setTotals(result.data.data);
        setCalcErrorAr(null);
        return;
      }

      const err = result.error;
      if (notifyApiError(err)) {
        return;
      }

      if (
        isErpApiError(err) &&
        (err.code === 'SERIAL_ALREADY_SOLD' || err.code === 'SERIAL_NOT_AVAILABLE')
      ) {
        setConflictState({
          open: true,
          serials: linesToCalc.map((l) => l.serial),
          messageAr: err.messageAr,
        });
        return;
      }

      setCalcErrorAr(
        isErpApiError(err) ? err.messageAr : 'تعذر احتساب إجمالي الفاتورة من الخادم.',
      );
    },
    [api, notifyApiError],
  );

  useEffect(() => {
    if (!canSell) return;
    void runServerCalculation(cartLines, orderDiscountText);
  }, [canSell, cartLines, orderDiscountText, runServerCalculation]);

  const wasReauthRef = useRef(reauthRequired);
  useEffect(() => {
    if (wasReauthRef.current && !reauthRequired && canSell && cartLines.length > 0 && !totals) {
      void runServerCalculation(cartLines, orderDiscountText);
    }
    wasReauthRef.current = reauthRequired;
  }, [reauthRequired, canSell, cartLines, totals, orderDiscountText, runServerCalculation]);

  useEffect(() => {
    const sequencer = calcSequencerRef.current;
    return () => {
      sequencer.cancelAll();
    };
  }, []);

  const clearDraft = useCallback(() => {
    setCartLines([]);
    setTotals(null);
    setOrderDiscountText('');
    setBuyer(EMPTY_BUYER_DRAFT);
    setPaymentMethod('CASH');
    setAmountPaidCustomText('');
    setApprovalToken('');
    setCalcErrorAr(null);
    setSubmitErrorAr(null);
  }, []);

  const handleSelectSerial = (unit: SerialUnitDto) => {
    setSubmitErrorAr(null);
    setCartLines((prev) => {
      if (prev.some((l) => l.serial.toUpperCase() === unit.serial.toUpperCase())) {
        return prev;
      }
      return [
        ...prev,
        {
          productId: unit.productId,
          serial: unit.serial,
          productNameAr: unit.productNameAr,
          sizeVariant: unit.sizeVariant,
        },
      ];
    });
  };

  const handleResolveUnknownSerial = async (serial: string): Promise<string | null> => {
    try {
      const res = await api.lookupSerial(serial);
      const unit = res.data;
      if (unit.location === 'SOLD') {
        return `السيريال ${unit.serial} تم بيعه مسبقاً ولا يمكن بيعه مرة أخرى.`;
      }
      if (unit.location === 'WORKSHOP') {
        return `السيريال ${unit.serial} ما زال بالورشة ولم يتم ترحيله للمعرض بعد.`;
      }
      if (unit.location !== 'SHOWROOM') {
        return `السيريال ${unit.serial} في حالة (${unit.location}) وغير متاح للبيع بالمعرض.`;
      }
      return null;
    } catch (err) {
      if (notifyApiError(err)) return null;
      return isErpApiError(err) ? err.messageAr : null;
    }
  };

  const handleUpdateLineDiscount = (serial: string, discountPercent?: number) => {
    setSubmitErrorAr(null);
    setCartLines((prev) =>
      prev.map((line) =>
        line.serial.toUpperCase() === serial.toUpperCase()
          ? { ...line, discountPercent }
          : line,
      ),
    );
  };

  const handleRemoveLine = (serial: string) => {
    setSubmitErrorAr(null);
    setCartLines((prev) =>
      prev.filter((line) => line.serial.toUpperCase() !== serial.toUpperCase()),
    );
  };

  const handleSelectCustomer = (customerId: string) => {
    if (!customerId) return;
    const customer = customers.find((c) => c.id === customerId);
    if (!customer) return;
    setBuyer({
      customerNameAr: customer.nameAr,
      customerPhone: customer.phone ?? '',
      customerTaxId: customer.taxId ?? '',
      customerNationalId: customer.nationalId ?? '',
    });
  };

  const handleFinalize = async () => {
    if (!totals || isFinalizing || isCalculating || hasUnresolvedOp) return;
    setSubmitErrorAr(null);
    setIsFinalizing(true);

    const payloadWithoutKey = buildFinalizePayloadWithoutKey({
      lines: cartLines,
      orderDiscountText,
      totals,
      buyer,
      paymentMethod,
      amountPaidCustomText,
      approvalToken,
    });

    const idempotencyKey = idempotencyStore.getOrCreateKey(
      CASH_SALE_FINALIZE_OP_ID,
      payloadWithoutKey,
      'إتمام بيع نقدي بالمعرض',
    );
    idempotencyStore.markInFlight(CASH_SALE_FINALIZE_OP_ID);

    try {
      const res = await api.finalizeCashSale({
        ...payloadWithoutKey,
        idempotencyKey,
      });
      idempotencyStore.markResolved(CASH_SALE_FINALIZE_OP_ID);
      clearDraft();
      setPrintModalReceipt(res.data);
      await loadWorkspaceData();
    } catch (err) {
      if (notifyApiError(err)) {
        // Re-auth required: clear IN_FLIGHT flag while preserving cart & buyer drafts
        idempotencyStore.markResolved(CASH_SALE_FINALIZE_OP_ID);
        return;
      }

      if (
        isErpApiError(err) &&
        (err.code === 'SERIAL_ALREADY_SOLD' || err.code === 'SERIAL_NOT_AVAILABLE')
      ) {
        idempotencyStore.markResolved(CASH_SALE_FINALIZE_OP_ID);
        setConflictState({
          open: true,
          serials: cartLines.map((l) => l.serial),
          messageAr: err.messageAr,
        });
        return;
      }

      if (
        (isErpApiError(err) && (err.isTimeoutOrNetwork || err.code === 'UNKNOWN')) ||
        !isErpApiError(err)
      ) {
        idempotencyStore.markUnknownOutcome(CASH_SALE_FINALIZE_OP_ID, 'إتمام بيع نقدي بالمعرض');
        setSubmitErrorAr(
          'انقطع الاتصال قبل تأكيد الحفظ. يتم الآن التحقق من حالة الفاتورة تلقائياً دون إعادة الإرسال.',
        );
        return;
      }

      idempotencyStore.markResolved(CASH_SALE_FINALIZE_OP_ID);
      setSubmitErrorAr(err.messageAr);
      if (err.code === 'CONFLICT_STALE_VERSION') {
        void runServerCalculation(cartLines, orderDiscountText);
      }
    } finally {
      setIsFinalizing(false);
    }
  };

  const handleRecoveredOperation = useCallback(
    async (status?: OperationStatusDto) => {
      try {
        const [stockRes, salesRes] = await Promise.all([
          api.listStock({ category: 'FINISHED_FRIDGE' }),
          api.listCashSales(),
        ]);
        setStockItems(stockRes.data);
        setRecentSales(salesRes.data);

        if (status?.state === 'SUCCEEDED' && status.resultRef?.type === 'CASH_SALE') {
          const recovered = salesRes.data.find((r) => r.id === status.resultRef?.id);
          clearDraft();
          if (recovered) {
            setPrintModalReceipt(recovered);
          }
        }
      } catch {
        // Recovery banner handles transient reload failures
      }
    },
    [api, clearDraft],
  );

  const handleResolveConflictAndRefresh = async () => {
    setConflictState((prev) => ({ ...prev, open: false }));
    try {
      const stockRes = await api.listStock({ category: 'FINISHED_FRIDGE' });
      setStockItems(stockRes.data);
      const liveShowroomSet = new Set<string>();
      for (const item of stockRes.data) {
        for (const unit of item.availableSerials ?? []) {
          if (unit.location === 'SHOWROOM') {
            liveShowroomSet.add(unit.serial.toUpperCase());
          }
        }
      }
      setCartLines((prev) => prev.filter((line) => liveShowroomSet.has(line.serial.toUpperCase())));
      setSubmitErrorAr(null);
    } catch (err) {
      notifyApiError(err);
    }
  };

  if (!canSell) {
    return (
      <div className="rounded-xl border border-[#DC2626]/30 bg-white p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-lg bg-[#DC2626]/10 text-[#DC2626]">
          <ShieldAlert className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="mt-3 text-lg font-bold text-[#0F172A]">ليس لديك صلاحية البيع النقدي</h1>
        <p className="mt-1 text-sm text-[#64748B]">
          حسابك الحالي لا يملك صلاحية تنفيذ المبيعات النقدية بالمعرض.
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
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-[#0F172A]">البيع النقدي بالمعرض</h1>
          <p className="mt-0.5 text-sm text-[#64748B]">
            مسح سيريال الثلاجات الجاهزة بالمعرض، احتساب الضريبة والخصم من الخادم، وإصدار إيصال 80mm وفاتورة A4
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadWorkspaceData()}
          className="inline-flex min-h-[44px] shrink-0 items-center gap-2 self-start rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-sm font-semibold text-[#64748B] hover:border-[#0F766E] hover:text-[#0F766E]"
        >
          <RefreshCw
            className={`h-4 w-4 ${isLoadingInitial ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          <span>تحديث المتاح</span>
        </button>
      </div>

      {/* Operation Recovery Banner */}
      <OperationRecoveryBanner onRecovered={(status) => void handleRecoveredOperation(status)} />

      <DataStateContainer
        isLoading={isLoadingInitial && stockItems.length === 0}
        error={initialErrorAr}
        onRetry={() => void loadWorkspaceData()}
      >
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Right / Main Operational Column: Scanner + Cart */}
          <div className="min-w-0 space-y-5 lg:col-span-7">
            <ScannerSerialSelector
              availableSerials={availableShowroomSerials}
              selectedSerials={selectedSerials}
              onSelectSerial={handleSelectSerial}
              onResolveUnknownSerial={handleResolveUnknownSerial}
              disabled={isFinalizing || hasUnresolvedOp}
              isLoadingStock={isLoadingInitial}
            />

            <CashSaleCartPanel
              lines={cartLines}
              totals={totals}
              orderDiscountText={orderDiscountText}
              disabled={isFinalizing || hasUnresolvedOp}
              onUpdateLineDiscount={handleUpdateLineDiscount}
              onRemoveLine={handleRemoveLine}
              onOrderDiscountChange={(val) => {
                setSubmitErrorAr(null);
                setOrderDiscountText(val);
              }}
              onClearCart={clearDraft}
            />
          </div>

          {/* Left / Summary & Payment Column */}
          <div className="min-w-0 lg:col-span-5">
            <CheckoutSummaryPanel
              totals={totals}
              isCalculating={isCalculating}
              calcErrorAr={calcErrorAr}
              customers={customers}
              buyer={buyer}
              paymentMethod={paymentMethod}
              amountPaidCustomText={amountPaidCustomText}
              approvalToken={approvalToken}
              isFinalizing={isFinalizing}
              hasUnresolvedOperation={hasUnresolvedOp}
              submitErrorAr={submitErrorAr}
              onBuyerChange={setBuyer}
              onSelectCustomer={handleSelectCustomer}
              onPaymentMethodChange={setPaymentMethod}
              onAmountPaidChange={setAmountPaidCustomText}
              onApprovalTokenChange={setApprovalToken}
              onFinalize={() => void handleFinalize()}
            />
          </div>
        </div>

        {/* Recent Cash Sales List */}
        <div className="mt-6">
          <RecentCashSalesList
            receipts={recentSales}
            isLoading={isLoadingInitial}
            onInspectReceipt={(receipt) => setPrintModalReceipt(receipt)}
            onReturnReceipt={canReturn ? (receipt) => setReturnDrawerFor(receipt) : undefined}
          />
        </div>
      </DataStateContainer>

      <ReturnCreditNoteDrawer
        isOpen={returnDrawerFor !== null}
        documentType="CASH_SALE"
        documentId={returnDrawerFor?.id ?? ''}
        documentNumber={returnDrawerFor?.invoiceNumber}
        onClose={() => setReturnDrawerFor(null)}
      />

      <SerialConflictDialog
        isOpen={conflictState.open}
        conflictedSerials={conflictState.serials}
        messageAr={conflictState.messageAr}
        onRemoveAndRefresh={() => void handleResolveConflictAndRefresh()}
        onClose={() => setConflictState((prev) => ({ ...prev, open: false }))}
      />

      <PrintDocumentModal
        isOpen={Boolean(printModalReceipt)}
        receipt={printModalReceipt}
        onClose={() => setPrintModalReceipt(null)}
      />
    </div>
  );
};
