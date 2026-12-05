import React, { useMemo, useRef, useState } from 'react';
import { AlertTriangle, Barcode, Check, CheckCircle2, Plus, Search } from 'lucide-react';
import type { FridgeSizeVariant, SerialUnitDto } from '../services/api/types';
import { LtrText } from './LtrText';
import { MoneyDisplay } from './MoneyDisplay';
import {
  detectArabicKeyboardInput,
  filterShowroomSerials,
  isScannerTerminatorKey,
  normalizeSerialInput,
  resolveScannedSerial,
} from './scannerUtils';

export interface ScannerSerialSelectorProps {
  availableSerials: SerialUnitDto[];
  selectedSerials: string[];
  onSelectSerial: (unit: SerialUnitDto) => void;
  onResolveUnknownSerial?: (serial: string) => Promise<string | null>;
  disabled?: boolean;
  isLoadingStock?: boolean;
  autoFocus?: boolean;
  onFocusChange?: (focused: boolean) => void;
}

const SIZE_FILTER_OPTIONS: Array<{ value: FridgeSizeVariant | 'ALL'; labelAr: string }> = [
  { value: 'ALL', labelAr: 'كل المقاسات' },
  { value: '150CM', labelAr: '150 سم' },
  { value: '200CM', labelAr: '200 سم' },
  { value: '250CM', labelAr: '250 سم' },
];

