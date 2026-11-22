'use client';

import React from 'react';

export interface SkeletonProps {
  variant?: 'card' | 'row' | 'gauge' | 'pill' | 'text';
  count?: number;
  className?: string;
}

export const Skeleton: React.FC<SkeletonProps> = ({
  variant = 'row',
  count = 1,
  className = '',
}) => {
  const shimmerBase =
    'animate-pulse bg-sand/60 border border-[rgba(11,59,60,0.06)] motion-reduce:animate-none';

  const renderSingle = (key: number) => {
    switch (variant) {
      case 'card':
        return (
          <div
            key={key}
            className={`w-full min-h-[160px] rounded-card p-6 flex flex-col gap-4 ${shimmerBase} ${className}`}
          >
            <div className="h-6 w-1/3 bg-muted-teal/10 rounded-full" />
            <div className="h-4 w-2/3 bg-muted-teal/10 rounded-full" />
            <div className="h-10 w-full bg-muted-teal/10 rounded-inner mt-auto" />
          </div>
        );
      case 'row':
        return (
          <div
            key={key}
            className={`w-full min-h-[56px] rounded-row px-4 py-3 flex items-center justify-between gap-4 ${shimmerBase} ${className}`}
          >
            <div className="flex items-center gap-3 flex-1">
              <div className="w-2.5 h-2.5 rounded-full bg-muted-teal/10 shrink-0" />
              <div className="h-4 w-1/2 bg-muted-teal/10 rounded-full" />
            </div>
            <div className="h-6 w-16 bg-muted-teal/10 rounded-full shrink-0" />
          </div>
        );
      case 'gauge':
        return (
          <div
            key={key}
            className={`w-full max-w-[280px] aspect-[2/1] mx-auto rounded-t-full flex items-end justify-center p-6 ${shimmerBase} ${className}`}
          >
            <div className="h-12 w-20 bg-muted-teal/10 rounded-inner" />
          </div>
        );
      case 'pill':
        return (
          <div
            key={key}
            className={`h-[44px] w-28 rounded-full ${shimmerBase} ${className}`}
          />
        );
      case 'text':
      default:
        return (
          <div
            key={key}
            className={`h-4 w-full rounded-full bg-muted-teal/10 ${shimmerBase} ${className}`}
          />
        );
    }
  };

  return (
    <>
      {Array.from({ length: count }).map((_, idx) => renderSingle(idx))}
    </>
  );
};
