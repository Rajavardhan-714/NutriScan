'use client';

import React, { useEffect, useRef } from 'react';

export interface DrawerSheetProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  closeLabel?: string;
  variant?: 'drawer' | 'modal';
  children: React.ReactNode;
  footer?: React.ReactNode;
  maxWidthClass?: string;
}

export const DrawerSheet: React.FC<DrawerSheetProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  closeLabel,
  variant = 'drawer',
  children,
  footer,
  maxWidthClass,
}) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  const lastActiveElementRef = useRef<HTMLElement | null>(null);

  // Focus restoration
  useEffect(() => {
    if (isOpen) {
      lastActiveElementRef.current = document.activeElement as HTMLElement | null;

      // Move focus into the dialog
      const timer = setTimeout(() => {
        const focusable = dialogRef.current?.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        );
        if (focusable && focusable.length > 0) {
          focusable[0].focus();
        } else {
          dialogRef.current?.focus();
        }
      }, 50);

      return () => clearTimeout(timer);
    } else {
      if (lastActiveElementRef.current && typeof lastActiveElementRef.current.focus === 'function') {
        lastActiveElementRef.current.focus();
      }
    }
  }, [isOpen]);

  // Focus trap & Escape key
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        return;
      }

      if (e.key === 'Tab' && dialogRef.current) {
        const focusableElements = dialogRef.current.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        );
        const focusable = Array.from(focusableElements).filter((el) => !el.hasAttribute('disabled'));
        if (focusable.length === 0) return;

        const firstElement = focusable[0];
        const lastElement = focusable[focusable.length - 1];

        if (e.shiftKey) {
          if (document.activeElement === firstElement) {
            e.preventDefault();
            lastElement.focus();
          }
        } else {
          if (document.activeElement === lastElement) {
            e.preventDefault();
            firstElement.focus();
          }
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col justify-end md:justify-center items-center bg-deep-teal/45 transition-opacity duration-200"
      onClick={onClose}
      aria-hidden="false"
    >
      {/* Mobile: Bottom Sheet (<md) | Desktop: Right Drawer or Centered Modal (md+) */}
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="drawer-sheet-title"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className={`w-full bg-sand border-[rgba(11,59,60,0.08)] flex flex-col overflow-hidden animate-spring-in motion-reduce:animate-none 
          /* Mobile styles: rounded top bottom sheet */
          max-md:rounded-t-card max-md:max-h-[90vh] max-md:border-t
          /* Desktop styles based on variant */
          ${
            variant === 'drawer'
              ? 'md:fixed md:top-0 md:right-0 md:h-full md:w-[440px] md:border-l md:shadow-2xl'
              : `md:rounded-card md:max-h-[85vh] md:border md:shadow-2xl ${
                  maxWidthClass || 'md:max-w-[420px]'
                }`
          }
        `}
      >
        {/* Mobile Grab Handle Bar */}
        <div className="md:hidden pt-3 pb-1 flex justify-center">
          <span className="h-1.5 w-12 bg-deep-teal/20 rounded-full" aria-hidden="true" />
        </div>

        {/* Header */}
        <div className={`px-6 ${variant === 'modal' ? 'pt-5 pb-2' : 'py-4 md:py-5 border-b border-[rgba(11,59,60,0.08)]'} flex items-center justify-between gap-3 shrink-0`}>
          <div className="min-w-0 flex flex-col gap-0.5">
            <h3
              id="drawer-sheet-title"
              className="font-display text-[22px] md:text-[24px] leading-8 font-bold tracking-[-0.035em] text-deep-teal"
            >
              {title}
            </h3>
            {subtitle && (
              <p className="font-body text-[14px] text-muted-teal truncate">
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={closeLabel || `Close ${title}`}
            className="apple-button w-[40px] h-[40px] rounded-full bg-cream border border-[rgba(11,59,60,0.2)] text-deep-teal inline-flex items-center justify-center hover:bg-cream/80 transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tangerine"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-6 py-5 text-deep-teal">
          {children}
        </div>

        {/* Optional Footer */}
        {footer && (
          <div className="px-6 py-4 border-t border-[rgba(11,59,60,0.08)] bg-sand/80 shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
};
