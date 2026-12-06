import React from 'react';
import { Printer, Receipt } from 'lucide-react';
import { EtaStatusBadge } from '../../../components/EtaStatusBadge';
import { LtrText } from '../../../components/LtrText';
import { MoneyDisplay } from '../../../components/MoneyDisplay';
import { getPrintPolicyView } from '../../../components/printDocumentUtils';
import type { CashSaleReceiptDto } from '../../../services/api/types';
import { formatDateTime } from '../../../utils/format';

export interface RecentCashSalesListProps {
  receipts: CashSaleReceiptDto[];
  isLoading: boolean;
  onInspectReceipt: (receipt: CashSaleReceiptDto) => void;
  onReturnReceipt?: (receipt: CashSaleReceiptDto) => void;
}

export const RecentCashSalesList: React.FC<RecentCashSalesListProps> = ({
  receipts,
  isLoading,
  onInspectReceipt,
  onReturnReceipt,
}) => {
  return (
    <section
      aria-label="أحدث فواتير البيع النقدي"
      className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white"
    >
      <div className="flex items-center justify-between border-b border-[#E2E8F0] px-4 py-3.5 sm:px-5">
        <div className="flex items-center gap-2">
          <Receipt className="h-4 w-4 text-[#0F766E]" aria-hidden="true" />
          <h2 className="text-base font-bold text-[#0F172A]">سجل البيع النقدي بالمعرض</h2>
        </div>
        <span className="text-xs font-semibold text-[#64748B] tabular-nums">
          {receipts.length} مستندات
        </span>
      </div>

      {isLoading && receipts.length === 0 ? (
        <div className="p-6 text-center text-xs text-[#64748B]">جارٍ تحميل الفواتير الحديثة...</div>
      ) : receipts.length === 0 ? (
        <div className="p-6 text-center text-xs text-[#64748B]">
          لا توجد مبيعات نقدية مسجلة بعد.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-right text-sm">
            <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#64748B]">
              <tr>
                <th className="px-4 py-2.5">رقم المستند</th>
                <th className="px-3 py-2.5">العميل</th>
                <th className="px-3 py-2.5">السيريال</th>
                <th className="px-3 py-2.5">الإجمالي</th>
                <th className="px-3 py-2.5">حالة ETA</th>
                <th className="px-4 py-2.5 text-left">المعاينة والطباعة</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {receipts.map((receipt) => {
                const policy = getPrintPolicyView(receipt);
                return (
                  <tr key={receipt.id} className="hover:bg-[#F8FAFC]">
                    <td className="px-4 py-3">
                      <div className="font-bold text-[#0F172A]">
                        <LtrText>{receipt.invoiceNumber}</LtrText>
                      </div>
                      <div className="mt-0.5 text-xs text-[#64748B] tabular-nums">
                        {formatDateTime(receipt.issuedAt)}
                      </div>
                    </td>

                    <td className="px-3 py-3 text-[#0F172A]">{receipt.customerNameAr}</td>

                    <td className="px-3 py-3">
                      <div className="flex flex-wrap gap-1.5 text-xs text-[#64748B]">
                        {receipt.totals.items.map((item) => (
                          <LtrText key={item.serial}>{item.serial}</LtrText>
                        ))}
                      </div>
                    </td>

                    <td className="px-3 py-3 whitespace-nowrap font-bold text-[#0F172A]">
                      <MoneyDisplay amount={receipt.totals.grandTotalInclVatEgp} />
                    </td>

                    <td className="px-3 py-3">
                      <EtaStatusBadge
                        status={receipt.eta.status}
                        errorMessageAr={receipt.eta.errorMessageAr}
                      />
                    </td>

                    <td className="px-4 py-3 text-left">
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => onInspectReceipt(receipt)}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F172A] hover:border-[#0F766E] hover:text-[#0F766E]"
                        >
                          <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{policy.canPrint ? 'معاينة / طباعة' : 'عرض سبب المنع'}</span>
                        </button>
                        {onReturnReceipt && (
                          <button
                            type="button"
                            onClick={() => onReturnReceipt(receipt)}
                            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#0F766E] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F766E] hover:bg-[#0F766E]/10"
                          >
                            إلغاء / مرتجع
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};
