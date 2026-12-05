import React, { useEffect, useState } from 'react';
import { LockKeyhole, AlertCircle } from 'lucide-react';
import { useApiClientBundle } from '../../services/api/ApiClientContext';
import { isErpApiError } from '../../services/api/errors';
import { useAuth } from './AuthProvider';
import { ROLE_LABELS_AR } from './permissions';

const ROLE_TO_MOCK_USERNAME: Record<string, string> = {
  OWNER: 'owner',
  MANAGER: 'manager',
  SALES: 'sales',
  WORKSHOP: 'workshop',
};

export const SessionReauthModal: React.FC = () => {
  const { mode } = useApiClientBundle();
  const isMockMode = mode === 'mock';
  const { session, reauthRequired, login, logout } = useAuth();
  const [username, setUsername] = useState(() => {
    if (!isMockMode) return '';
    if (!session) return 'owner';
    return ROLE_TO_MOCK_USERNAME[session.role] ?? 'owner';
  });
  const [password, setPassword] = useState('');
  const [errorAr, setErrorAr] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (reauthRequired && isMockMode && session?.role) {
      setUsername(ROLE_TO_MOCK_USERNAME[session.role] ?? 'owner');
    }
  }, [reauthRequired, isMockMode, session?.role]);

  if (!reauthRequired) {
    return null;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorAr(null);
    setSubmitting(true);
    try {
      await login(username, password);
      setPassword('');
    } catch (err) {
      if (isErpApiError(err)) {
        setErrorAr(err.messageAr);
      } else {
        setErrorAr('تعذر إعادة تسجيل الدخول. تأكد من البيانات والمحاولة مرة أخرى.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="reauth-dialog-title"
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/60 p-4"
    >
      <div className="w-full max-w-md rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-xl">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#0F766E]/10 text-[#0F766E]">
            <LockKeyhole className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 id="reauth-dialog-title" className="text-lg font-bold text-[#0F172A]">
              انتهت الجلسة — إعادة التحقق
            </h2>
            <p className="mt-1 text-sm text-[#64748B]">
              تم حفظ كافة البيانات والمدخلات المفتوحة على الشاشة. أدخل كلمة المرور للمتابعة
              {session ? ` (${session.displayNameAr} · ${ROLE_LABELS_AR[session.role]})` : ''}.
            </p>
          </div>
        </div>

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
            <label htmlFor="reauth-username" className="mb-1.5 block text-sm font-semibold text-[#0F172A]">
              اسم المستخدم
            </label>
            <input
              id="reauth-username"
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
            <label htmlFor="reauth-password" className="mb-1.5 block text-sm font-semibold text-[#0F172A]">
              كلمة المرور
            </label>
            <input
              id="reauth-password"
              type="password"
              dir="ltr"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoFocus
              placeholder={isMockMode ? '123' : undefined}
              autoComplete="current-password"
              className="min-h-[44px] w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-left text-sm text-[#0F172A] focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20"
            />
          </div>

          <div className="flex items-center justify-between gap-3 pt-2">
            <button
              type="button"
              onClick={() => void logout()}
              className="min-h-[44px] rounded-lg border border-[#E2E8F0] px-4 py-2 text-sm font-semibold text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
            >
              تبديل المستخدم
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[44px] flex-1 rounded-lg bg-[#0F766E] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#115E59] disabled:opacity-60"
            >
              {submitting ? 'جارٍ التحقق...' : 'متابعة العمل'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
