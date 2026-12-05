import React from 'react';
import type { Permission } from '../../services/api/types';
import { useAuth } from './AuthProvider';

export interface PermissionGateProps {
  permission: Permission | readonly Permission[];
  requireAll?: boolean;
  mode?: 'hide' | 'disable';
  fallback?: React.ReactNode;
  children: React.ReactNode | ((allowed: boolean) => React.ReactNode);
}

export const PermissionGate: React.FC<PermissionGateProps> = ({
  permission,
  requireAll = false,
  mode = 'hide',
  fallback = null,
  children,
}) => {
  const { hasPermission } = useAuth();
  const allowed = hasPermission(permission, requireAll);

  if (typeof children === 'function') {
    if (!allowed && mode === 'hide') {
      return <>{fallback}</>;
    }
    return <>{children(allowed)}</>;
  }

  if (!allowed) {
    if (mode === 'hide') {
      return <>{fallback}</>;
    }
    return (
      <div
        aria-disabled="true"
        title="ليس لديك صلاحية لتنفيذ هذا الإجراء"
        className="opacity-50 pointer-events-none select-none"
      >
        {children}
      </div>
    );
  }

  return <>{children}</>;
};