export const ScannerSerialSelector: React.FC<ScannerSerialSelectorProps> = ({
  availableSerials,
  selectedSerials,
  onSelectSerial,
  onResolveUnknownSerial,
  disabled = false,
  isLoadingStock = false,
  autoFocus = true,
  onFocusChange,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [query, setQuery] = useState('');
  const [sizeFilter, setSizeFilter] = useState<FridgeSizeVariant | 'ALL'>('ALL');
  const [arabicKeyboardDetected, setArabicKeyboardDetected] = useState(false);
  const [feedback, setFeedback] = useState<{
    tone: 'error' | 'warning' | 'success';
    messageAr: string;
  } | null>(null);
  const [isLookingUpRemote, setIsLookingUpRemote] = useState(false);

  const selectedSet = useMemo(
    () => new Set(selectedSerials.map((s) => s.trim().toUpperCase())),
    [selectedSerials],
  );

  const filteredSerials = useMemo(
    () => filterShowroomSerials(availableSerials, query, sizeFilter),
    [availableSerials, query, sizeFilter],
  );

  const focusScannerInput = () => {
    window.setTimeout(() => {
      inputRef.current?.focus();
    }, 0);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextVal = e.target.value;
    setQuery(nextVal);
    const hasArabic = detectArabicKeyboardInput(nextVal);
    setArabicKeyboardDetected(hasArabic);
    if (hasArabic) {
      setFeedback({
        tone: 'warning',
        messageAr: 'غيّر لغة الكيبورد إلى English لقراءة السيريال بشكل صحيح.',
      });
    } else if (feedback?.tone === 'warning' || feedback?.tone === 'error') {
      setFeedback(null);
    }
  };

  const handleScanSubmit = async (rawValue: string) => {
    if (disabled) return;
    const resolution = resolveScannedSerial(rawValue, availableSerials, selectedSerials);

    if (resolution.status === 'EMPTY') {
      return;
    }

    if (resolution.status === 'ARABIC_KEYBOARD') {
      setArabicKeyboardDetected(true);
      setFeedback({ tone: 'warning', messageAr: resolution.messageAr });
      focusScannerInput();
      return;
    }

    if (resolution.status === 'ALREADY_IN_CART') {
      setFeedback({ tone: 'warning', messageAr: resolution.messageAr });
      setQuery('');
      focusScannerInput();
      return;
    }

    if (resolution.status === 'MATCHED') {
      onSelectSerial(resolution.unit);
      setQuery('');
      setArabicKeyboardDetected(false);
      setFeedback({
        tone: 'success',
        messageAr: `تمت إضافة السيريال ${resolution.unit.serial} إلى الفاتورة.`,
      });
      focusScannerInput();
      return;
    }

    if (resolution.status === 'NOT_FOUND') {
      const normalized = normalizeSerialInput(rawValue);
      if (onResolveUnknownSerial) {
        setIsLookingUpRemote(true);
        try {
          const remoteMsg = await onResolveUnknownSerial(normalized);
          setFeedback({
            tone: 'error',
            messageAr: remoteMsg ?? resolution.messageAr,
          });
        } finally {
          setIsLookingUpRemote(false);
          focusScannerInput();
        }
      } else {
        setFeedback({ tone: 'error', messageAr: resolution.messageAr });
        focusScannerInput();
      }
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (/^F\d{1,2}$/.test(e.key)) {
      e.stopPropagation();
    }

    if (isScannerTerminatorKey(e.key) && query.trim().length > 0) {
      e.preventDefault();
      e.stopPropagation();
      void handleScanSubmit(query);
    }
  };

  const handlePickRow = (unit: SerialUnitDto) => {
    if (disabled || selectedSet.has(unit.serial.toUpperCase())) return;
    onSelectSerial(unit);
    setQuery('');
    setArabicKeyboardDetected(false);
    setFeedback({
      tone: 'success',
      messageAr: `تمت إضافة السيريال ${unit.serial} إلى الفاتورة.`,
    });
    focusScannerInput();
  };

  return (
    <section
      aria-label="مسح واختيار السيريال"
      className="min-w-0 overflow-hidden rounded-xl border border-[#E2E8F0] bg-white p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0F766E]/10 text-[#0F766E]">
            <Barcode className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <label
              htmlFor="cash-sale-scanner-input"
              className="block text-sm font-bold text-[#0F172A]"
            >
              مسح باركود السيريال أو الاختيار من المعرض
            </label>
            <p className="text-xs text-[#64748B]">
              يقبل القارئ السريع مباشرة مع Enter أو Tab — تأكد أن الكيبورد English
            </p>
          </div>
        </div>

        <span className="text-xs font-semibold text-[#64748B] tabular-nums">
          المتاح بالمعرض: {availableSerials.length}
        </span>
      </div>

      {/* Zero-debounce scanner input */}
      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-[#64748B]"
            aria-hidden="true"
          />
          <input
            ref={inputRef}
            id="cash-sale-scanner-input"
            type="text"
            dir="ltr"
            autoFocus={autoFocus}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="characters"
            spellCheck={false}
            disabled={disabled}
            value={query}
            onChange={handleInputChange}
            onKeyDown={handleKeyDown}
            onFocus={() => onFocusChange?.(true)}
            onBlur={() => onFocusChange?.(false)}
            placeholder="DF-150-2026-0412"
            aria-describedby="scanner-input-feedback"
            className={`min-h-[46px] w-full rounded-lg border bg-white pr-10 pl-3 text-left font-mono-tabular text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none disabled:bg-[#F8FAFC] ${
              arabicKeyboardDetected
                ? 'border-[#D97706] ring-2 ring-[#D97706]/20'
                : 'border-[#E2E8F0] focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15'
            }`}
          />
        </div>

        <button
          type="button"
          disabled={disabled || !query.trim() || isLookingUpRemote}
          onClick={() => void handleScanSubmit(query)}
          className="inline-flex min-h-[46px] shrink-0 items-center justify-center gap-2 rounded-lg bg-[#0F766E] px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#115E59] disabled:opacity-50"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>{isLookingUpRemote ? 'جارٍ الفحص...' : 'إضافة السيريال'}</span>
        </button>
      </div>

      {/* Inline feedback / Arabic keyboard alert */}
      <div id="scanner-input-feedback" aria-live="polite" className="mt-2">
        {feedback && (
          <div
            role={feedback.tone === 'error' || feedback.tone === 'warning' ? 'alert' : 'status'}
            className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold ${
              feedback.tone === 'warning'
                ? 'border-[#D97706]/40 bg-[#D97706]/10 text-[#B45309]'
                : feedback.tone === 'error'
                  ? 'border-[#DC2626]/30 bg-[#DC2626]/5 text-[#DC2626]'
                  : 'border-[#059669]/30 bg-[#059669]/5 text-[#059669]'
            }`}
          >
            {feedback.tone === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span>{feedback.messageAr}</span>
          </div>
        )}
      </div>

      {/* Variant quick filter tabs */}
      <div className="mt-4 flex flex-wrap items-center gap-1.5 border-b border-[#E2E8F0] pb-3">
        {SIZE_FILTER_OPTIONS.map((opt) => {
          const active = sizeFilter === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => setSizeFilter(opt.value)}
              className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                active
                  ? 'bg-[#0F766E] text-white'
                  : 'border border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A] hover:border-[#0F766E]'
              }`}
            >
              {opt.labelAr}
            </button>
          );
        })}
      </div>

      {/* Showroom available serials list */}
      <div className="mt-3">
        {isLoadingStock ? (
          <div className="py-4 text-center text-xs text-[#64748B]">
            جارٍ تحميل الوحدات المتاحة بالمعرض...
          </div>
        ) : filteredSerials.length === 0 ? (
          <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-4 text-center text-xs text-[#64748B]">
            لا توجد وحدات مطابقة في مخزون المعرض حالياً.
          </div>
        ) : (
          <ul className="max-h-64 divide-y divide-[#E2E8F0] overflow-y-auto rounded-lg border border-[#E2E8F0]">
            {filteredSerials.map((unit) => {
              const isAdded = selectedSet.has(unit.serial.toUpperCase());
              return (
                <li key={unit.serial}>
                  <button
                    type="button"
                    disabled={disabled || isAdded}
                    onClick={() => handlePickRow(unit)}
                    className={`flex min-h-[52px] w-full items-center justify-between gap-3 px-3.5 py-2.5 text-right transition-colors ${
                      isAdded
                        ? 'bg-[#F8FAFC] text-[#64748B]'
                        : 'bg-white hover:bg-[#0F766E]/5 disabled:opacity-60'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="text-sm font-bold text-[#0F172A]">
                          <LtrText>{unit.serial}</LtrText>
                        </span>
                        <span className="text-xs font-semibold text-[#64748B]">
                          {unit.sizeVariant}
                        </span>
                      </div>
                      <div className="truncate text-xs text-[#64748B]">{unit.productNameAr}</div>
                    </div>

                    <div className="flex shrink-0 items-center gap-3">
                      <div className="text-left">
                        <div className="text-sm font-bold text-[#0F172A]">
                          <MoneyDisplay amount={unit.unitPriceExclVatEgp} />
                        </div>
                        <div className="text-[11px] text-[#64748B]">قبل الضريبة</div>
                      </div>

                      {isAdded ? (
                        <span className="inline-flex min-h-[36px] items-center gap-1 text-xs font-semibold text-[#059669]">
                          <Check className="h-4 w-4" aria-hidden="true" />
                          <span>مضاف</span>
                        </span>
                      ) : (
                        <span className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#0F766E]/30 px-2.5 py-1 text-xs font-semibold text-[#0F766E]">
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>إضافة</span>
                        </span>
                      )}
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
};
