'use client';

import React from 'react';

export type SeverityLevel = 'low' | 'moderate' | 'high' | 'unreviewed' | 'unknown';

export interface ChipProps {
  label: string;
  variant?: 'severity' | 'allergy' | 'numeric' | 'status';
  severity?: SeverityLevel;
  active?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  className?: string;
}

export const Chip: React.FC<ChipProps> = ({
  label,
  variant = 'status',
  severity,
  active = false,
  disabled = false,
  onClick,
  className = '',
}) => {
  // Dot indicator helper ensuring status is never conveyed by color alone
  const renderDot = () => {
    switch (severity) {
      case 'low':
        return <span className="w-2 h-2 rounded-full bg-leaf shrink-0" aria-hidden="true" />;
      case 'moderate':
        return <span className="w-2 h-2 rounded-full bg-honey-yellow shrink-0" aria-hidden="true" />;
      case 'high':
        return <span className="w-2 h-2 rounded-full bg-tangerine shrink-0" aria-hidden="true" />;
      case 'unreviewed':
        return (
          <span
            className="w-2 h-2 rounded-full border border-muted-teal bg-transparent shrink-0"
            aria-hidden="true"
          />
        );
      case 'unknown':
        return (
          <span
            className="w-2 h-2 rounded-full border border-dashed border-muted-teal bg-transparent shrink-0"
            aria-hidden="true"
          />
        );
      default:
        return null;
    }
  };

  if (variant === 'allergy') {
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-pressed={active}
        className={`apple-button min-h-[44px] px-4 rounded-full font-label text-[14px] font-semibold border transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-70 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tangerine ${
          active
            ? 'bg-deep-teal border-deep-teal text-cream ring-2 ring-inset ring-tangerine'
            : 'bg-cream border-[rgba(11,59,60,0.2)] text-deep-teal hover:bg-sand'
        } ${className}`}
      >
        {active && (
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="w-4 h-4 shrink-0"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M20 6 9 17l-5-5" />
          </svg>
        )}
        <span>{label}</span>
      </button>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-label text-[12px] md:text-[13px] font-medium tabular-nums bg-sand border border-[rgba(11,59,60,0.08)] text-deep-teal ${className}`}
    >
      {renderDot()}
      <span>{label}</span>
    </span>
  );
};
