import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { PlusCircle, Wrench } from 'lucide-react';
import { ConfirmActionDialog } from '../../components/ConfirmActionDialog';
import { MoneyDisplay } from '../../components/MoneyDisplay';
import { useErpApi } from '../../services/api/ApiClientContext';
import type {
  RepairOrderDto,
  StockItemDto,
  WarrantyExclusionDto,
} from '../../services/api/types';
import { PermissionGate } from '../auth/PermissionGate';
import { REPAIR_BILLING_LABELS_AR, REPAIR_STATUS_LABELS_AR } from './warrantyHelpers';
import { AddRepairLineModal } from './components/AddRepairLineModal';
import { CreateRepairDrawer } from './components/CreateRepairDrawer';
import { ExclusionsForm } from './components/ExclusionsForm';
import { SerialCheckPanel } from './components/SerialCheckPanel';

const CLOSE_REPAIR_OP_ID = 'warranty.repairClose';

const REPAIR_OPEN_STATUSES: RepairOrderDto['status'][] = ['OPEN', 'DIAGNOSING', 'WAITING_PARTS'];

export const WarrantyPage: React.FC = () => {
  const api = useErpApi();

  const [repairs, setRepairs] = useState<RepairOrderDto[]>([]);
  const [components, setComponents] = useState<StockItemDto[]>([]);
  const [exclusions, setExclusions] = useState<WarrantyExclusionDto[]>([]);
  const [createRepairOpen, setCreateRepairOpen] = useState(false);
  const [addLineRepair, setAddLineRepair] = useState<RepairOrderDto | null>(null);
  const [exclusionsFormOpen, setExclusionsFormOpen] = useState(false);
  const [exclusionsEditing, setExclusionsEditing] = useState<WarrantyExclusionDto | null>(null);
  const [closeConfirmRepair, setCloseConfirmRepair] = useState<RepairOrderDto | null>(null);

  const loadAll = useCallback(async () => {
    const [repairsRes, stockRes, exclusionsRes] = await Promise.all([
      api.listRepairs(),
      api.listStock({ category: 'RAW_COMPONENT' }),
      api.listWarrantyExclusions(),
    ]);
    if (repairsRes.data) setRepairs(repairsRes.data);
    if (stockRes.data) setComponents(stockRes.data);
    if (exclusionsRes.data) setExclusions(exclusionsRes.data);
  }, [api]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleRepairUpdated = (updated: RepairOrderDto) => {
    setRepairs((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
  };

  return (
    <div className="space-y-6">
      <h1 className="text-lg font-bold text-[#0F172A]">الضمان والصيانة</h1>
      <SerialCheckPanel />

      <section aria-label="أوامر الصيانة">
        <div className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white">
          <div className="flex items-center gap-2 border-b border-[#E2E8F0] px-4 py-3">
            <Wrench className="h-4 w-4 text-[#0F766E]" aria-hidden="true" />
            <h2 className="text-sm font-bold text-[#0F172A]">أوامر الصيانة</h2>
          </div>
          <div className="space-y-3 p-4">
            <PermissionGate permission="repair.create" mode="hide">
              <button
                type="button"
                onClick={() => setCreateRepairOpen(true)}
                className="min-h-[44px] rounded-lg bg-[#0F766E] px-5 py-2 text-sm font-bold text-white hover:bg-[#115E59]"
              >
                إنشاء أمر صيانة
              </button>
            </PermissionGate>

            {repairs.length === 0 && (
              <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 text-xs text-[#64748B]">
                لا توجد أوامر صيانة مسجلة.
              </div>
            )}

            {repairs.map((repair) => {
              const canAddLine = REPAIR_OPEN_STATUSES.includes(repair.status);
              const canClose = REPAIR_OPEN_STATUSES.includes(repair.status);
              return (
                <div
                  key={repair.id}
                  className="rounded-lg border border-[#E2E8F0] p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-sm">
                      <span className="font-bold text-[#0F172A]">{repair.repairNumber}</span>
                      <span className="text-[#64748B]"> · {repair.serial}</span>
                      <div className="text-[#0F172A]">{repair.complaintAr}</div>
                    </div>
                    <span className="rounded-full bg-[#0F766E]/10 px-2 py-1 text-xs font-bold text-[#0F766E]">
                      {REPAIR_STATUS_LABELS_AR[repair.status]}
                    </span>
                  </div>

                  {repair.lines.length > 0 && (
                    <ul className="mt-3 space-y-1.5">
                      {repair.lines.map((line) => (
                        <li
                          key={line.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs"
                        >
                          <span className="text-[#0F172A]">
                            {line.descriptionAr}
                            {line.productId ? ` (${line.productId})` : ''}
                          </span>
                          <span className="font-semibold text-[#0F172A]">
                            {REPAIR_BILLING_LABELS_AR[line.billingType]}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] pt-3">
                    <div className="text-xs text-[#64748B]">
                      <div>قيمة التكلفة المجانية: <MoneyDisplay amount={repair.totalFreeValueEgp} /></div>
                      <div>الإجمالي المدفوع شامل الضريبة: <MoneyDisplay amount={repair.totalPayableInclVatEgp} /></div>
                    </div>
                    <div className="flex gap-2">
                      <Link
                        to={`/warranty/repairs/${repair.id}`}
                        className="min-h-[44px] rounded-lg border border-[#E2E8F0] px-4 py-2 text-sm font-bold text-[#0F172A] hover:border-[#0F766E] hover:text-[#0F766E]"
                      >
                        تفاصيل
                      </Link>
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
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section aria-label="قائمة استثناءات الضمان">
        <div className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white">
          <div className="flex items-center gap-2 border-b border-[#E2E8F0] px-4 py-3">
            <PlusCircle className="h-4 w-4 text-[#0F766E]" aria-hidden="true" />
            <h2 className="text-sm font-bold text-[#0F172A]">قائمة استثناءات الضمان</h2>
          </div>
          <div className="space-y-2 p-4">
            <PermissionGate permission="warranty.exclusions.edit" mode="hide">
              <button
                type="button"
                onClick={() => {
                  setExclusionsEditing(null);
                  setExclusionsFormOpen(true);
                }}
                className="min-h-[44px] rounded-lg bg-[#0F766E] px-5 py-2 text-sm font-bold text-white hover:bg-[#115E59]"
              >
                إضافة استثناء
              </button>
            </PermissionGate>

            {exclusions.map((ex) => (
              <div
                key={ex.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs"
              >
                <div>
                  <div className="font-semibold text-[#0F172A]">{ex.nameAr}</div>
                  <div className="text-[#64748B]">{ex.reasonAr}</div>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded-full px-2 py-1 font-bold ${
                      ex.isActive
                        ? 'bg-[#0F766E]/10 text-[#0F766E]'
                        : 'bg-[#E2E8F0] text-[#64748B]'
                    }`}
                  >
                    {ex.isActive ? 'مفعّل' : 'غير مفعّل'}
                  </span>
                  <PermissionGate permission="warranty.exclusions.edit" mode="hide">
                    <button
                      type="button"
                      onClick={() => {
                        setExclusionsEditing(ex);
                        setExclusionsFormOpen(true);
                      }}
                      className="min-h-[44px] rounded-lg border border-[#E2E8F0] px-3 py-1 text-xs font-bold text-[#0F172A]"
                    >
                      تعديل
                    </button>
                  </PermissionGate>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <CreateRepairDrawer
        isOpen={createRepairOpen}
        onCreated={(repair) => {
          setRepairs((prev) => [repair, ...prev]);
        }}
        onClose={() => setCreateRepairOpen(false)}
      />

      <AddRepairLineModal
        isOpen={addLineRepair !== null}
        repair={addLineRepair}
        components={components}
        onUpdated={handleRepairUpdated}
        onClose={() => setAddLineRepair(null)}
      />

      <ExclusionsForm
        isOpen={exclusionsFormOpen}
        exclusion={exclusionsEditing}
        onUpdated={setExclusions}
        onClose={() => setExclusionsFormOpen(false)}
      />

      <ConfirmActionDialog<RepairOrderDto>
        isOpen={closeConfirmRepair !== null}
        operationId={CLOSE_REPAIR_OP_ID}
        payloadForHash={
          closeConfirmRepair ? { repairId: closeConfirmRepair.id } : {}
        }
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
            setRepairs((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
          }
          setCloseConfirmRepair(null);
        }}
        onClose={() => setCloseConfirmRepair(null)}
      />
    </div>
  );
};
