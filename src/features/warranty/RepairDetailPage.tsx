import React, { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { ConfirmActionDialog } from '../../components/ConfirmActionDialog';
import { LtrText } from '../../components/LtrText';
import { MoneyDisplay } from '../../components/MoneyDisplay';
import { useErpApi } from '../../services/api/ApiClientContext';
import type { RepairOrderDto, StockItemDto } from '../../services/api/types';
import { PermissionGate } from '../auth/PermissionGate';
import { REPAIR_BILLING_LABELS_AR, REPAIR_STATUS_LABELS_AR } from './warrantyHelpers';
import { AddRepairLineModal } from './components/AddRepairLineModal';
import { ReturnCreditNoteDrawer } from '../orders/components/ReturnCreditNoteDrawer';

const CLOSE_REPAIR_OP_ID = 'warranty.repairClose';

const REPAIR_OPEN_STATUSES: RepairOrderDto['status'][] = ['OPEN', 'DIAGNOSING', 'WAITING_PARTS'];

export const RepairDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const api = useErpApi();
  const [repair, setRepair] = useState<RepairOrderDto | null>(null);
  const [components, setComponents] = useState<StockItemDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorAr, setErrorAr] = useState<string | null>(null);
  const [addLineRepair, setAddLineRepair] = useState<RepairOrderDto | null>(null);
  const [closeConfirmRepair, setCloseConfirmRepair] = useState<RepairOrderDto | null>(null);
  const [returnDrawerOpen, setReturnDrawerOpen] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const [repairsRes, stockRes] = await Promise.all([
        api.listRepairs(),
        api.listStock({ category: 'RAW_COMPONENT' }),
      ]);
      if (repairsRes.data) {
        setRepair(repairsRes.data.find((r) => r.id === id) ?? null);
      }
      if (stockRes.data) setComponents(stockRes.data);
      setErrorAr(null);
    } catch (err) {
      setRepair(null);
      setErrorAr(err instanceof Error ? err.message : 'تعذر تحميل أمر الصيانة.');
    } finally {
      setLoading(false);
    }
  }, [api, id]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return (
      <div className="text-sm font-semibold text-[#64748B]">جارٍ تحميل أمر الصيانة...</div>
    );
  }

  if (errorAr) {
    return (
      <div className="rounded-lg border border-[#DC2626]/30 bg-[#DC2626]/5 px-4 py-3 text-sm font-semibold text-[#DC2626]">
        {errorAr}
      </div>
    );
  }

  if (!repair) {
    return (
      <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 text-sm text-[#64748B]">
        أمر الصيانة غير موجود.
      </div>
    );
  }

  const canAddLine = REPAIR_OPEN_STATUSES.includes(repair.status);
  const canClose = REPAIR_OPEN_STATUSES.includes(repair.status);

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-lg font-bold text-[#0F172A]">
          أمر صيانة <LtrText>{repair.repairNumber}</LtrText>
        </h1>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="font-bold text-[#0F172A]">{repair.serial}</span>
          <span className="text-[#64748B]">{repair.productNameAr}</span>
          <span className="rounded-full bg-[#0F766E]/10 px-2 py-1 text-xs font-bold text-[#0F766E]">
            {REPAIR_STATUS_LABELS_AR[repair.status]}
          </span>
          <span className="rounded-full bg-[#0F172A]/5 px-2 py-1 text-xs font-bold text-[#0F172A]">
            {repair.lines[0] ? REPAIR_BILLING_LABELS_AR[repair.lines[0].billingType] : '—'}
          </span>
        </div>
        <div className="text-sm text-[#0F172A]">{repair.complaintAr}</div>
        <div className="text-xs text-[#64748B]">
          العميل: {repair.customerNameAr} · الهاتف: {repair.customerPhone}
        </div>
      </div>

      {repair.lines.length > 0 && (
        <section aria-label="بنود أمر الصيانة" className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white">
          <div className="border-b border-[#E2E8F0] px-4 py-3">
            <h2 className="text-sm font-bold text-[#0F172A]">بنود أمر الصيانة</h2>
          </div>
          <ul className="divide-y divide-[#E2E8F0]">
            {repair.lines.map((line) => (
              <li key={line.id} className="px-4 py-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-[#0F172A]">{line.descriptionAr}</span>
                  <span className="text-xs font-semibold text-[#0F766E]">
                    {REPAIR_BILLING_LABELS_AR[line.billingType]}
                  </span>
                </div>
                <div className="mt-1 text-xs text-[#64748B]">
                  الكمية: {line.quantity} · السعر: <MoneyDisplay amount={line.unitPriceExclVatEgp} /> · الضريبة: <MoneyDisplay amount={line.vatAmountEgp} />
                </div>
                <div className="mt-0.5 text-xs font-semibold text-[#0F172A]">
                  الإجمالي: <MoneyDisplay amount={line.lineTotalInclVatEgp} />
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-label="إجمالات أمر الصيانة" className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white">
        <div className="border-b border-[#E2E8F0] px-4 py-3">
          <h2 className="text-sm font-bold text-[#0F172A]">الإجمالات</h2>
        </div>
        <div className="space-y-1 p-4 text-sm">
          <div>قيمة التكلفة المجانية: <MoneyDisplay amount={repair.totalFreeValueEgp} /></div>
          <div>الإجمالي المدفوع (دون الضريبة): <MoneyDisplay amount={repair.totalPayableExclVatEgp} /></div>
          <div>الضريبة: <MoneyDisplay amount={repair.totalPayableVatEgp} /></div>
          <div>الإجمالي المدفوع شامل الضريبة: <MoneyDisplay amount={repair.totalPayableInclVatEgp} /></div>
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-2">
        {canAddLine && (
          <PermissionGate permission="repair.edit" mode="hide">
            <button
              type="button"
              onClick={() => setAddLineRepair(repair)}
              className="min-h-[44px] rounded-lg border border-[#0F766E] px-4 py-2 text-sm font-bold text-[#0F766E]"
            >
              إضافة بند
            </button>
          </PermissionGate>
        )}
        {canClose && (
          <PermissionGate permission="repair.close" mode="hide">
            <button
              type="button"
              onClick={() => setCloseConfirmRepair(repair)}
              className="min-h-[44px] rounded-lg bg-[#0F172A] px-4 py-2 text-sm font-bold text-white"
            >
              إغلاق وتصدير
            </button>
          </PermissionGate>
        )}
        <PermissionGate permission="returns.create" mode="hide">
          <button
            type="button"
            onClick={() => setReturnDrawerOpen(true)}
            className="min-h-[44px] rounded-lg border border-[#0F766E] px-4 py-2 text-sm font-bold text-[#0F766E]"
          >
            إلغاء / مرتجع
          </button>
        </PermissionGate>
      </div>

      <AddRepairLineModal
        isOpen={addLineRepair !== null}
        repair={addLineRepair}
        components={components}
        onUpdated={(updated) => {
          setRepair(updated);
          setAddLineRepair(null);
        }}
        onClose={() => setAddLineRepair(null)}
      />

      <ConfirmActionDialog<RepairOrderDto>
        isOpen={closeConfirmRepair !== null}
        operationId={CLOSE_REPAIR_OP_ID}
        payloadForHash={closeConfirmRepair ? { repairId: closeConfirmRepair.id } : {}}
        titleAr="تأكيد إغلاق أمر الصيانة"
        descriptionAr="سيتم إغلاق أمر الصيانة ونقطة التصدير تُحدَّث حسب حالة التكلفة."
        confirmLabelAr="تأكيد الإغلاق"
        tone="danger"
        summaryItems={[
          { labelAr: 'رقم الأمر', value: closeConfirmRepair?.repairNumber ?? '—' },
          { labelAr: 'السيريال', value: closeConfirmRepair?.serial ?? '—' },
        ]}
        onConfirm={async (idempotencyKey) => {
          if (!closeConfirmRepair) return null;
          const res = await api.closeRepairOrder(closeConfirmRepair.id, idempotencyKey);
          return res.data;
        }}
        onSuccess={(updated) => {
          if (updated) {
            setRepair(updated);
          }
          setCloseConfirmRepair(null);
        }}
        onClose={() => setCloseConfirmRepair(null)}
      />

      <ReturnCreditNoteDrawer
        isOpen={returnDrawerOpen}
        documentType="REPAIR"
        documentId={repair.id}
        documentNumber={repair.repairNumber}
        onClose={() => setReturnDrawerOpen(false)}
      />
    </div>
  );
};
