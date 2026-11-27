'use client';

import React, { useEffect, useState } from 'react';
import { ParsedItem, SeverityTier } from '../types';

export interface IngredientRowProps {
  item: ParsedItem;
  explanation?: string;
  isExpanded: boolean;
  isEditing: boolean;
  isRechecking: boolean;
  canRemove: boolean;
  isMutating: boolean;
  onToggleExpand: () => void;
  onStartEdit: () => void;
  onCancelEdit: () => void;
  onSaveEdit: (newName: string) => void;
  onRemove: () => void;
}

const TIER_BASE_PENALTY: Record<SeverityTier, number> = {
  Low: 2,
  Moderate: 8,
  High: 20,
  Unreviewed: 0,
  'Not in database': 0,
};

function getTierDisplay(tier: SeverityTier): {
  label: string;
  dotClass: string;
  subtitle?: string;
} {
  switch (tier) {
    case 'High':
      return { label: 'High', dotClass: 'bg-tangerine' };
    case 'Moderate':
      return { label: 'Moderate', dotClass: 'bg-honey-yellow' };
    case 'Low':
      return { label: 'Low', dotClass: 'bg-leaf' };
    case 'Unreviewed':
      return {
        label: 'Unreviewed',
        dotClass: 'border-[1.6px] border-muted-teal bg-transparent',
        subtitle: 'Not yet reviewed. Adds nothing to the score.',
      };
    case 'Not in database':
    default:
      return {
        label: 'Unknown',
        dotClass: 'border-[1.6px] border-dashed border-muted-teal bg-transparent',
        subtitle: 'Not in the database. Adds nothing to the score.',
      };
  }
}

