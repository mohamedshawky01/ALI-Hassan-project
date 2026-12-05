import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, Barcode, MapPin, PackageCheck, Search, X } from 'lucide-react';
import { useAuth } from '../../features/auth/AuthProvider';
import { useErpApi } from '../../services/api/ApiClientContext';
import { isErpApiError } from '../../services/api/errors';
import type { SerialTraceDto, SerialUnitDto } from '../../services/api/types';
import { formatDateTime } from '../../utils/format';
import { LtrText } from '../LtrText';
import { MoneyDisplay } from '../MoneyDisplay';

export interface QuickSerialLookupModalProps {
  isOpen: boolean;
  initialSerial?: string;
  onClose: () => void;
}

const LOCATION_LABELS_AR: Record<SerialUnitDto['location'], string> = {
  SHOWROOM: 'متاح بالمعرض',
  WORKSHOP: 'في الورشة',
  SOLD: 'تم البيع للعميل',
  IN_REPAIR: 'قيد الصيانة',
  RETURNED: 'مرتجع',
  QUARANTINE: 'حجز فحص',
};

const ARABIC_CHAR_REGEX = /[\u0600-\u06FF]/;

export const QuickSerialLookupModal: React.FC<QuickSerialLookupModalProps> = ({
  isOpen,
  initialSerial = '',
  onClose,
}) => {
  const api = useErpApi();
  const { hasPermission, notifyApiError } = useAuth();
  const [query, setQuery] = useState(initialSerial);
  const [loading, setLoading] = useState(false);
  const [unit, setUnit] = useState<SerialUnitDto | null>(null);
  const [trace, setTrace] = useState<SerialTraceDto | null>(null);
  const [errorAr, setErrorAr] = useState<string | null>(null);
  const wasOpenRef = useRef(false);
  const prevInitialSerialRef = useRef(initialSerial);

  const runLookup = useCallback(
    async (serialValue: string) => {
      const trimmed = serialValue.trim();
      if (!trimmed) return;
      if (ARABIC_CHAR_REGEX.test(trimmed)) {
        setErrorAr('غيّر لغة الكيبورد إلى English لقراءة السيريال بشكل صحيح.');
        setUnit(null);
        setTrace(null);
        return;
      }

      setLoading(true);
      setErrorAr(null);
      setUnit(null);
      setTrace(null);

      try {
        const res = await api.lookupSerial(trimmed);
        setUnit(res.data);

        if (hasPermission('lot.trace')) {
          try {
            const traceRes = await api.traceSerial(res.data.serial);
            setTrace(traceRes.data);
          } catch {
            // Trace optional if unit has no recorded trace
          }
        }
      } catch (err) {
        if (notifyApiError(err)) return;
        if (isErpApiError(err)) {
          setErrorAr(err.messageAr);
        } else {
          setErrorAr('تعذر البحث عن السيريال حالياً.');
        }
      } finally {
        setLoading(false);
      }
    },
    [api, hasPermission, notifyApiError],
  );

  useEffect(() => {
    const justOpened = isOpen && !wasOpenRef.current;
    const seedChanged = isOpen && initialSerial !== prevInitialSerialRef.current;
    wasOpenRef.current = isOpen;
    prevInitialSerialRef.current = initialSerial;

    if (justOpened || seedChanged) {
      setQuery(initialSerial);
      setUnit(null);
      setTrace(null);
      setErrorAr(null);
      if (initialSerial.trim()) {
        void runLookup(initialSerial);
      }
    }
  }, [isOpen, initialSerial, runLookup]);

  if (!isOpen) return null;

  const hasArabicInput = ARABIC_CHAR_REGEX.test(query);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="serial-lookup-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
    >
      <div className="w-full max-w-xl rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#0F766E]/10 text-[#0F766E]">
              <Barcode className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 id="serial-lookup-title" className="text-base font-bold text-[#0F172A]">
                فحص سريع بالسيريال
              </h2>
              <p className="text-xs text-[#64748B]">
                امسح الباركود أو أدخل رقم السيريال (مثال: <LtrText>DF-150-2026-0412</LtrText>)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق فحص السيريال"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runLookup(query);
          }}
          className="mt-4 flex gap-2"
        >
          <label htmlFor="quick-serial-input" className="sr-only">
            رقم السيريال
          </label>
          <input
            id="quick-serial-input"
            type="text"
            dir="ltr"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="DF-150-2026-0412"
            className="min-h-[44px] flex-1 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-left font-mono-tabular text-sm text-[#0F172A] focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20"
          />
          <button
            type="submit"
            disabled={loading || !query.trim()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#0F766E] px-4 py-2 text-sm font-semibold text-white hover:bg-[#115E59] disabled:opacity-60"
          >
            <Search className="h-4 w-4" aria-hidden="true" />
            <span>{loading ? 'جارٍ البحث...' : 'بحث'}</span>
          </button>
        </form>

        {hasArabicInput && (
          <div
            role="alert"
            className="mt-3 flex items-center gap-2 rounded-lg border border-[#D97706]/40 bg-[#D97706]/5 px-3 py-2 text-xs font-semibold text-[#D97706]"
          >
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>غيّر لغة الكيبورد إلى English لقراءة السيريال بشكل صحيح.</span>
          </div>
        )}

        {errorAr && !hasArabicInput && (
          <div
            role="alert"
            className="mt-4 flex items-center gap-2 rounded-lg border border-[#DC2626]/30 bg-[#DC2626]/5 px-3 py-2.5 text-sm text-[#DC2626]"
          >
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{errorAr}</span>
          </div>
        )}

        {unit && (
          <div className="mt-5 space-y-4 border-t border-[#E2E8F0] pt-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="text-base font-bold text-[#0F172A]">{unit.productNameAr}</div>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
                  <LtrText className="font-semibold text-[#0F172A]">{unit.serial}</LtrText>
                  <span aria-hidden="true">·</span>
                  <span>المقاس <LtrText>{unit.sizeVariant}</LtrText></span>
                  <span aria-hidden="true">·</span>
                  <span>تصنيع {formatDateTime(unit.manufacturedAt)}</span>
                </div>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F766E]">
                <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{LOCATION_LABELS_AR[unit.location]}</span>
              </span>
            </div>

            <div className="grid grid-cols-2 gap-4 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-sm">
              <div>
                <div className="text-xs text-[#64748B]">سعر البيع (قبل الضريبة)</div>
                <div className="mt-0.5 font-bold text-[#0F172A]">
                  <MoneyDisplay amount={unit.unitPriceExclVatEgp} />
                </div>
              </div>
              <div>
                <div className="text-xs text-[#64748B]">الحالة الحالية</div>
                <div className="mt-0.5 font-semibold text-[#0F172A]">
                  {LOCATION_LABELS_AR[unit.location]}
                </div>
              </div>
            </div>

            {trace && (
              <div className="space-y-2 border-t border-[#E2E8F0] pt-3">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#0F172A]">
                  <PackageCheck className="h-4 w-4 text-[#0F766E]" aria-hidden="true" />
                  <span>التتبع والمكونات المستخدمة</span>
                  {trace.moNumber && (
                    <>
                      <span aria-hidden="true">·</span>
                      <LtrText>{trace.moNumber}</LtrText>
                    </>
                  )}
                </div>
                <ul className="space-y-1 text-xs text-[#64748B]">
                  {trace.consumedLots.map((lot) => (
                    <li key={lot.lotNumber} className="flex items-center justify-between gap-2">
                      <span>{lot.componentNameAr}</span>
                      <LtrText className="text-[#0F172A]">{lot.lotNumber}</LtrText>
                    </li>
                  ))}
                </ul>
                {trace.sale && (
                  <div className="text-xs text-[#64748B]">
                    مباع بمستند <LtrText className="text-[#0F172A]">{trace.sale.documentNumber}</LtrText>
                    {trace.sale.customerNameAr ? ` · ${trace.sale.customerNameAr}` : ''}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
