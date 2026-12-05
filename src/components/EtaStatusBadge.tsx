import React from 'react';
import { CheckCircle2, Clock, MinusCircle, Send, XCircle } from 'lucide-react';
import type { EtaStatus } from '../services/api/types';

export interface EtaStatusBadgeProps {
  status: EtaStatus;
  errorMessageAr?: string;
  className?: string;
}

const ETA_STATUS_CONFIG: Record<
  EtaStatus,
  { labelAr: string; colorClass: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  VALID: {
    labelAr: 'معتمدة (ETA)',
    colorClass: 'text-[#059669]',
    Icon: CheckCircle2,
  },
  SENT: {
    labelAr: 'مرسلة للضرائب',
    colorClass: 'text-[#0F766E]',
    Icon: Send,
  },
  PENDING: {
    labelAr: 'في انتظار الإرسال',
    colorClass: 'text-[#D97706]',
    Icon: Clock,
  },
  REJECTED: {
    labelAr: 'مرفوضة من الضرائب',
    colorClass: 'text-[#DC2626]',
    Icon: XCircle,
  },
  NOT_APPLICABLE: {
    labelAr: 'غير خاضعة',
    colorClass: 'text-[#64748B]',
    Icon: MinusCircle,
  },
};

export const EtaStatusBadge: React.FC<EtaStatusBadgeProps> = ({
  status,
  errorMessageAr,
  className = '',
}) => {
  const { labelAr, colorClass, Icon } = ETA_STATUS_CONFIG[status];

  return (
    <div className={`inline-flex flex-col gap-0.5 ${className}`.trim()}>
      <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${colorClass}`}>
        <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span className="whitespace-nowrap">{labelAr}</span>
      </span>
      {status === 'REJECTED' && errorMessageAr && (
        <span className="text-xs text-[#DC2626]">{errorMessageAr}</span>
      )}
    </div>
  );
};
