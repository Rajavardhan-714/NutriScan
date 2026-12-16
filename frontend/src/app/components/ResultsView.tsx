'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ScanResult } from '../types';
import { ScorePanel } from './ScorePanel';
import { IngredientList } from './IngredientList';
import { AllergySelector } from './AllergySelector';
import { AvoidListSelector } from './AvoidListSelector';
import { Toast } from './ui/Toast';

export interface ResultsViewProps {
  result: ScanResult | null;
  explanations: Record<string, string>;
  isLoading?: boolean;
  isLiveScan?: boolean;
  createdAt?: string | null;
  profileChangedSinceScan?: boolean;
  initialIngredients?: string[];
  selectedAllergies?: string[];
  onAllergiesChange?: (allergies: string[]) => Promise<boolean> | void;
  isRescoringAllergies?: boolean;
  selectedAvoids?: string[];
  avoidStrict?: boolean;
  onAvoidsChange?: (avoidIngredients: string[], strict: boolean) => Promise<boolean> | void;
  isRescoringAvoids?: boolean;
  onPatchIngredients: (ingredients: string[]) => Promise<boolean>;
  onUndo: () => Promise<boolean>;
  onScanAnother: () => void;
}

const MINI_RING_RADIUS = 10.5;
const MINI_RING_CIRCUMFERENCE = 2 * Math.PI * MINI_RING_RADIUS; // ~65.97

