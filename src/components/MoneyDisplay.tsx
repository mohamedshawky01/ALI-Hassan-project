import React from 'react';
import { formatNumber } from '../utils/format';
import { LtrText } from './LtrText';

export interface MoneyDisplayProps {
  amount: number;
  className?: string;
}

export const MoneyDisplay: React.FC<MoneyDisplayProps> = ({ amount, className = '' }) => {
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  const hasDecimals = Math.round(safeAmount * 100) % 100 !== 0;

  return (
    <span className={`inline-flex items-baseline gap-1 whitespace-nowrap tabular-nums ${className}`.trim()}>
      <LtrText mono={false}>{formatNumber(safeAmount, hasDecimals ? 2 : 0)}</LtrText>
      <span className="text-[0.85em] font-semibold">ج.م</span>
    </span>
  );
};
