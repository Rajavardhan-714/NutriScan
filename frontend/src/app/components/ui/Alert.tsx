'use client';

import React from 'react';

export interface AlertProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'tangerine' | 'honey-yellow' | 'leaf' | 'info';
  title?: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
}

export const Alert: React.FC<AlertProps> = ({
  variant = 'tangerine',
  title,
  icon,
  action,
  children,
  className = '',
  ...props
}) => {
  const borderClasses = {
    tangerine: 'border-l-4 border-l-tangerine',
    'honey-yellow': 'border-l-4 border-l-honey-yellow',
    leaf: 'border-l-4 border-l-leaf',
    info: 'border-l-4 border-l-deep-teal',
  }[variant];

  return (
    <div
      role="alert"
      className={`bg-sand border-y border-r border-[rgba(11,59,60,0.08)] rounded-r-inner rounded-l-[4px] p-4 flex items-start gap-3.5 ${borderClasses} ${className}`}
      {...props}
    >
      {icon && <div className="shrink-0 mt-0.5 text-deep-teal">{icon}</div>}
      <div className="flex-1 min-w-0">
        {title && (
          <h4 className="font-display text-[15px] md:text-[16px] font-semibold text-deep-teal mb-0.5">
            {title}
          </h4>
        )}
        <div className="font-body text-[13px] md:text-[14px] text-muted-teal leading-relaxed">
          {children}
        </div>
      </div>
      {action && <div className="shrink-0 ml-2">{action}</div>}
    </div>
  );
};
