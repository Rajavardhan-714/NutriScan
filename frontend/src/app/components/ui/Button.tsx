'use client';

import React from 'react';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'outline' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  icon?: React.ReactNode;
}

export const Button: React.FC<ButtonProps> = ({
  variant = 'outline',
  size = 'md',
  loading = false,
  icon,
  children,
  className = '',
  disabled,
  ...props
}) => {
  const baseClasses =
    'apple-button inline-flex items-center justify-center font-label font-semibold rounded-full min-h-[44px] transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tangerine focus-visible:ring-offset-2 focus-visible:ring-offset-cream';

  const sizeClasses = {
    sm: 'text-[13px] px-3.5 py-1.5 gap-1.5 min-h-[44px]',
    md: 'text-[14px] md:text-[16px] px-5 py-2.5 gap-2 min-h-[44px]',
    lg: 'text-[16px] md:text-[19px] px-7 py-3 gap-2.5 min-h-[48px]',
  }[size];

  const variantClasses = {
    primary:
      'bg-tangerine text-cream hover:opacity-95 shadow-sm active:scale-[0.98]',
    outline:
      'bg-cream border border-[rgba(11,59,60,0.2)] text-deep-teal hover:bg-sand active:scale-[0.98]',
    ghost:
      'bg-transparent text-deep-teal hover:bg-sand/60 active:scale-[0.98]',
    danger:
      'bg-tangerine text-cream hover:opacity-95 shadow-sm active:scale-[0.98]',
  }[variant];

  return (
    <button
      className={`${baseClasses} ${sizeClasses} ${variantClasses} ${className}`}
      disabled={disabled || loading}
      {...props}
    >
      {loading ? (
        <svg
          className="animate-spin w-4 h-4 text-current shrink-0"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <circle
            className="opacity-25"
            cx="12"
            cy="12"
            r="10"
            stroke="currentColor"
            strokeWidth="3.5"
          />
          <path
            className="opacity-75"
            fill="currentColor"
            d="M4 12a8 8 0 018-8v8z"
          />
        </svg>
      ) : (
        icon && <span className="shrink-0">{icon}</span>
      )}
      <span>{children}</span>
    </button>
  );
};
