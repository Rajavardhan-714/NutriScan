'use client';

import React, { useEffect, useRef } from 'react';
import Link from 'next/link';
import { User } from '@supabase/supabase-js';

export interface HeaderProps {
  user: User | null;
  onOpenHistory: () => void;
  onOpenProfile: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  user,
  onOpenHistory,
  onOpenProfile,
  onSignIn,
  onSignOut,
}) => {
  const headerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const el = headerRef.current;
    if (!el) return;

    const updateHeight = () => {
      document.documentElement.style.setProperty('--app-header-height', `${el.offsetHeight}px`);
    };
    updateHeight();

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(updateHeight);
      ro.observe(el);
      return () => ro.disconnect();
    }
  }, []);

  return (
    <header ref={headerRef} className="bg-cream border-b border-[rgba(11,59,60,0.08)] sticky top-0 z-30">
      <div className="max-w-[1120px] mx-auto px-4 md:px-8 h-[72px] flex items-center justify-between gap-3">
        {/* Brand Logo */}
        <Link
          href="/"
          className="inline-flex items-center gap-2.5 min-h-[44px] rounded-full px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tangerine shrink-0"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="w-6 h-6 text-deep-teal"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2" />
            <rect x="8" y="8" width="8" height="8" rx="1.5" />
          </svg>
          <span className="font-display text-[20px] font-bold tracking-[-0.035em] text-deep-teal">
            NutriScan
          </span>
        </Link>

        {/* Right Nav Actions */}
        <div className="flex items-center gap-1.5 md:gap-2 min-w-0">
          {/* History Icon Button */}
          <button
            type="button"
            onClick={onOpenHistory}
            aria-label="Scan history"
            className="apple-button w-[44px] h-[44px] rounded-full bg-cream border border-[rgba(11,59,60,0.2)] text-deep-teal inline-flex items-center justify-center hover:bg-sand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tangerine shrink-0 cursor-pointer"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="w-5 h-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
              <path d="M3 3v5h5" />
              <path d="M12 7v5l3 2" />
            </svg>
          </button>

          {/* Profile Icon Button */}
          <button
            type="button"
            onClick={onOpenProfile}
            aria-label="Dietary Profile"
            className="apple-button w-[44px] h-[44px] rounded-full bg-cream border border-[rgba(11,59,60,0.2)] text-deep-teal inline-flex items-center justify-center hover:bg-sand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tangerine shrink-0 cursor-pointer"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="w-5 h-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="12" cy="8" r="4" />
              <path d="M5 20a7 7 0 0 1 14 0" />
            </svg>
          </button>

          {user ? (
            <>
              {/* User Email Pill */}
              <span
                className="min-h-[44px] min-w-0 max-w-[84px] sm:max-w-[180px] px-2.5 md:px-4 rounded-full bg-cream border border-[rgba(11,59,60,0.2)] inline-flex items-center"
                title={user.email || 'Signed in'}
              >
                <span className="font-label text-[13px] md:text-[14px] font-medium text-deep-teal truncate">
                  {user.email}
                </span>
              </span>

              {/* Sign Out Outline Pill Button */}
              <button
                type="button"
                onClick={onSignOut}
                className="apple-button min-h-[44px] px-3 md:px-4 rounded-full bg-cream border border-[rgba(11,59,60,0.2)] text-deep-teal font-label text-[13px] md:text-[14px] font-semibold inline-flex items-center justify-center hover:bg-sand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tangerine shrink-0 whitespace-nowrap cursor-pointer"
              >
                Sign Out
              </button>
            </>
          ) : (
            /* Sign In Tangerine Pill Button */
            <button
              type="button"
              onClick={onSignIn}
              className="apple-button min-h-[44px] px-5 rounded-full bg-tangerine text-cream font-label text-[15px] md:text-[16px] font-semibold inline-flex items-center justify-center hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tangerine focus-visible:ring-offset-2 focus-visible:ring-offset-cream shrink-0 whitespace-nowrap cursor-pointer shadow-sm"
            >
              Sign In
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
