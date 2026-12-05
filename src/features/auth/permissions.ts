import type { Permission, UserRole } from '../../services/api/types';

export const ROLE_LABELS_AR: Record<UserRole, string> = {
  OWNER: 'المالك',
  MANAGER: 'مدير التشغيل',
  SALES: 'مبيعات المعرض',
  WORKSHOP: 'فني الورشة',
};

export function checkPermissions(
  userPermissions: readonly Permission[] | undefined,
  required: Permission | readonly Permission[],
  requireAll = false,
): boolean {
  if (!userPermissions || userPermissions.length === 0) {
    return false;
  }
  const requiredList = Array.isArray(required) ? required : [required];
  if (requiredList.length === 0) {
    return true;
  }
  if (requireAll) {
    return requiredList.every((perm) => userPermissions.includes(perm));
  }
  return requiredList.some((perm) => userPermissions.includes(perm));
}
