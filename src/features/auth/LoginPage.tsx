import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, LogIn, ShieldCheck } from 'lucide-react';
import { useApiClientBundle } from '../../services/api/ApiClientContext';
import { isErpApiError } from '../../services/api/errors';
import type { UserRole } from '../../services/api/types';
import { useAuth } from './AuthProvider';
import { ROLE_LABELS_AR } from './permissions';

interface RolePreset {
  username: string;
  password: string;
  displayNameAr: string;
  role: UserRole;
  summaryAr: string;
}

const DEMO_ROLE_PRESETS: RolePreset[] = [
  {
    username: 'owner',
    password: '123',
    displayNameAr: 'أحمد المنشاوي',
    role: 'OWNER',
    summaryAr: 'كافة الصلاحيات · عرض التكلفة والهامش · استثناءات الضمان',
  },
  {
    username: 'manager',
    password: '123',
    displayNameAr: 'طارق عبد الله',
    role: 'MANAGER',
    summaryAr: 'التشغيل والاعتمادات · عرض التكلفة والهامش · بدون تعديل الاستثناءات',
  },
  {
    username: 'sales',
    password: '123',
    displayNameAr: 'سارة محمود',
    role: 'SALES',
    summaryAr: 'البيع النقدي والطلبات والتحصيل · بدون التكلفة أو الهامش أو التصنيع',
  },
  {
    username: 'workshop',
    password: '123',
    displayNameAr: 'محمود حسن',
    role: 'WORKSHOP',
    summaryAr: 'أوامر التصنيع والتحويل والاستلام والصيانة · بدون البيع أو الهامش',
  },
];

export const LoginPage: React.FC = () => {
  const { mode } = useApiClientBundle();
  const isMockMode = mode === 'mock';
  const { login } = useAuth();
  const navigate = useNavigate();
  const [username, setUsername] = useState(() => (isMockMode ? 'owner' : ''));
  const [password, setPassword] = useState(() => (isMockMode ? '123' : ''));
  const [errorAr, setErrorAr] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const performLogin = async (u: string, p: string) => {
    setErrorAr(null);
    setSubmitting(true);
    try {
      await login(u, p);
      navigate('/', { replace: true });
    } catch (err) {
      if (isErpApiError(err)) {
        setErrorAr(err.messageAr);
      } else {
        setErrorAr('حدث خطأ أثناء تسجيل الدخول. حاول مرة أخرى.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void performLogin(username, password);
  };

  return (
    <div className="min-h-dvh bg-[#F8FAFC] flex flex-col">
      <header className="bg-[#0F766E] text-white border-b border-[#115E59]">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4 sm:px-6">
          <span className="text-base font-bold tracking-tight whitespace-nowrap">
            المبرد المصري — نظام إدارة المعرض والورشة
          </span>
          <span className="text-xs text-white/80 whitespace-nowrap">
            بوابة التشغيل الموحدة
          </span>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center px-4 py-8 sm:px-6">
        <div
          className={
            isMockMode
              ? 'grid gap-6 lg:grid-cols-12 items-start'
              : 'mx-auto w-full max-w-md'
          }
        >
          <section
            className={`rounded-xl border border-[#E2E8F0] bg-white p-6 ${
              isMockMode ? 'lg:col-span-5' : ''
            }`}
          >
            <h1 className="text-xl font-bold text-[#0F172A]">تسجيل الدخول</h1>
            <p className="mt-1 text-sm text-[#64748B]">
              سجّل الدخول بحساب التشغيل لعرض الصلاحيات المرتبطة بدورك الوظيفي.
            </p>

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              {errorAr && (
                <div
                  role="alert"
                  className="flex items-center gap-2 rounded-lg border border-[#DC2626]/30 bg-[#DC2626]/5 px-3 py-2.5 text-sm text-[#DC2626]"
                >
                  <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{errorAr}</span>
                </div>
              )}

              <div>
                <label htmlFor="login-username" className="mb-1.5 block text-sm font-semibold text-[#0F172A]">
                  اسم المستخدم
                </label>
                <input
                  id="login-username"
                  type="text"
                  dir="ltr"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  required
                  autoComplete="username"
                  className="min-h-[44px] w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-left text-sm text-[#0F172A] focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20"
                />
              </div>

              <div>
                <label htmlFor="login-password" className="mb-1.5 block text-sm font-semibold text-[#0F172A]">
                  كلمة المرور
                </label>
                <input
                  id="login-password"
                  type="password"
                  dir="ltr"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  autoComplete="current-password"
                  className="min-h-[44px] w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-left text-sm text-[#0F172A] focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#0F766E] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#115E59] disabled:opacity-60"
              >
                <LogIn className="h-4 w-4" aria-hidden="true" />
                <span>{submitting ? 'جارٍ الدخول...' : 'دخول إلى النظام'}</span>
              </button>
            </form>
          </section>

          {isMockMode && (
            <section className="rounded-xl border border-[#E2E8F0] bg-white p-6 lg:col-span-7">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-[#0F766E]" aria-hidden="true" />
                <h2 className="text-base font-bold text-[#0F172A]">
                  حسابات الأدوار التشغيلية (التحقق من مصفوفة الصلاحيات)
                </h2>
              </div>
              <p className="mt-1 text-sm text-[#64748B]">
                اختر أي دور لتسجيل الدخول المباشر والتحقق من إخفاء الحقول والإجراءات غير المصرح بها (كلمة المرور الافتراضية: <bdi dir="ltr" className="font-mono-tabular">123</bdi>).
              </p>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {DEMO_ROLE_PRESETS.map((preset) => (
                  <button
                    key={preset.role}
                    type="button"
                    disabled={submitting}
                    onClick={() => {
                      setUsername(preset.username);
                      setPassword(preset.password);
                      void performLogin(preset.username, preset.password);
                    }}
                    className="min-h-[44px] rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-right transition-colors hover:border-[#0F766E] hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-[#0F172A]">{preset.displayNameAr}</span>
                      <span className="text-xs font-semibold text-[#0F766E]">{ROLE_LABELS_AR[preset.role]}</span>
                    </div>
                    <div className="mt-1 text-xs text-[#64748B] leading-relaxed">{preset.summaryAr}</div>
                    <div className="mt-2 text-xs text-[#94A3B8]">
                      المستخدم: <bdi dir="ltr" className="font-mono-tabular text-[#0F172A]">{preset.username}</bdi>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
      </main>
    </div>
  );
};