function formatScannedDate(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

export const ResultsView: React.FC<ResultsViewProps> = ({
  result,
  explanations,
  isLoading = false,
  isLiveScan = false,
  createdAt = null,
  profileChangedSinceScan = false,
  initialIngredients = [],
  selectedAllergies = [],
  onAllergiesChange,
  isRescoringAllergies = false,
  selectedAvoids = [],
  avoidStrict = false,
  onAvoidsChange,
  isRescoringAvoids = false,
  onPatchIngredients,
  onUndo,
  onScanAnother,
}) => {
  const [expandedIndex, setExpandedIndex] = useState<number | null>(null);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [recheckingIndex, setRecheckingIndex] = useState<number | null>(null);
  const [isMutating, setIsMutating] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [profileBannerDismissed, setProfileBannerDismissed] = useState(false);

  // Local empty-list state & undo guard
  const [isEmptyList, setIsEmptyList] = useState(false);
  const lastNonEmptyResultRef = useRef<ScanResult | null>(null);
  const canRestoreLocalEmptyRef = useRef(false);

  // Sticky mobile score chip visibility via IntersectionObserver on gaugeRef
  const gaugeRef = useRef<HTMLDivElement | null>(null);
  const [isGaugeVisible, setIsGaugeVisible] = useState(true);

  useEffect(() => {
    const el = gaugeRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          setIsGaugeVisible(entry.isIntersecting);
        }
      },
      { threshold: 0.1 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [result, isEmptyList, isLoading]);

  const handleToggleExpand = useCallback((idx: number) => {
    setExpandedIndex((prev) => (prev === idx ? null : idx));
  }, []);

  const handleStartEdit = useCallback(
    (idx: number) => {
      if (isMutating) return;
      setEditingIndex(idx);
      setExpandedIndex(null);
    },
    [isMutating]
  );

  const handleCancelEdit = useCallback(() => {
    setEditingIndex(null);
  }, []);

  const handleSaveEdit = useCallback(
    async (originalIndex: number, newName: string) => {
      if (!result || isMutating) return;
      const trimmed = newName.trim();
      if (!trimmed) return;

      const updatedNames = result.items.map((item, idx) =>
        idx === originalIndex ? trimmed : item.raw_name
      );

      setIsMutating(true);
      setEditingIndex(null);
      setRecheckingIndex(originalIndex);
      try {
        const ok = await onPatchIngredients(updatedNames);
        if (ok) {
          canRestoreLocalEmptyRef.current = false;
          lastNonEmptyResultRef.current = null;
          setIsEmptyList(false);
          setToastMessage('Updated.');
        }
      } finally {
        setRecheckingIndex(null);
        setIsMutating(false);
      }
    },
    [result, isMutating, onPatchIngredients]
  );

  const handleRemoveItem = useCallback(
    async (originalIndex: number) => {
      if (!result || isMutating || isEmptyList) return;

      // Empty list (Screens 34, 35): removing the last ingredient is LOCAL (never send empty PATCH)
      if (result.items.length === 1) {
        lastNonEmptyResultRef.current = result;
        canRestoreLocalEmptyRef.current = true;
        setIsEmptyList(true);
        setExpandedIndex(null);
        setEditingIndex(null);
        setToastMessage('Updated.');
        return;
      }

      const updatedNames = result.items
        .filter((_, idx) => idx !== originalIndex)
        .map((item) => item.raw_name);
      if (updatedNames.length === 0) return;

      setIsMutating(true);
      setExpandedIndex(null);
      setEditingIndex(null);
      try {
        const ok = await onPatchIngredients(updatedNames);
        if (ok) {
          canRestoreLocalEmptyRef.current = false;
          lastNonEmptyResultRef.current = null;
          setToastMessage('Updated.');
        }
      } finally {
        setIsMutating(false);
      }
    },
    [result, isMutating, isEmptyList, onPatchIngredients]
  );

  const handleAddUnknown = useCallback(
    async (name: string) => {
      if (!result || isMutating) return;
      const trimmed = name.trim();
      if (!trimmed) return;

      // When empty locally, send PATCH with exactly that one name
      const updatedNames = isEmptyList
        ? [trimmed]
        : [...result.items.map((item) => item.raw_name), trimmed];

      setIsMutating(true);
      setRecheckingIndex(isEmptyList ? 0 : result.items.length);
      try {
        const ok = await onPatchIngredients(updatedNames);
        if (ok) {
          canRestoreLocalEmptyRef.current = false;
          lastNonEmptyResultRef.current = null;
          setIsEmptyList(false);
          setToastMessage('Updated.');
        }
      } finally {
        setRecheckingIndex(null);
        setIsMutating(false);
      }
    },
    [result, isMutating, isEmptyList, onPatchIngredients]
  );

  const handleResetList = useCallback(async () => {
    if (!result || isMutating || initialIngredients.length === 0) return;
    setIsMutating(true);
    setExpandedIndex(null);
    setEditingIndex(null);
    try {
      const ok = await onPatchIngredients(initialIngredients);
      if (ok) {
        canRestoreLocalEmptyRef.current = false;
        lastNonEmptyResultRef.current = null;
        setIsEmptyList(false);
        setToastMessage('Updated.');
      }
    } finally {
      setIsMutating(false);
    }
  }, [result, isMutating, initialIngredients, onPatchIngredients]);

  const handleUndo = useCallback(async () => {
    if (isMutating) return;

    // Local restore ONLY while no server request has completed since emptying
    if (isEmptyList && canRestoreLocalEmptyRef.current && lastNonEmptyResultRef.current) {
      canRestoreLocalEmptyRef.current = false;
      lastNonEmptyResultRef.current = null;
      setIsEmptyList(false);
      setToastMessage(null);
      return;
    }

    setIsMutating(true);
    try {
      const ok = await onUndo();
      if (ok) {
        canRestoreLocalEmptyRef.current = false;
        lastNonEmptyResultRef.current = null;
        setIsEmptyList(false);
        setToastMessage(null);
      }
    } finally {
      setIsMutating(false);
    }
  }, [isMutating, isEmptyList, onUndo]);

  // Loading Skeleton (Screen 24: results_loading_skeleton)
  if (isLoading || !result) {
    return (
      <div className="w-full flex flex-col gap-6" aria-busy="true">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={onScanAnother}
            className="min-h-[44px] inline-flex items-center gap-2 font-label text-[15px] font-semibold text-deep-teal hover:text-tangerine cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tangerine rounded-full px-2 -ml-2"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="w-4 h-4"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.6}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M19 12H5m0 0 6 6m-6-6 6-6" />
            </svg>
            <span>Scan another</span>
          </button>
          <div className="h-4 w-32 rounded-full bg-sand animate-pulse motion-reduce:animate-none" />
        </div>

        <div className="flex flex-col lg:flex-row gap-6 items-start">
          <aside className="w-full lg:w-[390px] shrink-0 bg-sand border border-[rgba(11,59,60,0.08)] rounded-card p-6 md:p-7 flex flex-col gap-5">
            <div className="h-3.5 w-24 rounded-full bg-cream animate-pulse motion-reduce:animate-none" />
            <div className="flex flex-col items-center gap-4">
              <div className="w-[240px] h-[130px] rounded-t-full bg-cream animate-pulse motion-reduce:animate-none" />
              <div className="flex flex-wrap justify-center gap-2">
                <div className="h-8 w-28 rounded-full bg-cream animate-pulse motion-reduce:animate-none" />
                <div className="h-8 w-44 rounded-full bg-cream animate-pulse motion-reduce:animate-none" />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div className="h-9 rounded-full bg-cream animate-pulse motion-reduce:animate-none" />
              <div className="h-9 rounded-full bg-cream animate-pulse motion-reduce:animate-none" />
              <div className="h-9 rounded-full bg-cream animate-pulse motion-reduce:animate-none" />
            </div>
            <div className="h-12 w-full rounded-full bg-cream animate-pulse motion-reduce:animate-none" />
          </aside>

          <section className="flex-1 min-w-0 max-w-[700px] w-full bg-sand border border-[rgba(11,59,60,0.08)] rounded-card p-6 md:p-7 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <div className="h-6 w-36 rounded-full bg-cream animate-pulse motion-reduce:animate-none" />
              <div className="h-5 w-20 rounded-full bg-cream animate-pulse motion-reduce:animate-none" />
            </div>
            <div className="h-4 max-w-full w-72 rounded-full bg-cream animate-pulse motion-reduce:animate-none" />
            <div className="flex flex-col gap-2.5 pt-2">
              <div className="h-[72px] w-full rounded-[18px] bg-cream animate-pulse motion-reduce:animate-none" />
              <div className="h-[72px] w-full rounded-[18px] bg-cream animate-pulse motion-reduce:animate-none" />
              <div className="h-[72px] w-full rounded-[18px] bg-cream animate-pulse motion-reduce:animate-none" />
              <div className="h-[72px] w-full rounded-[18px] bg-cream animate-pulse motion-reduce:animate-none" />
              <div className="h-[72px] w-full rounded-[18px] bg-cream animate-pulse motion-reduce:animate-none" />
            </div>
          </section>
        </div>
      </div>
    );
  }

  const currentNames = isEmptyList ? [] : result.items.map((item) => item.raw_name);
  const canResetList =
    initialIngredients.length > 0 &&
    (isEmptyList ||
      initialIngredients.length !== currentNames.length ||
      initialIngredients.some((name, idx) => name !== currentNames[idx]));

  const formattedReopenedDate = !isLiveScan ? formatScannedDate(createdAt) : null;

  // Sticky mobile chip summary text
  const clampedScore = Math.max(0, Math.min(100, result.score));
  const miniDashOffset = MINI_RING_CIRCUMFERENCE * (1 - clampedScore / 100);
  let stickySummaryText = '';
  if (result.scoring_version !== 'v2' && result.cap_applied) {
    stickySummaryText = 'Capped at 40';
  } else if (typeof result.penalty_total === 'number' && result.penalty_total > 100 && result.score === 0) {
    stickySummaryText = `100 − ${result.penalty_total} → 0`;
  } else if (typeof result.penalty_total === 'number' && 100 - result.penalty_total === result.score) {
    stickySummaryText = `100 − ${result.penalty_total} = ${result.score}`;
  }

  return (
    <div className="w-full flex flex-col gap-5 md:gap-6 pb-20">
      {/* Compact Sticky Mobile Score Chip (Screen 26) — hidden on lg+, aria-hidden="true" */}
      {!isGaugeVisible && !isEmptyList && (
        <div
          aria-hidden="true"
          className="sticky top-[var(--app-header-height,72px)] z-20 lg:hidden -mx-4 px-4 py-2 pt-[max(0.5rem,env(safe-area-inset-top))] bg-cream border-y border-[rgba(11,59,60,0.08)] flex items-center justify-between motion-reduce:transition-none"
        >
          <div className="inline-flex items-center gap-2.5">
            <svg viewBox="0 0 28 28" className="w-7 h-7" aria-hidden="true">
              <circle
                cx="14"
                cy="14"
                r={MINI_RING_RADIUS}
                fill="none"
                stroke="var(--color-deep-teal)"
                strokeOpacity={0.2}
                strokeWidth={3.5}
              />
              {clampedScore > 0 && (
                <circle
                  cx="14"
                  cy="14"
                  r={MINI_RING_RADIUS}
                  fill="none"
                  stroke="var(--color-honey-yellow)"
                  strokeWidth={3.5}
                  strokeLinecap="round"
                  strokeDasharray={MINI_RING_CIRCUMFERENCE.toFixed(2)}
                  strokeDashoffset={miniDashOffset.toFixed(2)}
                  transform="rotate(-90 14 14)"
                />
              )}
            </svg>
            <span className="font-display text-[18px] font-bold text-deep-teal tabular-nums">
              {clampedScore}
            </span>
            <span className="font-body text-[13px] text-muted-teal">Safety Score</span>
          </div>
          {stickySummaryText && (
            <span className="font-body text-[12px] text-muted-teal tabular-nums">
              {stickySummaryText}
            </span>
          )}
        </div>
      )}

      {/* Back Link & Live/Reopened Metadata Line */}
      <div className="flex flex-wrap items-center justify-between gap-2 md:gap-3">
        <button
          type="button"
          onClick={onScanAnother}
          className="min-h-[44px] inline-flex items-center gap-2 font-label text-[15px] font-semibold text-deep-teal hover:text-tangerine cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tangerine rounded-full px-2 -ml-2"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="w-4 h-4"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.6}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M19 12H5m0 0 6 6m-6-6 6-6" />
          </svg>
          <span>Scan another</span>
        </button>
        {isLiveScan && (
          <p className="font-body text-[14px] text-muted-teal">Label scan · just now</p>
        )}
        {!isLiveScan && formattedReopenedDate && (
          <p
            suppressHydrationWarning
            className="font-body text-[13px] md:text-[14px] text-muted-teal tabular-nums"
          >
            Scanned {formattedReopenedDate}
          </p>
        )}
      </div>

      {/* Profile-Changed Banner (Screens 39, 40) — Dismiss only, truthful wording */}
      {profileChangedSinceScan && !profileBannerDismissed && (
        <div
          role="status"
          className="bg-cream border border-[rgba(11,59,60,0.2)] rounded-[18px] md:rounded-[20px] p-4 md:px-5 md:py-3.5 flex flex-wrap items-center justify-between gap-3 md:gap-4"
        >
          <p className="font-body text-[15px] font-semibold text-deep-teal">
            Your dietary profile changed after this scan. This score uses the profile from when you scanned.
          </p>
          <button
            type="button"
            onClick={() => setProfileBannerDismissed(true)}
            className="apple-button min-h-[44px] px-4 rounded-full bg-cream border border-[rgba(11,59,60,0.2)] text-deep-teal font-label text-[15px] font-semibold inline-flex items-center justify-center hover:bg-sand cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tangerine"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Two-Column Layout: Sticky Score Panel (390px) + Fluid Ingredient List */}
      <div className="flex flex-col lg:flex-row gap-5 md:gap-6 items-start">
        <aside
          aria-label="Safety Score"
          className="w-full lg:w-[390px] shrink-0 lg:sticky lg:top-[96px] flex flex-col gap-5"
        >
          <ScorePanel
            result={result}
            productSummary={explanations['__product_summary__'] ?? null}
            isEmptyList={isEmptyList}
            avoidStrict={avoidStrict}
            gaugeRef={gaugeRef}
            onScanAnother={onScanAnother}
          />
          {onAllergiesChange && (
            <AllergySelector
              selectedAllergies={selectedAllergies}
              onChange={(allergies) => {
                void onAllergiesChange(allergies);
              }}
              disabled={isRescoringAllergies || isMutating}
              title="Check for allergies"
              subtitle="Toggle allergens to recalculate this score."
              compact
            />
          )}
          {onAvoidsChange && (
            <AvoidListSelector
              selectedAvoids={selectedAvoids}
              strict={avoidStrict}
              onAvoidsChange={(nextAvoids) => {
                void onAvoidsChange(nextAvoids, avoidStrict);
              }}
              onStrictChange={(nextStrict) => {
                void onAvoidsChange(selectedAvoids, nextStrict);
              }}
              disabled={isRescoringAvoids || isMutating}
              title="My Avoids"
              subtitle="Toggle avoid-list items to recalculate this score."
              compact
            />
          )}
        </aside>

        <IngredientList
          items={result.items}
          explanations={explanations}
          expandedIndex={expandedIndex}
          editingIndex={editingIndex}
          recheckingIndex={recheckingIndex}
          isMutating={isMutating}
          canResetList={canResetList}
          isEmptyList={isEmptyList}
          onToggleExpand={handleToggleExpand}
          onStartEdit={handleStartEdit}
          onCancelEdit={handleCancelEdit}
          onSaveEdit={handleSaveEdit}
          onRemoveItem={handleRemoveItem}
          onAddUnknown={handleAddUnknown}
          onResetList={handleResetList}
          onScanAnother={onScanAnother}
        />
      </div>

      {/* Edit & Undo Toast */}
      <Toast
        message={toastMessage}
        actionText="Undo"
        onAction={handleUndo}
        actionDisabled={isMutating}
        onClose={() => setToastMessage(null)}
        durationMs={7000}
        variant="deep-teal"
      />
    </div>
  );
};
