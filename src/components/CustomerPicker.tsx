import React, { useMemo, useState } from 'react';
import { Check, Plus, Search, UserPlus, X } from 'lucide-react';
import { useAuth } from '../features/auth/AuthProvider';
import { useErpApi } from '../services/api/ApiClientContext';
import { isErpApiError } from '../services/api/errors';
import type { CustomerDto } from '../services/api/types';
import { idempotencyStore } from '../services/resilience/IdempotencyStore';
import { LtrText } from './LtrText';

export interface CustomerPickerProps {
  customers: CustomerDto[];
  selectedCustomerId: string;
  onSelect: (customer: CustomerDto) => void;
  onCustomerCreated: (customer: CustomerDto) => void;
  disabled?: boolean;
}

const QUICK_CUSTOMER_OP_ID = 'customer.quickCreate';

export const CustomerPicker: React.FC<CustomerPickerProps> = ({
  customers,
  selectedCustomerId,
  onSelect,
  onCustomerCreated,
  disabled = false,
}) => {
  const api = useErpApi();
  const { notifyApiError } = useAuth();

  const [search, setSearch] = useState('');
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [nameAr, setNameAr] = useState('');
  const [phone, setPhone] = useState('');
  const [taxId, setTaxId] = useState('');
  const [nationalId, setNationalId] = useState('');
  const [addressAr, setAddressAr] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [errorAr, setErrorAr] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.nameAr.toLowerCase().includes(q) ||
        (c.phone && c.phone.includes(q)) ||
        (c.taxId && c.taxId.toLowerCase().includes(q)),
    );
  }, [customers, search]);

  const handleQuickCreate = async () => {
    if (!nameAr.trim()) {
      setErrorAr('يرجى إدخال اسم العميل.');
      return;
    }

    setIsSaving(true);
    setErrorAr(null);
    const payloadWithoutKey = {
      nameAr: nameAr.trim(),
      phone: phone.trim() || undefined,
      taxId: taxId.trim() || undefined,
      nationalId: nationalId.trim() || undefined,
      addressAr: addressAr.trim() || undefined,
    };
    const key = idempotencyStore.getOrCreateKey(
      QUICK_CUSTOMER_OP_ID,
      payloadWithoutKey,
      'إضافة عميل جديد',
    );
    idempotencyStore.markInFlight(QUICK_CUSTOMER_OP_ID);

    try {
      const res = await api.createCustomer({
        ...payloadWithoutKey,
        idempotencyKey: key,
      });
      idempotencyStore.markResolved(QUICK_CUSTOMER_OP_ID);
      onCustomerCreated(res.data);
      onSelect(res.data);
      setQuickAddOpen(false);
      setNameAr('');
      setPhone('');
      setTaxId('');
      setNationalId('');
      setAddressAr('');
      setSearch('');
    } catch (err) {
      idempotencyStore.markResolved(QUICK_CUSTOMER_OP_ID);
      if (notifyApiError(err)) return;
      setErrorAr(isErpApiError(err) ? err.messageAr : 'تعذر حفظ العميل الجديد.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor="customer-picker-search" className="text-xs font-bold text-[#0F172A]">
          العميل <span className="text-[#DC2626]">*</span>
        </label>
        <button
          type="button"
          disabled={disabled}
          onClick={() => {
            setQuickAddOpen((prev) => !prev);
            setErrorAr(null);
          }}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#0F766E]/30 bg-white px-2.5 py-1 text-xs font-semibold text-[#0F766E] hover:border-[#0F766E] disabled:opacity-50"
        >
          {quickAddOpen ? (
            <>
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              <span>إلغاء الإضافة</span>
            </>
          ) : (
            <>
              <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>عميل جديد سريع</span>
            </>
          )}
        </button>
      </div>

      {quickAddOpen ? (
        <div
          className="space-y-3 rounded-lg border border-[#0F766E]/30 bg-[#F8FAFC] p-3.5"
        >
          <div className="text-xs font-bold text-[#0F172A]">تسجيل عميل جديد وإضافته للطلب</div>

          {errorAr && (
            <div
              role="alert"
              className="rounded-lg border border-[#DC2626]/30 bg-[#DC2626]/5 px-3 py-2 text-xs font-semibold text-[#DC2626]"
            >
              {errorAr}
            </div>
          )}

          <div>
            <label htmlFor="quick-customer-name" className="block text-xs font-semibold text-[#0F172A]">
              اسم العميل / المنشأة <span className="text-[#DC2626]">*</span>
            </label>
            <input
              id="quick-customer-name"
              type="text"
              value={nameAr}
              onChange={(e) => setNameAr(e.target.value)}
              placeholder="مثال: أسواق السلام التجارية"
              className="mt-1 min-h-[44px] w-full rounded-lg border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div>
              <label htmlFor="quick-customer-phone" className="block text-xs font-semibold text-[#0F172A]">
                رقم الهاتف
              </label>
              <input
                id="quick-customer-phone"
                type="tel"
                dir="ltr"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="01012345678"
                className="mt-1 min-h-[44px] w-full rounded-lg border border-[#E2E8F0] bg-white px-3 text-left font-mono-tabular text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="quick-customer-tax" className="block text-xs font-semibold text-[#0F172A]">
                الرقم الضريبي
              </label>
              <input
                id="quick-customer-tax"
                type="text"
                dir="ltr"
                value={taxId}
                onChange={(e) => setTaxId(e.target.value)}
                placeholder="301-442-819"
                className="mt-1 min-h-[44px] w-full rounded-lg border border-[#E2E8F0] bg-white px-3 text-left font-mono-tabular text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div>
              <label htmlFor="quick-customer-nid" className="block text-xs font-semibold text-[#0F172A]">
                الرقم القومي
              </label>
              <input
                id="quick-customer-nid"
                type="text"
                dir="ltr"
                value={nationalId}
                onChange={(e) => setNationalId(e.target.value)}
                placeholder="29501011234567"
                className="mt-1 min-h-[44px] w-full rounded-lg border border-[#E2E8F0] bg-white px-3 text-left font-mono-tabular text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="quick-customer-address" className="block text-xs font-semibold text-[#0F172A]">
                العنوان
              </label>
              <input
                id="quick-customer-address"
                type="text"
                value={addressAr}
                onChange={(e) => setAddressAr(e.target.value)}
                placeholder="مدينة نصر، القاهرة"
                className="mt-1 min-h-[44px] w-full rounded-lg border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              disabled={isSaving}
              onClick={() => void handleQuickCreate()}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-[#0F766E] px-4 py-2 text-xs font-bold text-white hover:bg-[#115E59] disabled:opacity-60"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>{isSaving ? 'جارٍ الحفظ...' : 'حفظ واختيار العميل'}</span>
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-[#64748B]"
              aria-hidden="true"
            />
            <input
              id="customer-picker-search"
              type="text"
              disabled={disabled}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ابحث باسم العميل أو الهاتف أو الرقم الضريبي..."
              className="min-h-[44px] w-full rounded-lg border border-[#E2E8F0] bg-white pr-9 pl-3 text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none disabled:bg-[#F8FAFC]"
            />
          </div>

          <ul
            role="listbox"
            aria-label="قائمة العملاء"
            className="max-h-44 divide-y divide-[#E2E8F0] overflow-y-auto rounded-lg border border-[#E2E8F0] bg-white"
          >
            {filtered.length === 0 ? (
              <li className="px-3.5 py-3 text-center text-xs text-[#64748B]">
                لا يوجد عميل مطابق — استخدم زر «عميل جديد سريع».
              </li>
            ) : (
              filtered.map((customer) => {
                const selected = customer.id === selectedCustomerId;
                return (
                  <li key={customer.id} role="option" aria-selected={selected}>
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => onSelect(customer)}
                      className={`flex min-h-[48px] w-full items-center justify-between gap-3 px-3.5 py-2 text-right transition-colors ${
                        selected ? 'bg-[#0F766E]/10 text-[#0F766E]' : 'hover:bg-[#F8FAFC]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-[#0F172A]">
                          {customer.nameAr}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
                          {customer.phone && <LtrText>{customer.phone}</LtrText>}
                          {customer.taxId && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>
                                ضريبي: <LtrText>{customer.taxId}</LtrText>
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
        </>
      )}
    </div>
  );
};
