import React from 'react';
import { ShoppingCart, Trash2 } from 'lucide-react';
import { LtrText } from '../../../components/LtrText';
import { MoneyDisplay } from '../../../components/MoneyDisplay';
import type { CashSaleTotalsDto } from '../../../services/api/types';
import { PermissionGate } from '../../auth/PermissionGate';
import type { CartDraftLine } from '../cashSaleHelpers';

export interface CashSaleCartPanelProps {
  lines: CartDraftLine[];
  totals: CashSaleTotalsDto | null;
  orderDiscountText: string;
  disabled?: boolean;
  onUpdateLineDiscount: (serial: string, discountPercent?: number) => void;
  onRemoveLine: (serial: string) => void;
  onOrderDiscountChange: (value: string) => void;
  onClearCart: () => void;
}

export const CashSaleCartPanel: React.FC<CashSaleCartPanelProps> = ({
  lines,
  totals,
  orderDiscountText,
  disabled = false,
  onUpdateLineDiscount,
  onRemoveLine,
  onOrderDiscountChange,
  onClearCart,
}) => {
  const findComputedLine = (serial: string) =>
    totals?.items.find((item) => item.serial.toUpperCase() === serial.toUpperCase());

  return (
    <section
      aria-label="بنود فاتورة البيع النقدي"
      className="rounded-xl border border-[#E2E8F0] bg-white"
    >
      <div className="flex items-center justify-between border-b border-[#E2E8F0] px-4 py-3.5 sm:px-5">
        <div className="flex items-center gap-2">
          <ShoppingCart className="h-4 w-4 text-[#0F766E]" aria-hidden="true" />
          <h2 className="text-base font-bold text-[#0F172A]">سلة البيع الحالية</h2>
          <span className="text-xs font-semibold text-[#64748B] tabular-nums">
            ({lines.length} وحدات)
          </span>
        </div>

        {lines.length > 0 && (
          <button
            type="button"
            disabled={disabled}
            onClick={onClearCart}
            className="min-h-[38px] rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1 text-xs font-semibold text-[#DC2626] hover:border-[#DC2626] disabled:opacity-50"
          >
            تفريغ السلة
          </button>
        )}
      </div>

      {lines.length === 0 ? (
        <div className="p-8 text-center">
          <p className="text-sm font-semibold text-[#0F172A]">السلة فارغة حالياً</p>
          <p className="mt-1 text-xs text-[#64748B]">
            امسح باركود الثلاجة أو اختر وحدة من المعرض لإضافتها إلى الفاتورة النقدية.
          </p>
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-right text-sm">
              <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#64748B]">
                <tr>
                  <th className="px-4 py-2.5">الثلاجة والسيريال</th>
                  <th className="px-3 py-2.5">قبل الضريبة</th>
                  <PermissionGate permission="discount.apply">
                    <th className="px-3 py-2.5">خصم الصنف %</th>
                  </PermissionGate>
                  <th className="px-3 py-2.5">الضريبة</th>
                  <th className="px-3 py-2.5">الإجمالي شامل الضريبة</th>
                  <th className="px-3 py-2.5 text-center">حذف</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {lines.map((line) => {
                  const computed = findComputedLine(line.serial);
                  return (
                    <tr key={line.serial} className="hover:bg-[#F8FAFC]">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-[#0F172A]">{line.productNameAr}</div>
                        <div className="mt-0.5 flex items-center gap-2 text-xs text-[#64748B]">
                          <LtrText className="whitespace-nowrap">{line.serial}</LtrText>
                          <span aria-hidden="true">·</span>
                          <span>{line.sizeVariant}</span>
                        </div>
                      </td>

                      <td className="px-3 py-3 whitespace-nowrap text-[#0F172A]">
                        {computed ? <MoneyDisplay amount={computed.unitPriceExclVatEgp} /> : '—'}
                      </td>

                      <PermissionGate permission="discount.apply">
                        <td className="px-3 py-3">
                          <label htmlFor={`line-disc-${line.serial}`} className="sr-only">
                            نسبة الخصم للسيريال {line.serial}
                          </label>
                          <input
                            id={`line-disc-${line.serial}`}
                            type="number"
                            dir="ltr"
                            min={0}
                            max={100}
                            step={0.5}
                            disabled={disabled}
                            value={line.discountPercent ?? ''}
                            onChange={(e) => {
                              const raw = e.target.value;
                              if (raw === '') {
                                onUpdateLineDiscount(line.serial, undefined);
                              } else {
                                const parsed = Number(raw);
                                if (Number.isFinite(parsed)) {
                                  onUpdateLineDiscount(line.serial, parsed);
                                }
                              }
                            }}
                            placeholder="0"
                            className="min-h-[40px] w-20 rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-left font-mono-tabular text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
                          />
                        </td>
                      </PermissionGate>

                      <td className="px-3 py-3 whitespace-nowrap text-[#64748B]">
                        {computed ? <MoneyDisplay amount={computed.vatAmountEgp} /> : '—'}
                      </td>

                      <td className="px-3 py-3 whitespace-nowrap font-bold text-[#0F172A]">
                        {computed ? <MoneyDisplay amount={computed.lineTotalInclVatEgp} /> : '—'}
                      </td>

                      <td className="px-3 py-3 text-center">
                        <button
                          type="button"
                          disabled={disabled}
                          onClick={() => onRemoveLine(line.serial)}
                          aria-label={`حذف السيريال ${line.serial}`}
                          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[#64748B] hover:bg-[#DC2626]/10 hover:text-[#DC2626] disabled:opacity-50"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Flat List */}
          <ul className="divide-y divide-[#E2E8F0] md:hidden">
            {lines.map((line) => {
              const computed = findComputedLine(line.serial);
              return (
                <li key={line.serial} className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-[#0F172A]">{line.productNameAr}</div>
                      <div className="mt-0.5 text-xs text-[#64748B]">
                        <LtrText className="whitespace-nowrap">{line.serial}</LtrText> ·{' '}
                        {line.sizeVariant}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => onRemoveLine(line.serial)}
                      aria-label={`حذف السيريال ${line.serial}`}
                      className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg text-[#DC2626] hover:bg-[#DC2626]/10"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                    <PermissionGate permission="discount.apply">
                      <div className="flex items-center gap-2">
                        <label
                          htmlFor={`mobile-line-disc-${line.serial}`}
                          className="font-semibold text-[#64748B]"
                        >
                          خصم %:
                        </label>
                        <input
                          id={`mobile-line-disc-${line.serial}`}
                          type="number"
                          dir="ltr"
                          min={0}
                          max={100}
                          step={0.5}
                          disabled={disabled}
                          value={line.discountPercent ?? ''}
                          onChange={(e) => {
                            const raw = e.target.value;
                            if (raw === '') {
                              onUpdateLineDiscount(line.serial, undefined);
                            } else {
                              const parsed = Number(raw);
                              if (Number.isFinite(parsed)) {
                                onUpdateLineDiscount(line.serial, parsed);
                              }
                            }
                          }}
                          placeholder="0"
                          className="min-h-[44px] w-24 rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-left font-mono-tabular text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
                        />
                      </div>
                    </PermissionGate>

                    <div className="text-left">
                      <div className="text-[11px] text-[#64748B]">الإجمالي شامل الضريبة</div>
                      <div className="text-sm font-bold text-[#0F172A]">
                        {computed ? <MoneyDisplay amount={computed.lineTotalInclVatEgp} /> : '—'}
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>

          {/* Order-level discount input gated by discount.apply */}
          <PermissionGate permission="discount.apply">
            <div className="flex flex-col gap-2 border-t border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
              <div>
                <label
                  htmlFor="cash-sale-order-discount"
                  className="text-xs font-bold text-[#0F172A]"
                >
                  خصم إضافي على إجمالي الفاتورة (ج.م)
                </label>
                <p className="text-[11px] text-[#64748B]">
                  يُرسل للخادم لإعادة احتساب الضريبة والإجمالي والتحقق من حد الصلاحية
                </p>
              </div>
              <input
                id="cash-sale-order-discount"
                type="number"
                dir="ltr"
                min={0}
                step={50}
                disabled={disabled}
                value={orderDiscountText}
                onChange={(e) => onOrderDiscountChange(e.target.value)}
                placeholder="0"
                className="min-h-[44px] w-full rounded-lg border border-[#E2E8F0] bg-white px-3 text-left font-mono-tabular text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none sm:w-40"
              />
            </div>
          </PermissionGate>
        </>
      )}
    </section>
  );
};
