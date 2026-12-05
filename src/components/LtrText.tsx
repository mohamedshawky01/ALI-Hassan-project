import React from 'react';

export interface LtrTextProps {
  children: React.ReactNode;
  mono?: boolean;
  className?: string;
}

export const LtrText: React.FC<LtrTextProps> = ({ children, mono = true, className = '' }) => {
  return (
    <bdi
      dir="ltr"
      className={`inline-block ${mono ? 'font-mono-tabular' : 'tabular-nums'} ${className}`.trim()}
    >
      {children}
    </bdi>
  );
};
