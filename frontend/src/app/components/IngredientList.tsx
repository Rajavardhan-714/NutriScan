'use client';

import React, { useMemo, useState } from 'react';
import { ParsedItem } from '../types';
import { TierLegend } from './TierLegend';
import { IngredientRow } from './IngredientRow';

export interface IngredientListProps {
  items: ParsedItem[];
  explanations: Record<string, string>;
  expandedIndex: number | null;
  editingIndex: number | null;
  recheckingIndex: number | null;
  isMutating: boolean;
  canResetList: boolean;
  isEmptyList?: boolean;
  onToggleExpand: (originalIndex: number) => void;
  onStartEdit: (originalIndex: number) => void;
  onCancelEdit: () => void;
  onSaveEdit: (originalIndex: number, newName: string) => void;
  onRemoveItem: (originalIndex: number) => void;
  onAddUnknown: (name: string) => void;
  onResetList: () => void;
  onScanAnother: () => void;
}

export const IngredientList: React.FC<IngredientListProps> = ({
  items,
  explanations,
  expandedIndex,
  editingIndex,
  recheckingIndex,
  isMutating,
  canResetList,
  isEmptyList = false,
  onToggleExpand,
  onStartEdit,
  onCancelEdit,
  onSaveEdit,
  onRemoveItem,
  onAddUnknown,
  onResetList,
  onScanAnother,
}) => {
  const [newIngredient, setNewIngredient] = useState('');

  // Stable sort by penalty descending (highest first) while retaining originalIndex
  const sortedEntries = useMemo(() => {
    return items
      .map((item, originalIndex) => ({ item, originalIndex }))
      .sort((a, b) => b.item.penalty - a.item.penalty);
  }, [items]);

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newIngredient.trim();
    if (!trimmed || isMutating) return;
    onAddUnknown(trimmed);
    setNewIngredient('');
  };

  return (
    <section
      aria-label="Ingredient list"
      className="flex-1 min-w-0 max-w-[700px] w-full bg-sand border border-[rgba(11,59,60,0.08)] rounded-card p-5 md:p-7 flex flex-col gap-4 md:gap-5"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-3 md:gap-4">
        <h1 className="font-display text-card-title text-deep-teal">Ingredient list</h1>
        <button
          type="button"
          disabled={isMutating || !canResetList}
          onClick={onResetList}
          className="min-h-[44px] px-2 md:px-3 rounded-full font-label text-[14px] font-semibold text-deep-teal underline underline-offset-4 hover:text-muted-teal cursor-pointer disabled:opacity-40 disabled:no-underline disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tangerine"
        >
          Reset list
        </button>
      </div>

      {isEmptyList ? (
        <div className="bg-cream border border-[rgba(11,59,60,0.08)] rounded-[18px] p-6 md:p-8 flex flex-col items-center text-center gap-4">
          <p className="font-body text-[16px] md:text-[17px] font-medium text-deep-teal">
            No ingredients left. Add one or scan again.
          </p>
          <button
            type="button"
            onClick={onScanAnother}
            className="apple-button w-full sm:w-auto min-h-[48px] px-7 rounded-full bg-tangerine text-cream font-label text-[19px] leading-6 font-semibold inline-flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tangerine"
          >
            Scan another
          </button>
        </div>
      ) : (
        <>
          <p className="font-body text-[15px] leading-[1.5] text-muted-teal -mt-2">
            Removing or adding items recomputes the score. No re-scan.
          </p>

          {/* Tier Legend */}
          <TierLegend />

          {/* Sorted Ingredient Rows */}
          <ul className="flex flex-col gap-2.5">
            {sortedEntries.map(({ item, originalIndex }) => (
              <IngredientRow
                key={`${originalIndex}-${item.raw_name}`}
                item={item}
                explanation={explanations[item.canonical_name]}
                isExpanded={expandedIndex === originalIndex}
                isEditing={editingIndex === originalIndex}
                isRechecking={recheckingIndex === originalIndex}
                canRemove={true}
                isMutating={isMutating}
                onToggleExpand={() => onToggleExpand(originalIndex)}
                onStartEdit={() => onStartEdit(originalIndex)}
                onCancelEdit={onCancelEdit}
                onSaveEdit={(newName) => onSaveEdit(originalIndex, newName)}
                onRemove={() => onRemoveItem(originalIndex)}
              />
            ))}
          </ul>
        </>
      )}

      {/* Add Unknown Ingredient Form */}
      <form
        onSubmit={handleAddSubmit}
        className="pt-3 border-t border-[rgba(11,59,60,0.08)] flex flex-col gap-2"
      >
        <label htmlFor="add-unknown-input" className="font-label text-[14px] font-semibold text-deep-teal">
          Add unknown ingredient
        </label>
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            id="add-unknown-input"
            type="text"
            value={newIngredient}
            onChange={(e) => setNewIngredient(e.target.value)}
            disabled={isMutating}
            placeholder="Ingredient name"
            className="flex-1 min-w-0 min-h-[44px] h-[46px] px-4 rounded-full bg-cream border border-deep-teal text-[15px] text-deep-teal placeholder:text-muted-teal focus:border-tangerine focus:ring-2 focus:ring-tangerine focus:outline-none disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={isMutating || !newIngredient.trim()}
            className="apple-button min-h-[44px] h-[46px] px-6 rounded-full bg-deep-teal text-cream font-label text-[15px] font-semibold shrink-0 hover:bg-muted-teal cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tangerine"
          >
            Add unknown
          </button>
        </div>
      </form>

      {/* Footer Line */}
      <div className="text-center pt-1 flex flex-col gap-0.5">
        <p className="font-body text-[14px] text-muted-teal">The AI explains. It never scores.</p>
        <p className="font-body text-[13px] text-muted-teal">Not medical advice.</p>
      </div>
    </section>
  );
};
