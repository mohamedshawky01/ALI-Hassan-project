import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, FileText, Printer, Receipt, X } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import type { CashSaleReceiptDto } from '../services/api/types';
import { formatDateTime, formatNumber } from '../utils/format';
import { EtaStatusBadge } from './EtaStatusBadge';
import { LtrText } from './LtrText';
import { MoneyDisplay } from './MoneyDisplay';
import { getPaymentMethodLabelAr, getPrintPolicyView } from './printDocumentUtils';

export type PrintDocumentFormat = '80MM' | 'A4';

export interface PrintDocumentModalProps {
  isOpen: boolean;
  receipt: CashSaleReceiptDto | null;
  initialFormat?: PrintDocumentFormat;
  onClose: () => void;
}

export const ReceiptPrintTemplate: React.FC<{
  receipt: CashSaleReceiptDto;
  format: PrintDocumentFormat;
}> = ({ receipt, format }) => {
  const policy = getPrintPolicyView(receipt);
  const is80mm = format === '80MM';

  return (
    <article
      dir="rtl"
      data-print-format={format}
      data-qr-payload={receipt.qrPayload}
      className={
        is80mm
          ? 'print-sheet-80mm mx-auto w-full max-w-[320px] rounded-lg border border-[#E2E8F0] bg-white p-4 text-[#0F172A]'
          : 'print-sheet-a4 mx-auto w-full max-w-[740px] rounded-lg border border-[#E2E8F0] bg-white p-6 text-[#0F172A]'
      }
    >
      {/* Backend-controlled pending watermark */}
      {policy.showWatermark && (
        <div
          data-testid="print-watermark-banner"
          className="mb-3 rounded border-2 border-dashed border-[#D97706] bg-[#D97706]/10 px-3 py-2 text-center text-xs font-bold text-[#B45309]"
        >
          {policy.watermarkTextAr}
        </div>
      )}

      {/* Header */}
      <header className="border-b border-[#E2E8F0] pb-3 text-center">
        <div className={is80mm ? 'text-sm font-bold' : 'text-lg font-bold'}>
          المبرد المصري لتجهيز المعارض والتبريد
        </div>
        <div className="mt-0.5 text-xs text-[#64748B]">
          {is80mm ? 'إيصال بيع نقدي بالمعرض (80mm)' : 'فاتورة بيع نقدي ضريبية (A4)'}
        </div>
        <div className="mt-1 text-xs font-semibold text-[#0F766E]">{policy.etaKindLabelAr}</div>
      </header>

      {/* Metadata grid */}
      <dl
        className={`mt-3 grid gap-2 border-b border-[#E2E8F0] pb-3 text-xs ${
          is80mm ? 'grid-cols-1' : 'grid-cols-2'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <dt className="text-[#64748B]">رقم المستند:</dt>
          <dd className="font-bold">
            <LtrText>{receipt.invoiceNumber}</LtrText>
          </dd>
        </div>
        <div className="flex items-center justify-between gap-2">
          <dt className="text-[#64748B]">تاريخ الإصدار:</dt>
          <dd className="tabular-nums font-semibold">{formatDateTime(receipt.issuedAt)}</dd>
        </div>
        <div className="flex items-center justify-between gap-2">
          <dt className="text-[#64748B]">العميل:</dt>
          <dd className="font-semibold">{receipt.customerNameAr}</dd>
        </div>
        {receipt.customerPhone && (
          <div className="flex items-center justify-between gap-2">
            <dt className="text-[#64748B]">الهاتف:</dt>
            <dd>
              <LtrText>{receipt.customerPhone}</LtrText>
            </dd>
          </div>
        )}
        <div className="flex items-center justify-between gap-2">
          <dt className="text-[#64748B]">طريقة الدفع:</dt>
          <dd className="font-semibold">{getPaymentMethodLabelAr(receipt.paymentMethod)}</dd>
        </div>
        {receipt.issuedByNameAr && (
          <div className="flex items-center justify-between gap-2">
            <dt className="text-[#64748B]">البائع:</dt>
            <dd className="font-semibold">{receipt.issuedByNameAr}</dd>
          </div>
        )}
      </dl>

      {/* Items */}
      {is80mm ? (
        <ul className="divide-y divide-dashed divide-[#CBD5E1] border-b border-[#E2E8F0] py-2 text-xs">
          {receipt.totals.items.map((item) => (
            <li key={item.serial} className="space-y-1 py-2">
              <div className="font-bold text-[#0F172A]">{item.productNameAr}</div>
              <div className="flex items-center justify-between text-[#64748B]">
                <span>سيريال:</span>
                <LtrText>{item.serial}</LtrText>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#64748B]">السعر قبل الضريبة:</span>
                <MoneyDisplay amount={item.unitPriceExclVatEgp} />
              </div>
              {item.discountEgp > 0 && (
                <div className="flex items-center justify-between text-[#059669]">
                  <span>خصم الصنف:</span>
                  <MoneyDisplay amount={item.discountEgp} />
                </div>
              )}
              <div className="flex items-center justify-between">
                <span className="text-[#64748B]">
                  ضريبة (<LtrText mono={false}>{formatNumber(item.vatRatePercent)}%</LtrText>):
                </span>
                <MoneyDisplay amount={item.vatAmountEgp} />
              </div>
              <div className="flex items-center justify-between font-bold">
                <span>إجمالي الوحدة:</span>
                <MoneyDisplay amount={item.lineTotalInclVatEgp} />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full border-collapse text-right text-xs">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]">
                <th className="px-2 py-2">الصنف والمقاس</th>
                <th className="px-2 py-2">السيريال</th>
                <th className="px-2 py-2">السعر قبل الضريبة</th>
                <th className="px-2 py-2">الخصم</th>
                <th className="px-2 py-2">الضريبة</th>
                <th className="px-2 py-2">الإجمالي شامل الضريبة</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {receipt.totals.items.map((item) => (
                <tr key={item.serial}>
                  <td className="px-2 py-2.5 font-semibold">
                    <div>{item.productNameAr}</div>
                    <div className="text-[11px] text-[#64748B]">{item.sizeVariant}</div>
                  </td>
                  <td className="px-2 py-2.5">
                    <LtrText>{item.serial}</LtrText>
                  </td>
                  <td className="px-2 py-2.5">
                    <MoneyDisplay amount={item.unitPriceExclVatEgp} />
                  </td>
                  <td className="px-2 py-2.5">
                    <MoneyDisplay amount={item.discountEgp} />
                  </td>
                  <td className="px-2 py-2.5">
                    <MoneyDisplay amount={item.vatAmountEgp} />
                  </td>
                  <td className="px-2 py-2.5 font-bold">
                    <MoneyDisplay amount={item.lineTotalInclVatEgp} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Backend totals */}
      <dl className="mt-3 space-y-1.5 border-b border-[#E2E8F0] pb-3 text-xs">
        <div className="flex items-center justify-between">
          <dt className="text-[#64748B]">الإجمالي قبل الضريبة:</dt>
          <dd className="font-semibold">
            <MoneyDisplay amount={receipt.totals.subtotalExclVatEgp} />
          </dd>
        </div>
        {receipt.totals.totalDiscountEgp > 0 && (
          <div className="flex items-center justify-between text-[#059669]">
            <dt>إجمالي الخصم:</dt>
            <dd className="font-semibold">
              <MoneyDisplay amount={receipt.totals.totalDiscountEgp} />
            </dd>
          </div>
        )}
        <div className="flex items-center justify-between">
          <dt className="text-[#64748B]">ضريبة القيمة المضافة:</dt>
          <dd className="font-semibold">
            <MoneyDisplay amount={receipt.totals.totalVatEgp} />
          </dd>
        </div>
        <div className="flex items-center justify-between pt-1 text-sm font-bold text-[#0F172A]">
          <dt>الإجمالي المستحق شامل الضريبة:</dt>
          <dd>
            <MoneyDisplay amount={receipt.totals.grandTotalInclVatEgp} />
          </dd>
        </div>
      </dl>

      {/* ETA status + verbatim QR */}
      <div className="mt-3 flex flex-col items-center gap-2 text-center">
        <EtaStatusBadge status={receipt.eta.status} errorMessageAr={receipt.eta.errorMessageAr} />
        {receipt.eta.etaUuid && (
          <div className="text-[11px] text-[#64748B]">
            مرجع ETA: <LtrText>{receipt.eta.etaUuid}</LtrText>
          </div>
        )}
        <div className="rounded-lg border border-[#E2E8F0] bg-white p-2">
          <QRCodeSVG
            value={receipt.qrPayload}
            size={is80mm ? 108 : 124}
            level="M"
            includeMargin={false}
          />
        </div>
        <div className="max-w-full break-all text-[10px] text-[#64748B]">
          <LtrText>{receipt.qrPayload}</LtrText>
        </div>
      </div>
    </article>
  );
};

export const PrintDocumentModal: React.FC<PrintDocumentModalProps> = ({
  isOpen,
  receipt,
  initialFormat = '80MM',
  onClose,
}) => {
  const [format, setFormat] = useState<PrintDocumentFormat>(initialFormat);

  useEffect(() => {
    if (isOpen) {
      setFormat(initialFormat);
    }
  }, [isOpen, initialFormat, receipt?.id]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  if (!isOpen || !receipt) {
    return null;
  }

  const policy = getPrintPolicyView(receipt);

  const handlePrintClick = () => {
    if (!policy.canPrint) return;
    window.print();
  };

  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="print-document-modal-title"
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-3 sm:p-5"
      >
        <div className="flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xl">
          {/* Modal Header */}
          <div className="flex items-center justify-between gap-3 border-b border-[#E2E8F0] px-5 py-3.5">
            <div>
              <h2 id="print-document-modal-title" className="text-base font-bold text-[#0F172A]">
                معاينة وطباعة المستند الضريبي
              </h2>
              <p className="text-xs text-[#64748B]">
                مستند <LtrText>{receipt.invoiceNumber}</LtrText> · {policy.etaKindLabelAr}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق نافذة الطباعة"
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          {/* Print blocked alert or format tabs */}
          <div className="border-b border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3">
            {!policy.canPrint && policy.blockedReasonAr && (
              <div
                role="alert"
                className="mb-3 flex items-start gap-2 rounded-lg border border-[#DC2626]/30 bg-[#DC2626]/5 px-3.5 py-2.5 text-sm text-[#DC2626]"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <div>
                  <div className="font-bold">الطباعة غير مسموحة لهذا المستند</div>
                  <div className="mt-0.5 text-xs">{policy.blockedReasonAr}</div>
                </div>
              </div>
            )}

            <div role="tablist" aria-label="صيغة الطباعة" className="flex flex-wrap gap-2">
              <button
                type="button"
                role="tab"
                aria-selected={format === '80MM'}
                onClick={() => setFormat('80MM')}
                className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
                  format === '80MM'
                    ? 'bg-[#0F766E] text-white'
                    : 'border border-[#E2E8F0] bg-white text-[#0F172A] hover:border-[#0F766E]'
                }`}
              >
                <Receipt className="h-4 w-4" aria-hidden="true" />
                <span>إيصال حراري 80mm</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={format === 'A4'}
                onClick={() => setFormat('A4')}
                className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
                  format === 'A4'
                    ? 'bg-[#0F766E] text-white'
                    : 'border border-[#E2E8F0] bg-white text-[#0F172A] hover:border-[#0F766E]'
                }`}
              >
                <FileText className="h-4 w-4" aria-hidden="true" />
                <span>فاتورة ضريبية A4</span>
              </button>
            </div>
          </div>

          {/* Scrollable sheet preview */}
          <div className="flex-1 overflow-y-auto bg-[#F8FAFC] p-4 sm:p-6">
            <ReceiptPrintTemplate receipt={receipt} format={format} />
          </div>

          {/* Footer actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] bg-white px-5 py-3.5">
            <div className="text-xs text-[#64748B]">
              {policy.canPrint
                ? policy.showWatermark
                  ? 'سيتم طباعة علامة (قيد الاعتماد الضريبي) حتى تأكيد ETA.'
                  : 'المستند معتمد وجاهز للطباعة.'
                : 'الطباعة معطلة لحين معالجة حالة المستند في مصلحة الضرائب.'}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-sm font-semibold text-[#0F172A] hover:bg-[#F8FAFC]"
              >
                إغلاق
              </button>
              <button
                type="button"
                disabled={!policy.canPrint}
                onClick={handlePrintClick}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#0F766E] px-5 py-2 text-sm font-semibold text-white hover:bg-[#115E59] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Printer className="h-4 w-4" aria-hidden="true" />
                <span>طباعة المستند</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Dedicated print-only portal rendered on body */}
      {typeof document !== 'undefined' &&
        policy.canPrint &&
        createPortal(
          <div className="print-only-portal" aria-hidden="true">
            <ReceiptPrintTemplate receipt={receipt} format={format} />
          </div>,
          document.body,
        )}
    </>
  );
};
