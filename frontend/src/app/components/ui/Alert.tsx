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

  const defaultIcon =
    variant === 'leaf' ? (
      <svg aria-hidden="true" viewBox="0 0 24 24" className="w-5 h-5 text-leaf" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="9" />
        <path d="m9 12 2 2 4-4" />
      </svg>
    ) : variant === 'info' ? (
      <svg aria-hidden="true" viewBox="0 0 24 24" className="w-5 h-5 text-deep-teal" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="9" />
        <line x1="12" y1="11" x2="12" y2="16" />
        <circle cx="12" cy="8" r="0.5" fill="currentColor" />
      </svg>
    ) : (
      <svg aria-hidden="true" viewBox="0 0 24 24" className={`w-5 h-5 ${variant === 'honey-yellow' ? 'text-honey-yellow' : 'text-tangerine'}`} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="9" />
        <line x1="12" y1="8" x2="12" y2="12" />
        <circle cx="12" cy="16" r="0.5" fill="currentColor" />
      </svg>
    );

  const resolvedIcon = icon !== undefined ? icon : defaultIcon;

  return (
    <div
      role="alert"
      className={`bg-cream border-y border-r border-[rgba(11,59,60,0.08)] rounded-r-inner rounded-l-[4px] p-4 flex ${title ? 'items-start' : 'items-center'} gap-3 ${borderClasses} ${className}`}
      {...props}
    >
      {resolvedIcon && <div className={`shrink-0 ${title ? 'mt-0.5' : ''} text-deep-teal`}>{resolvedIcon}</div>}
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
