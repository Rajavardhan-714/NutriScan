import React from 'react';
import Link from 'next/link';
import { SiteFooter } from './SiteFooter';

export function InfoPageShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen flex flex-col bg-cream text-deep-teal font-body">
      <header className="w-full border-b border-[rgba(11,59,60,0.08)] bg-cream">
        <div className="max-w-[720px] mx-auto px-4 md:px-6 min-h-[64px] flex items-center justify-between gap-3">
          <Link
            href="/"
            className="min-h-[44px] inline-flex items-center gap-2 rounded-full px-1 text-deep-teal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tangerine"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="w-6 h-6 text-deep-teal shrink-0"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2" />
              <rect x="8" y="8" width="8" height="8" rx="1.5" />
            </svg>
            <span className="font-display text-[20px] font-bold tracking-[-0.02em] text-deep-teal">
              NutriScan
            </span>
          </Link>

          <Link
            href="/"
            className="apple-button min-h-[44px] px-4 rounded-full bg-cream border border-[rgba(11,59,60,0.2)] text-deep-teal font-label text-[14px] font-semibold inline-flex items-center gap-1.5 hover:bg-sand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tangerine shrink-0"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="w-4 h-4 shrink-0"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M19 12H5M12 19l-7-7 7-7" />
            </svg>
            <span>Back to scanner</span>
          </Link>
        </div>
      </header>

      <main className="flex-1 w-full max-w-[720px] mx-auto px-4 md:px-6 py-8 md:py-12 flex flex-col gap-8 motion-safe:animate-spring-in">
        {children}
      </main>

      <SiteFooter />
    </div>
  );
}
