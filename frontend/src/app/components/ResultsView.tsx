'use client';

import React, { useCallback, useState } from 'react';
import { ScanResult } from '../types';
import { ScorePanel } from './ScorePanel';
import { IngredientList } from './IngredientList';
import { Toast } from './ui/Toast';

export interface ResultsViewProps {
  result: ScanResult | null;
  explanations: Record<string, string>;
  isLoading?: boolean;
  isLiveScan?: boolean;
  initialIngredients?: string[];
  onPatchIngredients: (ingredients: string[]) => Promise<boolean>;
  onUndo: () => Promise<boolean>;
  onScanAnother: () => void;
}

export const ResultsView: React.FC<ResultsViewProps> = ({
  result,
  explanations,
  isLoading = false,
  isLiveScan = false,
  initialIngredients = [],
  onPatchIngredients,
  onUndo,
  onScanAnother,
}) => {
  const [expandedIndex, setExpandedIndex] = useState<number | null>(null);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [recheckingIndex, setRecheckingIndex] = useState<number | null>(null);
  const [isMutating, setIsMutating] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const handleToggleExpand = useCallback((idx: number) => {
    setExpandedIndex((prev) => (prev === idx ? null : idx));
  }, []);

  const handleStartEdit = useCallback((idx: number) => {
    if (isMutating) return;
    setEditingIndex(idx);
    setExpandedIndex(null);
  }, [isMutating]);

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
      if (!result || isMutating) return;
      // Never send PATCH that would leave zero ingredients
      if (result.items.length <= 1) return;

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
          setToastMessage('Updated.');
        }
      } finally {
        setIsMutating(false);
      }
    },
    [result, isMutating, onPatchIngredients]
  );

  const handleAddUnknown = useCallback(
    async (name: string) => {
      if (!result || isMutating) return;
      const trimmed = name.trim();
      if (!trimmed) return;

      const updatedNames = [...result.items.map((item) => item.raw_name), trimmed];
      setIsMutating(true);
      setRecheckingIndex(result.items.length);
      try {
        const ok = await onPatchIngredients(updatedNames);
        if (ok) {
          setToastMessage('Updated.');
        }
      } finally {
        setRecheckingIndex(null);
        setIsMutating(false);
      }
    },
    [result, isMutating, onPatchIngredients]
  );

  const handleResetList = useCallback(async () => {
    if (!result || isMutating || initialIngredients.length === 0) return;
    setIsMutating(true);
    setExpandedIndex(null);
    setEditingIndex(null);
    try {
      const ok = await onPatchIngredients(initialIngredients);
      if (ok) {
        setToastMessage('Updated.');
      }
    } finally {
      setIsMutating(false);
    }
  }, [result, isMutating, initialIngredients, onPatchIngredients]);

  const handleUndo = useCallback(async () => {
    if (isMutating) return;
    setIsMutating(true);
    try {
      const ok = await onUndo();
      if (ok) {
        setToastMessage(null);
      }
    } finally {
      setIsMutating(false);
    }
  }, [isMutating, onUndo]);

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
          {/* Left Skeleton Panel */}
          <aside className="w-full lg:w-[390px] shrink-0 bg-sand border border-[rgba(11,59,60,0.08)] rounded-card p-6 md:p-7 flex flex-col gap-5">
            <div className="h-3.5 w-24 rounded-full bg-cream animate-pulse motion-reduce:animate-none" />
            <div className="flex flex-col items-center gap-4">
              <div className="w-[240px] h-[130px] rounded-t-full bg-cream animate-pulse motion-reduce:animate-none" />
              <div className="flex gap-2">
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

          {/* Right Skeleton Panel */}
          <section className="flex-1 min-w-0 max-w-[700px] w-full bg-sand border border-[rgba(11,59,60,0.08)] rounded-card p-6 md:p-7 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <div className="h-6 w-36 rounded-full bg-cream animate-pulse motion-reduce:animate-none" />
              <div className="h-5 w-20 rounded-full bg-cream animate-pulse motion-reduce:animate-none" />
            </div>
            <div className="h-4 w-72 rounded-full bg-cream animate-pulse motion-reduce:animate-none" />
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

  const currentNames = result.items.map((item) => item.raw_name);
  const canResetList =
    initialIngredients.length > 0 &&
    (initialIngredients.length !== currentNames.length ||
      initialIngredients.some((name, idx) => name !== currentNames[idx]));

  return (
    <div className="w-full flex flex-col gap-5 md:gap-6 pb-20">
      {/* Back Link & Conditional Live Scan Metadata Line */}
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
      </div>

      {/* Two-Column Layout: Sticky Score Panel (390px) + Fluid Ingredient List */}
      <div className="flex flex-col lg:flex-row gap-5 md:gap-6 items-start">
        <aside
          aria-label="Safety Score"
          className="w-full lg:w-[390px] shrink-0 lg:sticky lg:top-[96px]"
        >
          <ScorePanel result={result} onScanAnother={onScanAnother} />
        </aside>

        <IngredientList
          items={result.items}
          explanations={explanations}
          expandedIndex={expandedIndex}
          editingIndex={editingIndex}
          recheckingIndex={recheckingIndex}
          isMutating={isMutating}
          canResetList={canResetList}
          onToggleExpand={handleToggleExpand}
          onStartEdit={handleStartEdit}
          onCancelEdit={handleCancelEdit}
          onSaveEdit={handleSaveEdit}
          onRemoveItem={handleRemoveItem}
          onAddUnknown={handleAddUnknown}
          onResetList={handleResetList}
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
