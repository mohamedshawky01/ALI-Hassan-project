import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Plus, Trash2, X } from 'lucide-react';
import { CustomerPicker } from '../../../components/CustomerPicker';
import { LtrText } from '../../../components/LtrText';
import { MoneyDisplay } from '../../../components/MoneyDisplay';
import { useErpApi } from '../../../services/api/ApiClientContext';
import { isErpApiError } from '../../../services/api/errors';
import type {
  CustomerDto,
  FulfillmentRoute,
  SalesOrderDto,
  StockItemDto,
} from '../../../services/api/types';
import { idempotencyStore } from '../../../services/resilience/IdempotencyStore';
import { RequestSequencer } from '../../../services/resilience/RequestSequencer';
import { formatNumber, formatPercent } from '../../../utils/format';
import { useAuth } from '../../auth/AuthProvider';
import { PermissionGate } from '../../auth/PermissionGate';
import {
  buildOrderLinesPayload,
  suggestDefaultRouteForStock,
  type OrderDraftLineInput,
} from '../orderHelpers';

export interface OrderBuilderDrawerProps {
  isOpen: boolean;
  editingOrder: SalesOrderDto | null;
  customers: CustomerDto[];
  fridgeStock: StockItemDto[];
  onCustomerCreated: (customer: CustomerDto) => void;
  onSaved: (saved: SalesOrderDto) => void;
  onClose: () => void;
}

const ORDER_CREATE_OP_ID = 'orders.createOrUpdate';

