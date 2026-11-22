'use client';

import React, { useEffect, useRef, useState } from 'react';

export interface ToastProps {
  message: string | null;
  actionText?: string;
  onAction?: () => void;
  onClose: () => void;
  durationMs?: number; // 6000 to 8000ms per spec
}

export const Toast: React.FC<ToastProps> = ({
  message,
  actionText,
  onAction,
  onClose,
  durationMs = 7000,
}) => {
  const [isPaused, setIsPaused] = useState(false);
  const remainingTimeRef = useRef(durationMs);
  const lastStartRef = useRef(Date.now());
  const timerRef = useRef<NodeJS.Timeout | null>(null);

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

  return (
    <aside
      aria-label="Notification"
      className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 max-w-[90vw] sm:max-w-md w-full px-4 animate-spring-in motion-reduce:animate-none"
    >
      <div
        role="status"
        aria-live="polite"
        onMouseEnter={() => setIsPaused(true)}
        onMouseLeave={() => setIsPaused(false)}
        onFocus={() => setIsPaused(true)}
        onBlur={() => setIsPaused(false)}
        tabIndex={0}
        className="w-full bg-sand border border-[rgba(11,59,60,0.16)] shadow-lg rounded-inner px-4 py-3.5 flex items-center justify-between gap-3 text-deep-teal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tangerine"
      >
        <span className="font-body text-[13px] md:text-[14px] font-medium leading-normal flex-1">
          {message}
        </span>

        <div className="flex items-center gap-2 shrink-0">
          {actionText && onAction && (
            <button
              type="button"
              onClick={() => {
                onAction();
                onClose();
              }}
              className="apple-button font-label text-[13px] font-bold text-tangerine hover:opacity-90 min-h-[36px] px-2.5 rounded-full cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tangerine"
            >
              {actionText}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Dismiss notification"
            className="apple-button text-muted-teal hover:text-deep-teal p-1.5 rounded-full hover:bg-cream/60 transition-colors cursor-pointer"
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
