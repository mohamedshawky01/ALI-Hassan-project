import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Ban,
  Banknote,
  CheckCircle2,
  Edit3,
  Factory,
  PackageCheck,
  Printer,
  ShieldCheck,
  Undo2,
  X,
} from 'lucide-react';
import { ConfirmActionDialog } from '../../../components/ConfirmActionDialog';
import { EtaStatusBadge } from '../../../components/EtaStatusBadge';
import { LtrText } from '../../../components/LtrText';
import { MoneyDisplay } from '../../../components/MoneyDisplay';
import { getPaymentMethodLabelAr } from '../../../components/printDocumentUtils';
import { useErpApi } from '../../../services/api/ApiClientContext';
import type {
  CancelOrderPayload,
  ManufacturingOrderDto,
  SalesOrderDto,
} from '../../../services/api/types';
import { formatDateTime, formatNumber, formatPercent } from '../../../utils/format';
import { useAuth } from '../../auth/AuthProvider';
import { PermissionGate } from '../../auth/PermissionGate';
import {
  CANCEL_REASON_OPTIONS,
  FULFILLMENT_ROUTE_LABELS,
  ORDER_STATUS_META,
  PAYMENT_STATUS_META,
} from '../orderHelpers';
import { ReturnCreditNoteDrawer } from './ReturnCreditNoteDrawer';

export interface OrderDetailPanelProps {
  order: SalesOrderDto;
  linkedMos: ManufacturingOrderDto[];
  hasUnresolvedOperation: boolean;
  onEditDraft: (order: SalesOrderDto) => void;
  onOpenPayment: (order: SalesOrderDto) => void;
  onOpenDelivery: (order: SalesOrderDto) => void;
  onOrderUpdated: (updated: SalesOrderDto) => void;
}

