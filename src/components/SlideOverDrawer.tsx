import React, { useEffect } from 'react';
import { X } from 'lucide-react';

export interface SlideOverDrawerProps {
  isOpen: boolean;
  titleId: string;
  titleAr: React.ReactNode;
  subtitleAr?: React.ReactNode;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
  maxWidthClassName?: string;
}

/**
 * RTL slide-over drawer used by the operational workspaces.
 * Keeps a single scroll region and a 44px close target.
 */
export const SlideOverDrawer: React.FC<SlideOverDrawerProps> = ({
  isOpen,
  titleId,
  titleAr,
  subtitleAr,
  onClose,
  children,
  footer,
  maxWidthClassName = 'max-w-2xl',
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/50"
    >
      <div
        className={`flex h-full w-full ${maxWidthClassName} flex-col border-r border-[#E2E8F0] bg-white shadow-2xl`}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#E2E8F0] px-5 py-4">
          <div className="min-w-0">
            <h2 id={titleId} className="text-base font-bold text-[#0F172A]">
              {titleAr}
            </h2>
            {subtitleAr && <div className="mt-0.5 text-xs text-[#64748B]">{subtitleAr}</div>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق النافذة"
            className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">{children}</div>

        {footer && (
          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3.5">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
};
