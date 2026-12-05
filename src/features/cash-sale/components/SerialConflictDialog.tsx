import React from 'react';
import { AlertTriangle, RefreshCw, X } from 'lucide-react';
import { LtrText } from '../../../components/LtrText';

export interface SerialConflictDialogProps {
  isOpen: boolean;
  conflictedSerials: string[];
  messageAr: string;
  onRemoveAndRefresh: () => void;
  onClose: () => void;
}

export const SerialConflictDialog: React.FC<SerialConflictDialogProps> = ({
  isOpen,
  conflictedSerials,
  messageAr,
  onRemoveAndRefresh,
  onClose,
}) => {
  if (!isOpen) {
    return null;
  }

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="serial-conflict-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
    >
      <div className="w-full max-w-md rounded-xl border border-[#DC2626]/30 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#DC2626]/10 text-[#DC2626]">
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 id="serial-conflict-title" className="text-base font-bold text-[#0F172A]">
                تعارض في توفر السيريال بالمعرض
              </h2>
              <p className="mt-1 text-sm text-[#64748B]">{messageAr}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق تنبيه التعارض"
            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-[#64748B] hover:bg-[#F8FAFC]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {conflictedSerials.length > 0 && (
          <div className="mt-4 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-xs">
            <span className="font-semibold text-[#64748B]">السيريالات المتأثرة: </span>
            <span className="inline-flex flex-wrap gap-2 font-bold text-[#DC2626]">
              {conflictedSerials.map((serial) => (
                <LtrText key={serial}>{serial}</LtrText>
              ))}
            </span>
          </div>
        )}

        <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-sm font-semibold text-[#0F172A] hover:bg-[#F8FAFC]"
          >
            إغلاق
          </button>
          <button
            type="button"
            onClick={onRemoveAndRefresh}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#DC2626] px-4 py-2 text-sm font-semibold text-white hover:bg-[#B91C1C]"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>تحديث المتاح بالمعرض</span>
          </button>
        </div>
      </div>
    </div>
  );
};
