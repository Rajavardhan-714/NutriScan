'use client';

import React, { useState, Suspense } from 'react';
import { notFound, useSearchParams } from 'next/navigation';
import { PreviewState, PREVIEW_STATES } from './fixtures';
import { ScannerAuthSections } from './sections/ScannerAuthSections';
import { ResultsSectionsA } from './sections/ResultsSectionsA';
import { ResultsSectionsB } from './sections/ResultsSectionsB';
import { HistoryProfileSections } from './sections/HistoryProfileSections';

// Exclude from production: Return 404 unless in development
function DevGuard({ children }: { children: React.ReactNode }) {
  if (process.env.NODE_ENV !== 'development') {
    notFound();
  }
  return <>{children}</>;
}

function PreviewContent() {
  const searchParams = useSearchParams();
  const stateParam = searchParams.get('state') as PreviewState | null;
  const [selectedState, setSelectedState] = useState<PreviewState>(
    stateParam ?? 'all'
  );
  const states = PREVIEW_STATES;

  const show = (id: PreviewState) => selectedState === 'all' || selectedState === id;

  return (
    <div className="min-h-screen bg-cream text-deep-teal font-body p-4 md:p-8">
      {/* Header */}
      <header className="max-w-[1120px] mx-auto mb-8 border-b border-deep-teal/10 pb-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-[28px] md:text-[36px] font-bold text-deep-teal">
              Batch 1–3 Error & Auth States
            </h1>
          </div>
          <span className="text-[13px] bg-honey-yellow/30 text-deep-teal px-3 py-1 rounded-full font-semibold self-start">
            NODE_ENV = {process.env.NODE_ENV}
          </span>
        </div>

        {/* State Selector Tabs */}
        <nav aria-label="Preview states" className="flex flex-wrap gap-2 mt-4">
          {states.map((s) => (
            <a
              key={s.id}
              href={s.id === 'all' ? '/dev-preview' : `/dev-preview#${s.id}`}
              onClick={(e) => {
                if (selectedState !== 'all' && s.id !== 'all') {
                  setSelectedState(s.id);
                } else if (s.id === 'all') {
                  setSelectedState('all');
                }
              }}
              className={`px-3 py-1.5 rounded-full text-[13px] font-semibold transition-colors cursor-pointer ${
                selectedState === s.id
                  ? 'bg-deep-teal text-cream'
                  : 'bg-sand border border-deep-teal/10 text-deep-teal hover:bg-sand/60'
              }`}
            >
              {s.label}
            </a>
          ))}
        </nav>
      </header>

      {/* Main Preview Container */}
      <main className="max-w-[1120px] mx-auto flex flex-col gap-12">
        <ScannerAuthSections show={show} />
        <ResultsSectionsA show={show} />
        <ResultsSectionsB show={show} />
        <HistoryProfileSections show={show} />
      </main>
    </div>
  );
}

export default function DevPreviewPage() {
  return (
    <DevGuard>
      <Suspense fallback={<div className="p-8">Loading preview harness...</div>}>
        <PreviewContent />
      </Suspense>
    </DevGuard>
  );
}