export const OrderDetailPanel: React.FC<OrderDetailPanelProps> = ({
  order,
  linkedMos,
  hasUnresolvedOperation,
  onEditDraft,
  onOpenPayment,
  onOpenDelivery,
  onOrderUpdated,
}) => {
  const api = useErpApi();
  const { hasPermission } = useAuth();
  const canViewMargin = hasPermission('margin.view');

  const [confirmOrderOpen, setConfirmOrderOpen] = useState(false);
  const [cancelStepOpen, setCancelStepOpen] = useState(false);
  const [cancelReason, setCancelReason] =
    useState<CancelOrderPayload['reasonCode']>('CUSTOMER_REQUEST');
  const [cancelNote, setCancelNote] = useState('');
  const [cancelConfirmOpen, setCancelConfirmOpen] = useState(false);
  const [returnDrawerOpen, setReturnDrawerOpen] = useState(false);

  const statusMeta = ORDER_STATUS_META[order.status];
  const paymentMeta = PAYMENT_STATUS_META[order.paymentStatus];
  const hasMtoLines = order.lines.some((l) => l.fulfillmentRoute === 'MTO');
  const canDeliver = order.status === 'CONFIRMED' || order.status === 'READY';
  const canCancel = order.status !== 'DELIVERED' && order.status !== 'CANCELLED';

  return (
    <>
      <section
        aria-label={`تفاصيل أمر البيع ${order.orderNumber}`}
        className="divide-y divide-[#E2E8F0] rounded-xl border border-[#E2E8F0] bg-white"
      >
        {/* Header & Actions */}
        <div className="space-y-4 p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="text-lg font-bold text-[#0F172A]">
                  <LtrText>{order.orderNumber}</LtrText>
                </h2>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold ${statusMeta.bgClass} ${statusMeta.borderClass} ${statusMeta.textColor}`}
                >
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{statusMeta.labelAr}</span>
                </span>
              </div>

              <div className="mt-1.5 text-sm font-semibold text-[#0F172A]">
                {order.customerNameAr}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
                {order.customerPhone && (
                  <>
                    <LtrText>{order.customerPhone}</LtrText>
                    <span aria-hidden="true">·</span>
                  </>
                )}
                <span>أُنشئ في {formatDateTime(order.createdAt)}</span>
                {order.createdByNameAr && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>بواسطة: {order.createdByNameAr}</span>
                  </>
                )}
              </div>
            </div>

            {order.eta && <EtaStatusBadge status={order.eta.status} errorMessageAr={order.eta.errorMessageAr} />}
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2">
            {order.status === 'DRAFT' && (
              <>
                <PermissionGate permission="order.create">
                  <button
                    type="button"
                    disabled={hasUnresolvedOperation}
                    onClick={() => onEditDraft(order)}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-semibold text-[#0F172A] hover:border-[#0F766E] hover:text-[#0F766E] disabled:opacity-50"
                  >
                    <Edit3 className="h-4 w-4" aria-hidden="true" />
                    <span>تعديل المسودة</span>
                  </button>
                </PermissionGate>

                <PermissionGate permission="order.confirm">
                  <button
                    type="button"
                    disabled={hasUnresolvedOperation}
                    onClick={() => setConfirmOrderOpen(true)}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-[#0F766E] px-4 py-2 text-xs font-bold text-white hover:bg-[#115E59] disabled:opacity-50"
                  >
                    <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                    <span>تأكيد أمر البيع</span>
                  </button>
                </PermissionGate>
              </>
            )}

            {order.status !== 'DRAFT' && order.status !== 'CANCELLED' && order.balanceDueEgp > 0 && (
              <PermissionGate permission="payment.record">
                <button
                  type="button"
                  disabled={hasUnresolvedOperation}
                  onClick={() => onOpenPayment(order)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[#0F766E] bg-white px-4 py-2 text-xs font-bold text-[#0F766E] hover:bg-[#0F766E]/5 disabled:opacity-50"
                >
                  <Banknote className="h-4 w-4" aria-hidden="true" />
                  <span>{order.amountPaidEgp > 0 ? 'تحصيل باقي المستحق' : 'تسجيل عربون / دفعة'}</span>
                </button>
              </PermissionGate>
            )}

            {canDeliver && (
              <PermissionGate permission="order.deliver">
                <button
                  type="button"
                  disabled={hasUnresolvedOperation}
                  onClick={() => onOpenDelivery(order)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-[#059669] px-4 py-2 text-xs font-bold text-white hover:bg-[#047857] disabled:opacity-50"
                >
                  <PackageCheck className="h-4 w-4" aria-hidden="true" />
                  <span>تسليم وتعيين السيريال</span>
                </button>
              </PermissionGate>
            )}

            <PermissionGate permission="returns.create" mode="hide">
              <button
                type="button"
                onClick={() => setReturnDrawerOpen(true)}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[#0F766E]/30 bg-white px-3.5 py-2 text-xs font-semibold text-[#0F766E] hover:bg-[#0F766E]/5"
              >
                <Undo2 className="h-4 w-4" aria-hidden="true" />
                <span>إلغاء / مرتجع</span>
              </button>
            </PermissionGate>

            {canCancel && (
              <PermissionGate permission="order.cancel">
                <button
                  type="button"
                  disabled={hasUnresolvedOperation}
                  onClick={() => {
                    setCancelReason('CUSTOMER_REQUEST');
                    setCancelNote('');
                    setCancelStepOpen(true);
                  }}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[#DC2626]/30 bg-white px-3.5 py-2 text-xs font-semibold text-[#DC2626] hover:bg-[#DC2626]/5 disabled:opacity-50"
                >
                  <Ban className="h-4 w-4" aria-hidden="true" />
                  <span>إلغاء الطلب</span>
                </button>
              </PermissionGate>
            )}
          </div>
        </div>

        {/* Financial Summary Strip (Backend totals only; margin gated by margin.view) */}
        <div
          className={`grid grid-cols-2 gap-4 bg-[#F8FAFC] p-5 ${
            canViewMargin ? 'sm:grid-cols-3 lg:grid-cols-5' : 'sm:grid-cols-4'
          }`}
        >
          <div>
            <div className="text-xs font-semibold text-[#64748B]">الإجمالي شامل الضريبة</div>
            <div className="mt-1 text-base font-bold text-[#0F172A]">
              <MoneyDisplay amount={order.grandTotalInclVatEgp} />
            </div>
            <div className="mt-0.5 text-[11px] text-[#64748B]">
              الضريبة: <MoneyDisplay amount={order.totalVatEgp} />
            </div>
          </div>

          <div>
            <div className="text-xs font-semibold text-[#64748B]">المدفوع حتى الآن</div>
            <div className="mt-1 text-base font-bold text-[#059669]">
              <MoneyDisplay amount={order.amountPaidEgp} />
            </div>
            <div className={`mt-0.5 text-[11px] font-semibold ${paymentMeta.textColor}`}>
              {paymentMeta.labelAr}
            </div>
          </div>

          <div>
            <div className="text-xs font-semibold text-[#64748B]">المتبقي المستحق</div>
            <div
              className={`mt-1 text-base font-bold ${
                order.balanceDueEgp > 0 ? 'text-[#B45309]' : 'text-[#059669]'
              }`}
            >
              <MoneyDisplay amount={order.balanceDueEgp} />
            </div>
            <div className="mt-0.5 text-[11px] text-[#64748B]">يُحتسب من الخادم</div>
          </div>

          <div>
            <div className="text-xs font-semibold text-[#64748B]">قبل الضريبة</div>
            <div className="mt-1 text-base font-semibold text-[#0F172A]">
              <MoneyDisplay amount={order.subtotalExclVatEgp} />
            </div>
          </div>

          {canViewMargin && order.totalMarginEgp !== undefined && (
            <div data-testid="order-detail-total-margin">
              <div className="text-xs font-semibold text-[#64748B]">هامش الربح (AVCO)</div>
              <div className="mt-1 text-base font-bold text-[#059669]">
                <MoneyDisplay amount={order.totalMarginEgp} />
              </div>
              {order.totalMarginPercent !== undefined && (
                <div className="mt-0.5 text-[11px] font-semibold text-[#059669]">
                  <LtrText mono={false}>{formatPercent(order.totalMarginPercent)}</LtrText>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Linked Manufacturing Orders */}
        {order.linkedMoIds.length > 0 && (
          <div className="space-y-2.5 p-5">
            <div className="flex items-center gap-2 text-xs font-bold text-[#0F172A]">
              <Factory className="h-4 w-4 text-[#0F766E]" aria-hidden="true" />
              <span>أوامر التصنيع المرتبطة ({formatNumber(order.linkedMoIds.length)})</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {order.linkedMoIds.map((moId) => {
                const mo = linkedMos.find((m) => m.id === moId);
                return (
                  <Link
                    key={moId}
                    to={`/manufacturing/${moId}`}
                    className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-xs font-semibold text-[#0F766E] hover:border-[#0F766E]"
                  >
                    <LtrText>{mo?.moNumber ?? moId}</LtrText>
                    {mo?.assignedSerial && (
                      <>
                        <span aria-hidden="true">·</span>
                        <LtrText>{mo.assignedSerial}</LtrText>
                      </>
                    )}
                    <span className="text-[#64748B]">
                      · {mo ? (mo.status === 'DONE' || mo.status === 'TRANSFERRED' ? 'جاهز' : 'قيد التصنيع') : 'عرض'}
                    </span>
                  </Link>
                );
              })}
            </div>
          </div>
        )}

        {/* Order Lines */}
        <div className="p-5">
          <h3 className="text-sm font-bold text-[#0F172A]">
            بنود الطلب ({formatNumber(order.lines.length)})
          </h3>

          {/* Desktop Table */}
          <div className="mt-3 hidden overflow-x-auto rounded-lg border border-[#E2E8F0] md:block">
            <table className="w-full text-right text-sm">
              <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#64748B]">
                <tr>
                  <th className="px-3.5 py-2.5">الصنف والمسار</th>
                  <th className="px-3 py-2.5">الكمية</th>
                  <th className="px-3 py-2.5">قبل الضريبة</th>
                  <th className="px-3 py-2.5">الضريبة</th>
                  <th className="px-3 py-2.5">الإجمالي</th>
                  {canViewMargin && <th className="px-3.5 py-2.5">الهامش</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {order.lines.map((line) => (
                  <tr key={line.id} className="hover:bg-[#F8FAFC]">
                    <td className="px-3.5 py-3">
                      <div className="font-semibold text-[#0F172A]">{line.productNameAr}</div>
                      <div className="mt-0.5 text-xs text-[#64748B]">
                        {FULFILLMENT_ROUTE_LABELS[line.fulfillmentRoute]}
                        {line.discountPercent > 0 && ` · خصم ${formatPercent(line.discountPercent)}`}
                      </div>
                      {line.customSpecsAr && (
                        <div className="mt-1 text-xs text-[#0F766E]">
                          مواصفات: {line.customSpecsAr}
                        </div>
                      )}
                      {line.assignedSerials.length > 0 && (
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-[#059669]">
                          <span>السيريال:</span>
                          {line.assignedSerials.map((ser) => (
                            <LtrText key={ser} className="font-semibold">
                              {ser}
                            </LtrText>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3 font-semibold tabular-nums">
                      {formatNumber(line.quantity)}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <MoneyDisplay amount={line.unitPriceExclVatEgp} />
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap text-[#64748B]">
                      <MoneyDisplay amount={line.vatAmountEgp} />
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap font-bold text-[#0F172A]">
                      <MoneyDisplay amount={line.lineTotalInclVatEgp} />
                    </td>
                    {canViewMargin && (
                      <td
                        data-testid="order-line-margin-cell"
                        className="px-3.5 py-3 whitespace-nowrap font-semibold text-[#059669]"
                      >
                        {line.marginAmountEgp !== undefined ? (
                          <div>
                            <MoneyDisplay amount={line.marginAmountEgp} />
                            {line.marginPercent !== undefined && (
                              <div className="text-[11px] text-[#64748B]">
                                <LtrText mono={false}>{formatPercent(line.marginPercent)}</LtrText>
                              </div>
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

          {/* Mobile Lines */}
          <ul className="mt-3 divide-y divide-[#E2E8F0] rounded-lg border border-[#E2E8F0] md:hidden">
            {order.lines.map((line) => (
              <li key={line.id} className="space-y-1.5 p-3.5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="font-bold text-[#0F172A]">{line.productNameAr}</div>
                  <div className="font-bold text-[#0F766E]">
                    <MoneyDisplay amount={line.lineTotalInclVatEgp} />
                  </div>
                </div>
                <div className="text-[#64748B]">
                  الكمية: {formatNumber(line.quantity)} ·{' '}
                  {FULFILLMENT_ROUTE_LABELS[line.fulfillmentRoute]}
                </div>
                {line.customSpecsAr && (
                  <div className="text-[#0F766E]">مواصفات: {line.customSpecsAr}</div>
                )}
                {line.assignedSerials.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 text-[#059669]">
                    <span>السيريال:</span>
                    {line.assignedSerials.map((s) => (
                      <LtrText key={s}>{s}</LtrText>
                    ))}
                  </div>
                )}
                {canViewMargin && line.marginAmountEgp !== undefined && (
                  <div className="font-semibold text-[#059669]">
                    الهامش: <MoneyDisplay amount={line.marginAmountEgp} />
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>

        {/* Payments Ledger */}
        <div className="p-5">
          <h3 className="text-sm font-bold text-[#0F172A]">
            سجل المدفوعات والعربون ({formatNumber(order.payments.length)})
          </h3>
          {order.payments.length === 0 ? (
            <p className="mt-2 text-xs text-[#64748B]">لم تُسجل دفعات مالية على هذا الطلب بعد.</p>
          ) : (
            <ul className="mt-3 divide-y divide-[#E2E8F0] rounded-lg border border-[#E2E8F0]">
              {order.payments.map((pay) => (
                <li
                  key={pay.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <div className="font-bold text-[#0F172A]">
                      {pay.kind === 'DEPOSIT'
                        ? 'عربون'
                        : pay.kind === 'BALANCE'
                          ? 'سداد متبقي'
                          : 'استرداد'}{' '}
                      · {getPaymentMethodLabelAr(pay.method)}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[#64748B]">
                      <span>{formatDateTime(pay.paidAt)}</span>
                      {pay.receivedByNameAr && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>المستلم: {pay.receivedByNameAr}</span>
                        </>
                      )}
                      {pay.documentNumber && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1">
                            <Printer className="h-3 w-3" aria-hidden="true" />
                            <LtrText>{pay.documentNumber}</LtrText>
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="text-sm font-bold text-[#059669]">
                    <MoneyDisplay amount={pay.amountEgp} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {/* Confirm Order Dialog (with MTO linked MO warning) */}
      <ConfirmActionDialog<SalesOrderDto>
        isOpen={confirmOrderOpen}
        operationId={`orders.confirm.${order.id}`}
        payloadForHash={{ orderId: order.id, version: order.version }}
        titleAr={`تأكيد أمر البيع ${order.orderNumber}`}
        descriptionAr={
          hasMtoLines
            ? 'يتضمن هذا الطلب بنود «تصنيع حسب الطلب (MTO)». عند التأكيد سيتم إنشاء أوامر تصنيع مرتبطة تلقائياً في طابور الورشة.'
            : 'سيتم اعتماد أمر البيع وتثبيت الأسعار وتجهيزه للتحصيل والتسليم من المعرض.'
        }
        confirmLabelAr="تأكيد أمر البيع"
        summaryItems={[
          { labelAr: 'العميل', value: order.customerNameAr },
          {
            labelAr: 'الإجمالي شامل الضريبة',
            value: <MoneyDisplay amount={order.grandTotalInclVatEgp} />,
          },
          {
            labelAr: 'نوع التوريد',
            value: hasMtoLines ? 'يشمل تصنيع حسب الطلب (MTO)' : 'متاح بالمعرض (MTS)',
          },
        ]}
        onConfirm={async (idempotencyKey) => {
          const res = await api.confirmOrder(order.id, idempotencyKey);
          return res.data;
        }}
        onSuccess={(updated) => onOrderUpdated(updated)}
        onClose={() => setConfirmOrderOpen(false)}
      />

      {/* Cancel Order Reason Modal */}
      {cancelStepOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="cancel-order-reason-title"
          className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/50 p-4"
        >
          <div className="w-full max-w-md rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-2">
              <h2 id="cancel-order-reason-title" className="text-base font-bold text-[#0F172A]">
                سبب إلغاء الطلب <LtrText>{order.orderNumber}</LtrText>
              </h2>
              <button
                type="button"
                onClick={() => setCancelStepOpen(false)}
                aria-label="إغلاق نافذة الإلغاء"
                className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-[#64748B]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <div>
                <label htmlFor="cancel-order-reason-select" className="block text-xs font-bold text-[#0F172A]">
                  سبب الإلغاء
                </label>
                <select
                  id="cancel-order-reason-select"
                  value={cancelReason}
                  onChange={(e) =>
                    setCancelReason(e.target.value as CancelOrderPayload['reasonCode'])
                  }
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A]"
                >
                  {CANCEL_REASON_OPTIONS.map((opt) => (
                    <option key={opt.code} value={opt.code}>
                      {opt.labelAr}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="cancel-order-note" className="block text-xs font-bold text-[#0F172A]">
                  ملاحظات إضافية (اختياري)
                </label>
                <textarea
                  id="cancel-order-note"
                  rows={2}
                  value={cancelNote}
                  onChange={(e) => setCancelNote(e.target.value)}
                  placeholder="تفاصيل سبب الإلغاء..."
                  className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white p-3 text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
                />
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setCancelStepOpen(false)}
                className="min-h-[44px] rounded-lg border border-[#E2E8F0] bg-white px-4 text-sm font-semibold text-[#0F172A]"
              >
                تراجع
              </button>
              <button
                type="button"
                onClick={() => {
                  setCancelStepOpen(false);
                  setCancelConfirmOpen(true);
                }}
                className="min-h-[44px] rounded-lg bg-[#DC2626] px-4 text-sm font-bold text-white hover:bg-[#B91C1C]"
              >
                متابعة لإلغاء الطلب
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cancel Order Explicit Confirm Dialog */}
      <ConfirmActionDialog<SalesOrderDto>
        isOpen={cancelConfirmOpen}
        operationId={`orders.cancel.${order.id}`}
        payloadForHash={{ orderId: order.id, reasonCode: cancelReason, noteAr: cancelNote }}
        titleAr={`تأكيد إلغاء الطلب ${order.orderNumber}`}
        descriptionAr="سيتم إلغاء الطلب وأي أوامر تصنيع غير مكتملة مرتبطة به نهائياً."
        confirmLabelAr="تأكيد الإلغاء النهائي"
        tone="danger"
        onConfirm={async (idempotencyKey) => {
          const res = await api.cancelOrder(order.id, {
            reasonCode: cancelReason,
            noteAr: cancelNote.trim() || undefined,
            idempotencyKey,
          });
          return res.data;
        }}
        onSuccess={(updated) => onOrderUpdated(updated)}
        onClose={() => setCancelConfirmOpen(false)}
      />

      <ReturnCreditNoteDrawer
        isOpen={returnDrawerOpen}
        documentType="ORDER"
        documentId={order.id}
        documentNumber={order.orderNumber}
        onClose={() => setReturnDrawerOpen(false)}
      />
    </>
  );
};
