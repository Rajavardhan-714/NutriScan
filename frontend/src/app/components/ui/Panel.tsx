'use client';

import React from 'react';

export interface PanelProps extends React.HTMLAttributes<HTMLDivElement> {
  surface?: 'sand' | 'cream';
  rounded?: 'card' | 'inner' | 'row' | 'full';
  border?: boolean;
}

export const Panel: React.FC<PanelProps> = ({
  surface = 'sand',
  rounded = 'card',
  border = true,
  children,
  className = '',
  ...props
}) => {
  const surfaceClass = surface === 'cream' ? 'bg-cream' : 'bg-sand';
  const borderClass = border ? 'border border-[rgba(11,59,60,0.08)]' : '';

  const roundedClass = {
    card: 'rounded-card',
    inner: 'rounded-inner',
    row: 'rounded-row',
    full: 'rounded-full',
  }[rounded];

  return (
    <div
      className={`${surfaceClass} ${borderClass} ${roundedClass} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
};
