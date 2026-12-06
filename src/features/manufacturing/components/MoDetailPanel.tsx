import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowUpLeft,
  Ban,
  CheckCircle2,
  ClipboardCheck,
  Package,
  Play,
  X,
} from 'lucide-react';
import { ConfirmActionDialog } from '../../../components/ConfirmActionDialog';
import { LtrText } from '../../../components/LtrText';
import { useErpApi } from '../../../services/api/ApiClientContext';
import { idempotencyStore } from '../../../services/resilience/IdempotencyStore';
import { isErpApiError } from '../../../services/api/errors';
import type { ManufacturingOrderDto, WorkOrderStatus } from '../../../services/api/types';
import { formatDateTime, formatNumber } from '../../../utils/format';
import { useAuth } from '../../auth/AuthProvider';
import { PermissionGate } from '../../auth/PermissionGate';
import {
  MO_ROUTE_LABELS,
  MO_STATUS_META,
  MO_TARGET_LABELS,
  WO_STATUS_META,
} from '../manufacturingHelpers';

export interface MoDetailPanelProps {
  mo: ManufacturingOrderDto;
  hasUnresolvedOperation: boolean;
  onOpenComplete: (mo: ManufacturingOrderDto) => void;
  onMoUpdated: (updated: ManufacturingOrderDto) => void;
}

