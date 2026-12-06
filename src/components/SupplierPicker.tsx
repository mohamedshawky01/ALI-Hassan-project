import React, { useMemo, useState } from 'react';
import { Check, Search } from 'lucide-react';
import type { SupplierDto } from '../services/api/types';
import { LtrText } from './LtrText';

export interface SupplierPickerProps {
  suppliers: SupplierDto[];
  selectedSupplierId: string;
  onSelect: (supplier: SupplierDto) => void;
  disabled?: boolean;
}

export const SupplierPicker: React.FC<SupplierPickerProps> = ({
  suppliers,
  selectedSupplierId,
  onSelect,
  disabled = false,
}) => {
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return suppliers;
    return suppliers.filter(
      (s) =>
        s.nameAr.toLowerCase().includes(q) ||
        (s.phone && s.phone.includes(q)) ||
        (s.taxId && s.taxId.toLowerCase().includes(q)),
    );
  }, [suppliers, search]);

  return (
    <div className="space-y-2.5">
      <label htmlFor="supplier-picker-search" className="block text-xs font-bold text-[#0F172A]">
        المورد <span className="text-[#DC2626]">*</span>
      </label>

      <div className="relative">
        <Search
          className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-[#64748B]"
          aria-hidden="true"
        />
        <input
          id="supplier-picker-search"
          type="text"
          disabled={disabled}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="ابحث باسم المورد أو الهاتف أو الرقم الضريبي..."
          className="min-h-[44px] w-full rounded-lg border border-[#E2E8F0] bg-white pr-9 pl-3 text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none disabled:bg-[#F8FAFC]"
        />
      </div>

      <ul
        role="listbox"
        aria-label="قائمة الموردين"
        className="max-h-44 divide-y divide-[#E2E8F0] overflow-y-auto rounded-lg border border-[#E2E8F0] bg-white"
      >
        {filtered.length === 0 ? (
          <li className="px-3.5 py-3 text-center text-xs text-[#64748B]">
            لا يوجد مورد مطابق.
          </li>
        ) : (
          filtered.map((supplier) => {
            const selected = supplier.id === selectedSupplierId;
            return (
              <li key={supplier.id} role="option" aria-selected={selected}>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => onSelect(supplier)}
                  className={`flex min-h-[48px] w-full items-center justify-between gap-3 px-3.5 py-2 text-right transition-colors ${
                    selected ? 'bg-[#0F766E]/10 text-[#0F766E]' : 'hover:bg-[#F8FAFC]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-[#0F172A]">
                      {supplier.nameAr}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
                      {supplier.phone && <LtrText>{supplier.phone}</LtrText>}
                      {supplier.taxId && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>
                            ضريبي: <LtrText>{supplier.taxId}</LtrText>
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                  {selected && <Check className="h-4 w-4 shrink-0 text-[#0F766E]" aria-hidden="true" />}
                </button>
              </li>
            );
          })
        )}
      </ul>
    </div>
  );
};