export const OrderBuilderDrawer: React.FC<OrderBuilderDrawerProps> = ({
  isOpen,
  editingOrder,
  customers,
  fridgeStock,
  onCustomerCreated,
  onSaved,
  onClose,
}) => {
  const api = useErpApi();
  const { hasPermission, notifyApiError } = useAuth();
  const canViewMargin = hasPermission('margin.view');

  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [draftLines, setDraftLines] = useState<OrderDraftLineInput[]>([]);
  const [previewOrderDto, setPreviewOrderDto] = useState<SalesOrderDto | null>(null);
  const [isPreviewLoading, setIsPreviewLoading] = useState(false);
  const [previewErrorAr, setPreviewErrorAr] = useState<string | null>(null);
  const [submitErrorAr, setSubmitErrorAr] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const previewSequencerRef = useRef(new RequestSequencer());
  const wasOpenRef = useRef(false);
  const lineKeySeqRef = useRef(1);

  const nextLineKey = () => {
    lineKeySeqRef.current += 1;
    return `draft-line-${lineKeySeqRef.current}`;
  };

  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      setSubmitErrorAr(null);
      setPreviewErrorAr(null);
      if (editingOrder) {
        setSelectedCustomerId(editingOrder.customerId);
        setDraftLines(
          editingOrder.lines.map((line) => ({
            key: nextLineKey(),
            productId: line.productId,
            quantity: line.quantity,
            fulfillmentRoute: line.fulfillmentRoute,
            discountPercentText: line.discountPercent > 0 ? String(line.discountPercent) : '',
            customSpecsAr: line.customSpecsAr ?? '',
          })),
        );
      } else {
        const defaultProduct = fridgeStock[0];
        setSelectedCustomerId(customers[0]?.id ?? '');
        setDraftLines(
          defaultProduct
            ? [
                {
                  key: nextLineKey(),
                  productId: defaultProduct.productId,
                  quantity: 1,
                  fulfillmentRoute: suggestDefaultRouteForStock(defaultProduct),
                  discountPercentText: '',
                  customSpecsAr: '',
                },
              ]
            : [],
        );
      }
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, editingOrder, customers, fridgeStock]);

  useEffect(() => {
    if (isOpen && !editingOrder && draftLines.length === 0 && fridgeStock.length > 0) {
      const defaultProduct = fridgeStock[0];
      setDraftLines([
        {
          key: nextLineKey(),
          productId: defaultProduct.productId,
          quantity: 1,
          fulfillmentRoute: suggestDefaultRouteForStock(defaultProduct),
          discountPercentText: '',
          customSpecsAr: '',
        },
      ]);
    }
  }, [isOpen, editingOrder, draftLines.length, fridgeStock]);

  useEffect(() => {
    if (isOpen && !editingOrder && !selectedCustomerId && customers.length > 0) {
      setSelectedCustomerId(customers[0].id);
    }
  }, [isOpen, editingOrder, selectedCustomerId, customers]);

  useEffect(() => {
    const seq = previewSequencerRef.current;
    return () => {
      seq.cancelAll();
    };
  }, []);

  const payloadLines = useMemo(() => buildOrderLinesPayload(draftLines), [draftLines]);

  useEffect(() => {
    if (!isOpen || !selectedCustomerId || payloadLines.length === 0) {
      previewSequencerRef.current.cancelAll();
      setPreviewOrderDto(null);
      setIsPreviewLoading(false);
      return;
    }

    let active = true;
    setIsPreviewLoading(true);
    setPreviewErrorAr(null);

    void previewSequencerRef.current
      .run(() =>
        api.previewOrder({
          customerId: selectedCustomerId,
          lines: payloadLines,
        }),
      )
      .then((res) => {
        if (!active) return;
        if (res.status === 'superseded') return;
        setIsPreviewLoading(false);
        if (res.status === 'ok') {
          setPreviewOrderDto(res.data.data);
          setPreviewErrorAr(null);
        } else {
          const err = res.error;
          if (notifyApiError(err)) return;
          setPreviewOrderDto(null);
          setPreviewErrorAr(
            isErpApiError(err) ? err.messageAr : 'تعذر معاينة تسعير الطلب من الخادم.',
          );
        }
      });

    return () => {
      active = false;
    };
  }, [isOpen, selectedCustomerId, payloadLines, api, notifyApiError]);

  if (!isOpen) return null;

  const handleAddLine = () => {
    const first = fridgeStock[0];
    if (!first) return;
    setDraftLines((prev) => [
      ...prev,
      {
        key: nextLineKey(),
        productId: first.productId,
        quantity: 1,
        fulfillmentRoute: suggestDefaultRouteForStock(first),
        discountPercentText: '',
        customSpecsAr: '',
      },
    ]);
  };

  const handleChangeProduct = (lineKey: string, productId: string) => {
    const stock = fridgeStock.find((s) => s.productId === productId);
    setDraftLines((prev) =>
      prev.map((l) =>
        l.key === lineKey
          ? {
              ...l,
              productId,
              fulfillmentRoute: suggestDefaultRouteForStock(stock),
            }
          : l,
      ),
    );
  };

  const handleUpdateLine = (lineKey: string, patch: Partial<OrderDraftLineInput>) => {
    setDraftLines((prev) => prev.map((l) => (l.key === lineKey ? { ...l, ...patch } : l)));
  };

  const handleRemoveLine = (lineKey: string) => {
    setDraftLines((prev) => prev.filter((l) => l.key !== lineKey));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || isPreviewLoading) return;
    if (!selectedCustomerId) {
      setSubmitErrorAr('يرجى اختيار العميل أولاً.');
      return;
    }
    if (payloadLines.length === 0) {
      setSubmitErrorAr('أضف بند ثلاجة واحدة على الأقل.');
      return;
    }

    setSubmitErrorAr(null);
    setIsSubmitting(true);

    const payloadWithoutKey = editingOrder
      ? {
          orderId: editingOrder.id,
          expectedVersion: editingOrder.version,
          lines: payloadLines,
        }
      : {
          customerId: selectedCustomerId,
          lines: payloadLines,
        };

    const label = editingOrder
      ? `تحديث مسودة ${editingOrder.orderNumber}`
      : 'إنشاء عرض سعر / أمر بيع جديد';
    const idempotencyKey = idempotencyStore.getOrCreateKey(
      ORDER_CREATE_OP_ID,
      payloadWithoutKey,
      label,
    );
    idempotencyStore.markInFlight(ORDER_CREATE_OP_ID);

    try {
      const res = editingOrder
        ? await api.updateDraftOrder(editingOrder.id, {
            expectedVersion: editingOrder.version,
            lines: payloadLines,
            idempotencyKey,
          })
        : await api.createOrder({
            customerId: selectedCustomerId,
            lines: payloadLines,
            idempotencyKey,
          });
      idempotencyStore.markResolved(ORDER_CREATE_OP_ID);
      onSaved(res.data);
      onClose();
    } catch (err) {
      if (notifyApiError(err)) {
        idempotencyStore.markResolved(ORDER_CREATE_OP_ID);
        return;
      }
      if (
        (isErpApiError(err) && (err.isTimeoutOrNetwork || err.code === 'UNKNOWN')) ||
        !isErpApiError(err)
      ) {
        idempotencyStore.markUnknownOutcome(ORDER_CREATE_OP_ID, label);
        onClose();
        return;
      }
      idempotencyStore.markResolved(ORDER_CREATE_OP_ID);
      setSubmitErrorAr(err.messageAr);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="order-builder-title"
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/50"
    >
      <div className="flex h-full w-full max-w-2xl flex-col border-r border-[#E2E8F0] bg-white shadow-2xl">
        {/* Drawer Header */}
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4">
          <div>
            <h2 id="order-builder-title" className="text-base font-bold text-[#0F172A]">
              {editingOrder ? (
                <>
                  تعديل مسودة الطلب <LtrText>{editingOrder.orderNumber}</LtrText>
                </>
              ) : (
                'طلب بيع / عرض سعر جديد'
              )}
            </h2>
            <p className="mt-0.5 text-xs text-[#64748B]">
              الأسعار والضريبة {canViewMargin ? 'وهامش الربح ' : ''}تُحتسب لحظياً من الخادم
            </p>
          </div>

          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="إغلاق نافذة بناء الطلب"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Drawer Body */}
        <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-1 flex-col overflow-hidden">
          <div className="flex-1 space-y-5 overflow-y-auto p-5">
            {/* Customer Picker (locked when editing existing draft) */}
            {editingOrder ? (
              <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3">
                <div className="text-xs font-semibold text-[#64748B]">العميل</div>
                <div className="mt-0.5 text-sm font-bold text-[#0F172A]">
                  {editingOrder.customerNameAr}
                </div>
              </div>
            ) : (
              <CustomerPicker
                customers={customers}
                selectedCustomerId={selectedCustomerId}
                onSelect={(c) => setSelectedCustomerId(c.id)}
                onCustomerCreated={onCustomerCreated}
                disabled={isSubmitting}
              />
            )}

            {/* Order Lines */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#0F172A]">بنود الطلب</h3>
                <button
                  type="button"
                  disabled={isSubmitting || fridgeStock.length === 0}
                  onClick={handleAddLine}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#0F766E]/30 bg-white px-3 py-1.5 text-xs font-semibold text-[#0F766E] hover:border-[#0F766E]"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>إضافة بند</span>
                </button>
              </div>

              <div className="divide-y divide-[#E2E8F0] rounded-xl border border-[#E2E8F0] bg-white">
                {draftLines.map((line, index) => {
                  const stock = fridgeStock.find((s) => s.productId === line.productId);
                  const previewLine = previewOrderDto?.lines[index];
                  return (
                    <div key={line.key} className="space-y-3 p-4">
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-xs font-bold text-[#64748B]">
                          بند #{formatNumber(index + 1)}
                        </span>
                        {draftLines.length > 1 && (
                          <button
                            type="button"
                            disabled={isSubmitting}
                            onClick={() => handleRemoveLine(line.key)}
                            aria-label={`حذف البند ${index + 1}`}
                            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2 text-xs font-semibold text-[#DC2626] hover:bg-[#DC2626]/10"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>حذف</span>
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                        <div className="sm:col-span-9">
                          <label
                            htmlFor={`order-line-product-${line.key}`}
                            className="block text-xs font-semibold text-[#0F172A]"
                          >
                            نوع الثلاجة / المقاس
                          </label>
                          <select
                            id={`order-line-product-${line.key}`}
                            disabled={isSubmitting}
                            value={line.productId}
                            onChange={(e) => handleChangeProduct(line.key, e.target.value)}
                            className="mt-1 min-h-[44px] w-full rounded-lg border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
                          >
                            {fridgeStock.map((item) => (
                              <option key={item.productId} value={item.productId}>
                                {item.nameAr} (بالمعرض: {formatNumber(item.qtyShowroom)})
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="sm:col-span-3">
                          <label
                            htmlFor={`order-line-qty-${line.key}`}
                            className="block text-xs font-semibold text-[#0F172A]"
                          >
                            الكمية
                          </label>
                          <input
                            id={`order-line-qty-${line.key}`}
                            type="number"
                            dir="ltr"
                            min={1}
                            max={20}
                            disabled={isSubmitting}
                            value={line.quantity}
                            onChange={(e) => {
                              const parsed = Number(e.target.value);
                              handleUpdateLine(line.key, {
                                quantity: Number.isFinite(parsed) && parsed >= 1 ? parsed : 1,
                              });
                            }}
                            className="mt-1 min-h-[44px] w-full rounded-lg border border-[#E2E8F0] bg-white px-3 text-left font-mono-tabular text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
                          />
                        </div>
                      </div>

                      {/* Fulfillment Route Segmented Group */}
                      <div>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-[#0F172A]">مسار التوريد</span>
                          {stock && (
                            <span className="text-[#64748B] tabular-nums">
                              المتاح بالمعرض: {formatNumber(stock.qtyShowroom)} · بالورشة:{' '}
                              {formatNumber(stock.qtyWorkshop)}
                            </span>
                          )}
                        </div>
                        <div className="mt-1.5 grid grid-cols-2 gap-2">
                          {(
                            [
                              { value: 'MTS', labelAr: 'متاح بالمعرض (MTS)' },
                              { value: 'MTO', labelAr: 'تصنيع حسب الطلب (MTO)' },
                            ] as Array<{ value: FulfillmentRoute; labelAr: string }>
                          ).map((opt) => {
                            const active = line.fulfillmentRoute === opt.value;
                            return (
                              <button
                                key={opt.value}
                                type="button"
                                aria-pressed={active}
                                disabled={isSubmitting}
                                onClick={() =>
                                  handleUpdateLine(line.key, { fulfillmentRoute: opt.value })
                                }
                                className={`min-h-[44px] rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                                  active
                                    ? 'border-[#0F766E] bg-[#0F766E] text-white'
                                    : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A] hover:border-[#0F766E]'
                                }`}
                              >
                                {opt.labelAr}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                        <PermissionGate permission="discount.apply">
                          <div className="sm:col-span-4">
                            <label
                              htmlFor={`order-line-discount-${line.key}`}
                              className="block text-xs font-semibold text-[#0F172A]"
                            >
                              خصم % (اختياري)
                            </label>
                            <input
                              id={`order-line-discount-${line.key}`}
                              type="number"
                              dir="ltr"
                              min={0}
                              max={100}
                              step={0.5}
                              disabled={isSubmitting}
                              value={line.discountPercentText}
                              onChange={(e) =>
                                handleUpdateLine(line.key, {
                                  discountPercentText: e.target.value,
                                })
                              }
                              placeholder="0"
                              className="mt-1 min-h-[44px] w-full rounded-lg border border-[#E2E8F0] bg-white px-3 text-left font-mono-tabular text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
                            />
                          </div>
                        </PermissionGate>

                        <div
                          className={
                            hasPermission('discount.apply') ? 'sm:col-span-8' : 'sm:col-span-12'
                          }
                        >
                          <label
                            htmlFor={`order-line-specs-${line.key}`}
                            className="block text-xs font-semibold text-[#0F172A]"
                          >
                            مواصفات التصنيع / ملاحظات البند
                          </label>
                          <input
                            id={`order-line-specs-${line.key}`}
                            type="text"
                            disabled={isSubmitting}
                            value={line.customSpecsAr}
                            onChange={(e) =>
                              handleUpdateLine(line.key, { customSpecsAr: e.target.value })
                            }
                            placeholder={
                              line.fulfillmentRoute === 'MTO'
                                ? 'مثال: تشطيب ذهبي مطفي وإضاءة LED دافئة 3000K'
                                : 'ملاحظات اختيارية للتسليم'
                            }
                            className="mt-1 min-h-[44px] w-full rounded-lg border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
                          />
                        </div>
                      </div>

                      {previewLine && (
                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] pt-2.5 text-xs">
                          <span className="text-[#64748B]">
                            الضريبة: <MoneyDisplay amount={previewLine.vatAmountEgp} /> · الإجمالي:{' '}
                            <strong className="text-[#0F172A]">
                              <MoneyDisplay amount={previewLine.lineTotalInclVatEgp} />
                            </strong>
                          </span>

                          {canViewMargin && previewLine.marginAmountEgp !== undefined && (
                            <span
                              data-testid="order-builder-line-margin"
                              className="font-semibold text-[#059669]"
                            >
                              الهامش: <MoneyDisplay amount={previewLine.marginAmountEgp} /> (
                              <LtrText mono={false}>
                                {formatPercent(previewLine.marginPercent ?? 0)}
                              </LtrText>
                              )
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Server Preview Summary */}
            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-[#0F172A]">معاينة التسعير من الخادم</h3>
                {isPreviewLoading && (
                  <span className="text-xs font-semibold text-[#0F766E]">جارٍ الاحتساب...</span>
                )}
              </div>

              {previewErrorAr && (
                <div
                  role="alert"
                  className="mt-2 flex items-start gap-2 rounded-lg border border-[#DC2626]/30 bg-white px-3 py-2 text-xs font-semibold text-[#DC2626]"
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{previewErrorAr}</span>
                </div>
              )}

              {previewOrderDto && (
                <dl className="mt-3 space-y-1.5 text-sm">
                  <div className="flex justify-between text-[#64748B]">
                    <dt>الإجمالي قبل الضريبة</dt>
                    <dd className="font-semibold text-[#0F172A]">
                      <MoneyDisplay amount={previewOrderDto.subtotalExclVatEgp} />
                    </dd>
                  </div>
                  <div className="flex justify-between text-[#64748B]">
                    <dt>ضريبة القيمة المضافة</dt>
                    <dd className="font-semibold text-[#0F172A]">
                      <MoneyDisplay amount={previewOrderDto.totalVatEgp} />
                    </dd>
                  </div>
                  <div className="flex justify-between border-t border-[#E2E8F0] pt-2 text-base font-bold text-[#0F172A]">
                    <dt>الإجمالي النهائي شامل الضريبة</dt>
                    <dd className="text-[#0F766E]">
                      <MoneyDisplay amount={previewOrderDto.grandTotalInclVatEgp} />
                    </dd>
                  </div>

                  {canViewMargin && previewOrderDto.totalMarginEgp !== undefined && (
                    <div
                      data-testid="order-builder-total-margin"
                      className="flex justify-between border-t border-[#E2E8F0] pt-2 text-xs font-bold text-[#059669]"
                    >
                      <dt>إجمالي هامش الربح (AVCO)</dt>
                      <dd>
                        <MoneyDisplay amount={previewOrderDto.totalMarginEgp} /> ·{' '}
                        <LtrText mono={false}>
                          {formatPercent(previewOrderDto.totalMarginPercent ?? 0)}
                        </LtrText>
                      </dd>
                    </div>
                  )}
                </dl>
              )}
            </div>

            {submitErrorAr && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-[#DC2626]/30 bg-[#DC2626]/5 px-3 py-2.5 text-xs font-semibold text-[#DC2626]"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{submitErrorAr}</span>
              </div>
            )}
          </div>

          {/* Drawer Footer */}
          <div className="flex items-center justify-end gap-3 border-t border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3.5">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              className="min-h-[44px] rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-sm font-semibold text-[#0F172A] hover:bg-[#F8FAFC]"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={isSubmitting || isPreviewLoading || Boolean(previewErrorAr) || !previewOrderDto}
              className="min-h-[44px] rounded-lg bg-[#0F766E] px-5 py-2 text-sm font-bold text-white hover:bg-[#115E59] disabled:opacity-50"
            >
              {isSubmitting
                ? 'جارٍ الحفظ...'
                : editingOrder
                  ? 'حفظ تعديلات المسودة'
                  : 'حفظ كمسودة طلب'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