export const MoDetailPanel: React.FC<MoDetailPanelProps> = ({
  mo,
  hasUnresolvedOperation,
  onOpenComplete,
  onMoUpdated,
}) => {
  const api = useErpApi();
  const { notifyApiError } = useAuth();

  const [updatingStepId, setUpdatingStepId] = useState<string | null>(null);
  const [stepErrorAr, setStepErrorAr] = useState<string | null>(null);
  const [transferConfirmOpen, setTransferConfirmOpen] = useState(false);
  const [cancelStepOpen, setCancelStepOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelReasonErrAr, setCancelReasonErrAr] = useState<string | null>(null);
  const [cancelConfirmOpen, setCancelConfirmOpen] = useState(false);

  const statusMeta = MO_STATUS_META[mo.status];
  const isOpen = mo.status === 'PLANNED' || mo.status === 'IN_PROGRESS';

  const handleWorkStepChange = async (workOrderId: string, nextStatus: WorkOrderStatus) => {
    if (updatingStepId) return;
    setUpdatingStepId(workOrderId);
    setStepErrorAr(null);
    const idempotencyKey = idempotencyStore.getOrCreateKey(
      'manufacturing.updateWorkOrderStep',
      { moId: mo.id, workOrderId, status: nextStatus },
      'تحديث خطوة التشغيل',
    );
    idempotencyStore.markInFlight('manufacturing.updateWorkOrderStep');
    try {
      const res = await api.updateWorkOrderStep(mo.id, workOrderId, nextStatus, idempotencyKey);
      idempotencyStore.markResolved('manufacturing.updateWorkOrderStep');
      onMoUpdated(res.data);
    } catch (err) {
      if (notifyApiError(err)) {
        idempotencyStore.markResolved('manufacturing.updateWorkOrderStep');
        return;
      }
      idempotencyStore.markUnknownOutcome('manufacturing.updateWorkOrderStep', 'تحديث خطوة التشغيل');
      setStepErrorAr(isErpApiError(err) ? err.messageAr : 'تعذر تحديث خطوة التشغيل.');
    } finally {
      setUpdatingStepId(null);
    }
  };

  return (
    <>
      <section
        aria-label={`تفاصيل أمر التصنيع ${mo.moNumber}`}
        className="divide-y divide-[#E2E8F0] rounded-xl border border-[#E2E8F0] bg-white"
      >
        {/* Header & Actions */}
        <div className="space-y-4 p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="text-lg font-bold text-[#0F172A]">
                  <LtrText>{mo.moNumber}</LtrText>
                </h2>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold ${statusMeta.bgClass} ${statusMeta.borderClass} ${statusMeta.textColor}`}
                >
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{statusMeta.labelAr}</span>
                </span>
              </div>

              <div className="mt-1.5 text-sm font-bold text-[#0F172A]">{mo.productNameAr}</div>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
                <span>{MO_ROUTE_LABELS[mo.routeOrigin]}</span>
                <span aria-hidden="true">·</span>
                <span>{MO_TARGET_LABELS[mo.targetLocation]}</span>
                <span aria-hidden="true">·</span>
                <span>تاريخ الإنشاء: {formatDateTime(mo.createdAt)}</span>
              </div>

              {(mo.linkedOrderNumber || mo.customerNameAr) && (
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-[#0F766E]">
                  {mo.linkedOrderNumber && (
                    <Link
                      to="/orders"
                      className="font-bold underline decoration-[#0F766E]/40 underline-offset-4 hover:text-[#115E59]"
                    >
                      طلب عميل: <LtrText>{mo.linkedOrderNumber}</LtrText>
                    </Link>
                  )}
                  {mo.customerNameAr && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-[#0F172A]">{mo.customerNameAr}</span>
                    </>
                  )}
                </div>
              )}
            </div>

            {mo.assignedSerial && (
              <div
                data-testid="mo-assigned-serial-box"
                className="rounded-lg border border-[#059669]/30 bg-[#059669]/10 px-3.5 py-2 text-right"
              >
                <div className="text-[11px] font-semibold text-[#059669]">السيريال المعيّن</div>
                <div className="text-sm font-bold text-[#0F172A]">
                  <LtrText>{mo.assignedSerial}</LtrText>
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isOpen && (
              <PermissionGate permission="mo.complete">
                <button
                  type="button"
                  disabled={hasUnresolvedOperation}
                  onClick={() => onOpenComplete(mo)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-[#059669] px-4 py-2 text-xs font-bold text-white hover:bg-[#047857] disabled:opacity-50"
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  <span>إتمام التصنيع وتعيين السيريال</span>
                </button>
              </PermissionGate>
            )}

            {mo.status === 'DONE' && (
              <PermissionGate permission="stock.transfer">
                <button
                  type="button"
                  disabled={hasUnresolvedOperation}
                  onClick={() => setTransferConfirmOpen(true)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-[#0F766E] px-4 py-2 text-xs font-bold text-white hover:bg-[#115E59] disabled:opacity-50"
                >
                  <ArrowUpLeft className="h-4 w-4" aria-hidden="true" />
                  <span>ترحيل إلى المعرض</span>
                </button>
              </PermissionGate>
            )}

            {isOpen && (
              <PermissionGate permission="mo.cancel">
                <button
                  type="button"
                  disabled={hasUnresolvedOperation}
                  onClick={() => {
                    setCancelReason('');
                    setCancelReasonErrAr(null);
                    setCancelStepOpen(true);
                  }}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[#DC2626]/30 bg-white px-3.5 py-2 text-xs font-semibold text-[#DC2626] hover:bg-[#DC2626]/5 disabled:opacity-50"
                >
                  <Ban className="h-4 w-4" aria-hidden="true" />
                  <span>إلغاء أمر التصنيع</span>
                </button>
              </PermissionGate>
            )}
          </div>
        </div>

        {/* Work Order Steps */}
        <div className="p-5">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="h-4 w-4 text-[#0F766E]" aria-hidden="true" />
            <h3 className="text-sm font-bold text-[#0F172A]">
              خطوات التجميع والاختبار ({formatNumber(mo.workOrders.length)})
            </h3>
          </div>

          {stepErrorAr && (
            <div
              role="alert"
              className="mt-3 flex items-center gap-2 rounded-lg border border-[#DC2626]/30 bg-[#DC2626]/5 px-3 py-2 text-xs font-semibold text-[#DC2626]"
            >
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{stepErrorAr}</span>
            </div>
          )}

          <ul className="mt-3 divide-y divide-[#E2E8F0] rounded-lg border border-[#E2E8F0]">
            {[...mo.workOrders]
              .sort((a, b) => a.sequence - b.sequence)
              .map((wo) => {
                const woMeta = WO_STATUS_META[wo.status];
                const isBusy = updatingStepId === wo.id;
                return (
                  <li
                    key={wo.id}
                    className="flex flex-col gap-2.5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-sm font-bold text-[#0F172A]">
                        <span className="tabular-nums text-[#0F766E]">
                          {formatNumber(wo.sequence)}.
                        </span>
                        <span>{wo.operationNameAr}</span>
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
                        <span>{wo.workcenterNameAr}</span>
                        <span aria-hidden="true">·</span>
                        <span className={`font-semibold ${woMeta.textColor}`}>
                          {woMeta.labelAr}
                        </span>
                        {wo.completedAt && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{formatDateTime(wo.completedAt)}</span>
                          </>
                        )}
                      </div>
                    </div>

                    {isOpen && (
                      <PermissionGate permission="mo.complete">
                        <div className="flex flex-wrap items-center gap-2">
                          {wo.status !== 'IN_PROGRESS' && wo.status !== 'DONE' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleWorkStepChange(wo.id, 'IN_PROGRESS')}
                              className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-[#D97706]/40 bg-white px-3 py-1.5 text-xs font-semibold text-[#B45309] hover:bg-[#D97706]/10 disabled:opacity-50"
                            >
                              <Play className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>بدء التنفيذ</span>
                            </button>
                          )}

                          {wo.status !== 'DONE' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleWorkStepChange(wo.id, 'DONE')}
                              className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-[#059669]/40 bg-white px-3 py-1.5 text-xs font-semibold text-[#059669] hover:bg-[#059669]/10 disabled:opacity-50"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>{isBusy ? 'جارٍ التحديث...' : 'تمت الخطوة'}</span>
                            </button>
                          )}
                        </div>
                      </PermissionGate>
                    )}
                  </li>
                );
              })}
          </ul>
        </div>

        {/* Component Lots Traceability */}
        <div className="p-5">
          <div className="flex items-center gap-2">
            <Package className="h-4 w-4 text-[#0F766E]" aria-hidden="true" />
            <h3 className="text-sm font-bold text-[#0F172A]">
              {mo.consumedLots ? 'لوطات المكونات المستهلكة' : 'لوطات المكونات المطلوبة'}
            </h3>
          </div>

          {mo.consumedLots && mo.consumedLots.length > 0 ? (
            <ul className="mt-3 divide-y divide-[#E2E8F0] rounded-lg border border-[#E2E8F0]">
              {mo.consumedLots.map((cl) => {
                const reqMeta = mo.requiredLots.find((r) => r.componentId === cl.componentId);
                return (
                  <li
                    key={`${cl.componentId}-${cl.lotNumber}`}
                    className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs"
                  >
                    <span className="font-semibold text-[#0F172A]">
                      {reqMeta?.componentNameAr ?? cl.componentId}
                    </span>
                    <span className="font-bold text-[#059669]">
                      لوط: <LtrText>{cl.lotNumber}</LtrText>
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : mo.requiredLots.length === 0 ? (
            <p className="mt-2 text-xs text-[#64748B]">
              لا توجد مكونات خاضعة لتتبع اللوط مسجلة على هذا الأمر.
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-[#E2E8F0] rounded-lg border border-[#E2E8F0]">
              {mo.requiredLots.map((req) => (
                <li
                  key={req.componentId}
                  className="flex flex-col gap-1 px-4 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between"
                >
                  <span className="font-semibold text-[#0F172A]">{req.componentNameAr}</span>
                  <div className="flex flex-wrap items-center gap-2 text-[#64748B]">
                    <span>الكمية المطلوبة: {formatNumber(req.qtyRequired)}</span>
                    {req.availableLots.length > 0 ? (
                      <span>
                        · المتاح:{' '}
                        <LtrText>
                          {req.availableLots
                            .map((l) => `${l.lotNumber} (${l.qtyAvailable})`)
                            .join(', ')}
                        </LtrText>
                      </span>
                    ) : (
                      <span className="font-semibold text-[#DC2626]">· لا توجد لوطات متاحة</span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {/* Transfer to Showroom Confirm */}
      <ConfirmActionDialog<ManufacturingOrderDto>
        isOpen={transferConfirmOpen}
        operationId={`manufacturing.transfer.${mo.id}`}
        payloadForHash={{ moId: mo.id, assignedSerial: mo.assignedSerial }}
        titleAr={`ترحيل الوحدة إلى المعرض (${mo.moNumber})`}
        descriptionAr="سيتم نقل الثلاجة من رصيد الورشة إلى مخزون المعرض وتصبح متاحة للبيع النقدي أو التسليم."
        confirmLabelAr="تأكيد الترحيل للمعرض"
        summaryItems={[
          { labelAr: 'الموديل', value: mo.productNameAr },
          { labelAr: 'السيريال', value: <LtrText>{mo.assignedSerial ?? '—'}</LtrText> },
        ]}
        onConfirm={async (idempotencyKey) => {
          const res = await api.transferMoToShowroom(mo.id, idempotencyKey);
          return res.data;
        }}
        onSuccess={(updated) => onMoUpdated(updated)}
        onClose={() => setTransferConfirmOpen(false)}
      />

      {/* Cancel MO Reason Modal */}
      {cancelStepOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="cancel-mo-reason-title"
          className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/50 p-4"
        >
          <div className="w-full max-w-md rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-2">
              <h2 id="cancel-mo-reason-title" className="text-base font-bold text-[#0F172A]">
                إلغاء أمر التصنيع <LtrText>{mo.moNumber}</LtrText>
              </h2>
              <button
                type="button"
                onClick={() => setCancelStepOpen(false)}
                aria-label="إغلاق نافذة إلغاء أمر التصنيع"
                className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-[#64748B]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-4">
              <label htmlFor="cancel-mo-reason-input" className="block text-xs font-bold text-[#0F172A]">
                سبب الإلغاء <span className="text-[#DC2626]">*</span>
              </label>
              <textarea
                id="cancel-mo-reason-input"
                rows={3}
                value={cancelReason}
                onChange={(e) => {
                  setCancelReason(e.target.value);
                  setCancelReasonErrAr(null);
                }}
                placeholder="مثال: تغيير مواصفات الطلب أو تعديل خطة الإنتاج..."
                className="mt-1.5 w-full rounded-lg border border-[#E2E8F0] bg-white p-3 text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
              />
              {cancelReasonErrAr && (
                <p role="alert" className="mt-1.5 text-xs font-semibold text-[#DC2626]">
                  {cancelReasonErrAr}
                </p>
              )}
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
                  if (!cancelReason.trim()) {
                    setCancelReasonErrAr('يرجى إدخال سبب إلغاء أمر التصنيع.');
                    return;
                  }
                  setCancelStepOpen(false);
                  setCancelConfirmOpen(true);
                }}
                className="min-h-[44px] rounded-lg bg-[#DC2626] px-4 text-sm font-bold text-white hover:bg-[#B91C1C]"
              >
                متابعة لإلغاء التصنيع
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmActionDialog<ManufacturingOrderDto>
        isOpen={cancelConfirmOpen}
        operationId={`manufacturing.cancel.${mo.id}`}
        payloadForHash={{ moId: mo.id, reasonAr: cancelReason.trim() }}
        titleAr={`تأكيد إلغاء أمر التصنيع ${mo.moNumber}`}
        descriptionAr="سيتم إيقاف أمر التصنيع وإلغاؤه نهائياً من طابور الورشة."
        confirmLabelAr="تأكيد الإلغاء النهائي"
        tone="danger"
        onConfirm={async (idempotencyKey) => {
          const res = await api.cancelManufacturingOrder(mo.id, {
            reasonAr: cancelReason.trim(),
            idempotencyKey,
          });
          return res.data;
        }}
        onSuccess={(updated) => onMoUpdated(updated)}
        onClose={() => setCancelConfirmOpen(false)}
      />
    </>
  );
};