export const IngredientRow: React.FC<IngredientRowProps> = ({
  item,
  explanation,
  isExpanded,
  isEditing,
  isRechecking,
  canRemove,
  isMutating,
  onToggleExpand,
  onStartEdit,
  onCancelEdit,
  onSaveEdit,
  onRemove,
}) => {
  const [draftName, setDraftName] = useState(item.raw_name);

  useEffect(() => {
    if (isEditing) {
      setDraftName(item.raw_name);
    }
  }, [isEditing, item.raw_name]);

  const effectiveTier: SeverityTier = item.tier_applied ?? item.tier;
  const { label: tierLabel, dotClass, subtitle } = getTierDisplay(effectiveTier);
  const basePenalty = TIER_BASE_PENALTY[effectiveTier] ?? 0;
  const showRuleChip = item.penalty === basePenalty;
  const formattedPenalty = item.penalty > 0 ? `−${item.penalty}` : '0';
  const isAllergenConflict = item.flags.some((f) => f.startsWith('Allergen conflict: '));
  const isDiabeticBumped = item.flags.some((f) => f.startsWith('Diabetic:'));

  if (isRechecking) {
    return (
      <li className="bg-cream border border-[rgba(11,59,60,0.2)] rounded-[18px] px-4 py-3.5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="w-4 h-4 text-deep-teal animate-spin motion-reduce:animate-none shrink-0"
            fill="none"
          >
            <circle
              cx="12"
              cy="12"
              r="9"
              stroke="currentColor"
              strokeOpacity={0.25}
              strokeWidth={2.2}
            />
            <path
              d="M12 3a9 9 0 0 1 9 9"
              stroke="currentColor"
              strokeWidth={2.2}
              strokeLinecap="round"
            />
          </svg>
          <div className="min-w-0 flex flex-col">
            <span className="font-label text-[16px] font-bold text-deep-teal truncate">
              {item.raw_name}
            </span>
            <span className="font-body text-[13px] text-muted-teal">Rechecking ingredient…</span>
          </div>
        </div>
        <span className="font-label text-[14px] text-muted-teal tabular-nums shrink-0">—</span>
      </li>
    );
  }

  if (isEditing) {
    const trimmedDraft = draftName.trim();
    return (
      <li className="bg-cream border border-[rgba(11,59,60,0.08)] rounded-[18px] p-4 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <span aria-hidden="true" className={`w-3 h-3 rounded-full shrink-0 ${dotClass}`} />
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!trimmedDraft || isMutating) return;
                onSaveEdit(trimmedDraft);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.preventDefault();
                  onCancelEdit();
                }
              }}
              className="flex-1 flex flex-wrap items-center gap-2"
            >
              <label className="flex-1 min-w-[180px]">
                <span className="sr-only">Edit ingredient name</span>
                <input
                  type="text"
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  disabled={isMutating}
                  autoFocus
                  className="w-full min-h-[44px] px-3.5 rounded-inner bg-cream border border-deep-teal text-[15px] font-semibold text-deep-teal focus:border-tangerine focus:ring-2 focus:ring-tangerine focus:outline-none disabled:opacity-50"
                />
              </label>
              <button
                type="submit"
                disabled={isMutating || !trimmedDraft}
                className="apple-button min-h-[44px] px-4 rounded-full bg-deep-teal text-cream font-label text-[14px] font-semibold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tangerine"
              >
                Save
              </button>
              <button
                type="button"
                disabled={isMutating}
                onClick={onCancelEdit}
                className="apple-button min-h-[44px] px-3 rounded-full bg-cream border border-[rgba(11,59,60,0.2)] text-deep-teal font-label text-[14px] font-medium cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tangerine"
              >
                Cancel
              </button>
            </form>
          </div>
          <span className="font-label text-[15px] font-semibold text-deep-teal tabular-nums shrink-0">
            {formattedPenalty}
          </span>
        </div>
      </li>
    );
  }

  return (
    <li
      className={`bg-cream border border-[rgba(11,59,60,0.08)] rounded-[18px] flex flex-col ${
        isAllergenConflict ? 'border-l-4 border-l-tangerine' : ''
      } ${
        isExpanded ? 'p-3.5 md:p-4 gap-3' : 'pl-3.5 md:pl-4 pr-1.5 md:pr-2 py-2.5 gap-2.5'
      }`}
    >
      <div className="flex items-start justify-between gap-2 md:gap-3">
        <div className="flex items-start gap-2.5 md:gap-3 min-w-0">
          <span aria-hidden="true" className={`w-3 h-3 rounded-full shrink-0 mt-1.5 ${dotClass}`} />
          <div className="min-w-0 flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-1.5 md:gap-2">
              <span className="font-label text-[15px] md:text-[16px] font-bold text-deep-teal">
                {item.raw_name}
              </span>
              <span className="inline-flex items-center px-2 md:px-2.5 py-0.5 rounded-full bg-sand border border-[rgba(11,59,60,0.08)] font-label text-[11px] md:text-[12px] font-semibold text-deep-teal">
                {tierLabel}
              </span>
              {item.allergen_tag && (
                <span
                  className={`inline-flex items-center px-2 md:px-2.5 py-0.5 rounded-full bg-cream font-label text-[11px] md:text-[12px] text-deep-teal ${
                    isAllergenConflict
                      ? 'border-2 border-tangerine font-semibold'
                      : 'border border-[rgba(11,59,60,0.2)] font-medium'
                  }`}
                >
                  {item.allergen_tag}
                </span>
              )}
              {item.sugar_related && (
                <span className="inline-flex items-center px-2 md:px-2.5 py-0.5 rounded-full bg-cream border border-[rgba(11,59,60,0.2)] font-label text-[11px] md:text-[12px] font-medium text-deep-teal">
                  Sugar
                </span>
              )}
              {item.animal_derived && (
                <span className="inline-flex items-center px-2 md:px-2.5 py-0.5 rounded-full bg-cream border border-[rgba(11,59,60,0.2)] font-label text-[11px] md:text-[12px] font-medium text-deep-teal">
                  Animal-derived
                </span>
              )}
            </div>
            {isDiabeticBumped && (
              <p className="font-body text-[13px] font-semibold text-deep-teal inline-flex items-center gap-1.5">
                <span aria-hidden="true" className="w-2 h-2 rounded-full bg-tangerine shrink-0" />
                <span>Raised one tier for your diabetic profile</span>
              </p>
            )}
            {subtitle && (
              <p className="font-body text-[13px] md:text-[14px] text-muted-teal">{subtitle}</p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-0.5 md:gap-1 shrink-0">
          <span className="font-label text-[14px] md:text-[15px] font-semibold text-deep-teal tabular-nums">
            {formattedPenalty}
          </span>
          <button
            type="button"
            aria-expanded={isExpanded}
            aria-label={isExpanded ? `Collapse ${item.raw_name}` : `Expand ${item.raw_name}`}
            onClick={onToggleExpand}
            className="w-[44px] h-[44px] rounded-full text-muted-teal hover:text-deep-teal inline-flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tangerine"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className={`w-4 h-4 transition-transform motion-reduce:transition-none ${
                isExpanded ? 'rotate-180 text-deep-teal' : ''
              }`}
              fill="none"
              stroke="currentColor"
              strokeWidth={1.6}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M6 9l6 6 6-6" />
            </svg>
          </button>
        </div>
      </div>

      {/* may_contain_allergens note (Screens 28, 29) — only when === true; false/null render nothing */}
      {item.may_contain_allergens === true && (
        <div className="bg-sand/60 border border-[rgba(11,59,60,0.08)] rounded-[12px] px-3.5 py-2 flex items-center gap-2 mr-1.5 md:mr-2">
          <span aria-hidden="true" className="w-2 h-2 rounded-full border border-deep-teal shrink-0" />
          <p className="font-body text-[13px] font-medium text-deep-teal">
            {item.raw_name} is {effectiveTier === 'Not in database' ? 'unknown' : 'unreviewed'} and may contain allergens.
          </p>
        </div>
      )}

      {/* Expanded Sand Inset */}
      {isExpanded && (
        <div className="bg-sand/60 border border-[rgba(11,59,60,0.08)] rounded-[14px] p-3.5 md:p-4 flex flex-col gap-2.5 md:gap-3">
          <div className="flex flex-col gap-1">
            <span className="font-label text-[11px] md:text-[12px] uppercase tracking-[0.14em] font-semibold text-muted-teal">
              {effectiveTier === 'Moderate' || effectiveTier === 'High'
                ? 'Why it was flagged'
                : 'Safety & ingredient details'}
            </span>
            {explanation ? (
              <>
                <p className="font-body text-[13px] md:text-[14px] leading-[1.45] md:leading-[1.5] text-deep-teal whitespace-pre-line">
                  {explanation}
                </p>
                <p className="font-body text-[12px] md:text-[13px] text-muted-teal">
                  Written by the AI. It does not change the score.
                </p>
              </>
            ) : (
              <p className="font-body text-[13px] md:text-[14px] leading-[1.45] text-muted-teal">
                {subtitle ?? 'Scored deterministically from the NutriScan ingredient rules.'}
              </p>
            )}
            {!showRuleChip && item.flags.length > 0 && (
              <p className="font-body text-[12px] md:text-[13px] text-muted-teal pt-0.5">
                {item.flags.join(' · ')}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[rgba(11,59,60,0.08)]">
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={isMutating}
                onClick={onStartEdit}
                className="apple-button min-h-[44px] px-3.5 md:px-4 rounded-full bg-cream border border-[rgba(11,59,60,0.2)] font-label text-[13px] font-semibold text-deep-teal hover:bg-sand cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tangerine"
              >
                Edit name
              </button>
              <button
                type="button"
                disabled={!canRemove || isMutating}
                onClick={onRemove}
                className="apple-button min-h-[44px] px-2 md:px-3 rounded-full font-label text-[13px] font-semibold text-deep-teal underline underline-offset-4 hover:text-tangerine cursor-pointer disabled:opacity-40 disabled:no-underline disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tangerine"
              >
                Remove
              </button>
            </div>

            {showRuleChip && (
              <span className="inline-flex items-center px-2.5 md:px-3 py-1 rounded-full bg-cream border border-[rgba(11,59,60,0.08)] font-label text-[12px] font-semibold text-deep-teal tabular-nums">
                Rule: {tierLabel} = {basePenalty}
              </span>
            )}
          </div>
        </div>
      )}
    </li>
  );
};
