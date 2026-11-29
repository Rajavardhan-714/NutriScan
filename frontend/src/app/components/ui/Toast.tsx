'use client';

import React, { useEffect, useRef, useState } from 'react';

export interface ToastProps {
  message: string | null;
  actionText?: string;
  onAction?: () => void;
  actionDisabled?: boolean;
  onClose: () => void;
  durationMs?: number; // 6000 to 8000ms per spec
  variant?: 'deep-teal' | 'sand';
}

export const Toast: React.FC<ToastProps> = ({
  message,
  actionText,
  onAction,
  actionDisabled = false,
  onClose,
  durationMs = 7000,
  variant = 'deep-teal',
}) => {
  const [isPaused, setIsPaused] = useState(false);
  const remainingTimeRef = useRef(durationMs);
  const lastStartRef = useRef<number>(0);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    remainingTimeRef.current = durationMs;
  }, [message, durationMs]);

  useEffect(() => {
    if (!message) return;

    if (!isPaused) {
      lastStartRef.current = Date.now();
      timerRef.current = setTimeout(() => {
        onClose();
      }, remainingTimeRef.current);
    } else {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        const elapsed = Date.now() - lastStartRef.current;
        remainingTimeRef.current = Math.max(0, remainingTimeRef.current - elapsed);
      }
    }

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [message, isPaused, onClose]);

  if (!message) return null;

  const isDeepTeal = variant === 'deep-teal';

  return (
    <aside
      aria-label="Notification"
      className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 max-w-[90vw] sm:max-w-md px-4 animate-spring-in motion-reduce:animate-none"
    >
      <div
        role="status"
        aria-live="polite"
        onMouseEnter={() => setIsPaused(true)}
        onMouseLeave={() => setIsPaused(false)}
        onFocus={() => setIsPaused(true)}
        onBlur={() => setIsPaused(false)}
        tabIndex={0}
        className={
          isDeepTeal
            ? 'rounded-full bg-deep-teal text-cream px-5 py-2.5 flex items-center gap-4 border border-cream/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tangerine'
            : 'w-full bg-sand border border-[rgba(11,59,60,0.16)] rounded-inner px-4 py-3.5 flex items-center justify-between gap-3 text-deep-teal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tangerine'
        }
      >
        <span className="font-label text-[15px] font-medium leading-normal">
          {message}
        </span>

        <div className="flex items-center gap-2 shrink-0">
          {actionText && onAction && (
            <button
              type="button"
              disabled={actionDisabled}
              onClick={() => {
                onAction();
              }}
              className={
                isDeepTeal
                  ? 'apple-button min-h-[44px] px-2 font-label text-[15px] font-semibold text-cream underline underline-offset-4 cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tangerine rounded-full'
                  : 'apple-button font-label text-[13px] font-bold text-deep-teal underline underline-offset-4 hover:opacity-80 min-h-[44px] px-2.5 rounded-full cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tangerine'
              }
            >
              {actionText}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Dismiss notification"
            className={
              isDeepTeal
                ? 'apple-button min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-cream/80 hover:text-cream rounded-full cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tangerine'
                : 'apple-button min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-muted-teal hover:text-deep-teal rounded-full hover:bg-cream/60 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tangerine'
            }
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      </div>
    </aside>
  );
};
