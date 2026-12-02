'use client';

import React from 'react';

export interface TierLegendProps {
  compact?: boolean;
}

const LEGEND_ITEMS = [
  {
    label: 'Harmless, 0',
    dotClass: 'bg-leaf/40 border-[1.6px] border-leaf',
  },
  {
    label: 'Low, 2',
    dotClass: 'bg-leaf',
  },
  {
    label: 'Moderate, 8',
    dotClass: 'bg-honey-yellow',
  },
  {
    label: 'High, 20',
    dotClass: 'bg-tangerine',
  },
  {
    label: 'Unreviewed, 0',
    dotClass: 'border-[1.6px] border-muted-teal bg-transparent',
  },
  {
    label: 'Unknown, 0',
    dotClass: 'border-[1.6px] border-dashed border-muted-teal bg-transparent',
  },
] as const;

export const TierLegend: React.FC<TierLegendProps> = ({ compact = false }) => {
  return (
    <ul
      aria-label="Tier legend"
      className={`flex flex-wrap items-center py-2 border-y border-[rgba(11,59,60,0.08)] ${
        compact ? 'gap-x-3.5 gap-y-2' : 'gap-x-4 gap-y-2'
      }`}
    >
      {LEGEND_ITEMS.map((entry) => (
        <li
          key={entry.label}
          className={`inline-flex items-center font-label font-medium text-deep-teal ${
            compact ? 'gap-1.5 text-[12px]' : 'gap-2 text-[13px]'
          }`}
        >
          <span
            aria-hidden="true"
            className={`rounded-full shrink-0 ${compact ? 'w-2.5 h-2.5' : 'w-3 h-3'} ${entry.dotClass}`}
          />
          <span>{entry.label}</span>
        </li>
      ))}
    </ul>
  );
};
