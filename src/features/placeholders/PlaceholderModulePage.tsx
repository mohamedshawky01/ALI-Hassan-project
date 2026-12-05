import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Construction } from 'lucide-react';
import { useAuth } from '../auth/AuthProvider';
import type { Permission } from '../../services/api/types';

export interface PlaceholderModulePageProps {
  titleAr: string;
  descriptionAr: string;
  milestoneNumber: number;
  requiredPermissions?: Permission[];
}

export const PlaceholderModulePage: React.FC<PlaceholderModulePageProps> = ({
  titleAr,
  descriptionAr,
  milestoneNumber,
  requiredPermissions,
}) => {
  const { hasPermission } = useAuth();
  const hasAccess =
    !requiredPermissions ||
    requiredPermissions.length === 0 ||
    hasPermission(requiredPermissions);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-xl font-bold text-[#0F172A]">{titleAr}</h1>
        <Link
          to="/"
          className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-sm font-semibold text-[#0F172A] hover:border-[#0F766E] hover:text-[#0F766E]"
        >
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
          <span>العودة للوحة المتابعة</span>
        </Link>
      </div>

      <div className="rounded-xl border border-[#E2E8F0] bg-white p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-lg bg-[#0F766E]/10 text-[#0F766E]">
          <Construction className="h-6 w-6" aria-hidden="true" />
        </div>

        <h2 className="mt-4 text-lg font-bold text-[#0F172A]">
          هذه الشاشة غير مبنية بعد — مجدولة في المرحلة {milestoneNumber}
        </h2>
        <p className="mx-auto mt-2 max-w-lg text-sm text-[#64748B]">{descriptionAr}</p>

        {!hasAccess && (
          <p className="mt-3 text-xs font-semibold text-[#D97706]">
            ملاحظة: دورك الوظيفي الحالي لا يمتلك صلاحية تنفيذ إجراءات هذه الوحدة.
          </p>
        )}
      </div>
    </div>
  );
};
