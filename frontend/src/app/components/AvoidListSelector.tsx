'use client';

import React, { useId, useState } from 'react';
import {
  AVOID_PRESETS,
  MAX_AVOID_TERM_LENGTH,
  normalizeAvoidIngredients,
  normalizeAvoidTerm,
} from '../avoidList';
import { Chip } from './ui/Chip';
import { Switch } from './ui/Switch';

export interface AvoidListSelectorProps {
  selectedAvoids: string[];
  strict: boolean;
  onAvoidsChange: (ingredients: string[]) => void;
  onStrictChange: (strict: boolean) => void;
  disabled?: boolean;
  title?: string;
  subtitle?: string;
  compact?: boolean;
  showStrictToggle?: boolean;
}

export const AvoidListSelector: React.FC<AvoidListSelectorProps> = ({
  selectedAvoids,
  strict,
  onAvoidsChange,
  onStrictChange,
  disabled = false,
  title = 'My Avoids',
  subtitle = 'Flag ingredients you would rather avoid.',
  compact = false,
  showStrictToggle = true,
}) => {
  const headingId = useId();
  const inputId = useId();
  const [draft, setDraft] = useState('');

  const normalizedSelected = normalizeAvoidIngredients(selectedAvoids);
  const selectedSet = new Set(normalizedSelected);

  const handleTogglePreset = (terms: string[]) => {
    if (disabled) return;
    const presetTerms = normalizeAvoidIngredients(terms);
    const isActive = presetTerms.some((term) => selectedSet.has(term));
    if (isActive) {
      onAvoidsChange(normalizedSelected.filter((term) => !presetTerms.includes(term)));
    } else {
      onAvoidsChange(normalizeAvoidIngredients([...normalizedSelected, ...presetTerms]));
    }
  };

  const handleRemoveTerm = (term: string) => {
    if (disabled) return;
    onAvoidsChange(normalizedSelected.filter((existing) => existing !== term));
  };

  const handleAddDraft = () => {
    if (disabled) return;
    const term = normalizeAvoidTerm(draft);
    if (!term) return;
    const next = normalizeAvoidIngredients([...normalizedSelected, term]);
    if (next.length !== normalizedSelected.length) {
      onAvoidsChange(next);
    }
    setDraft('');
  };

  const handleClear = () => {
    if (disabled || normalizedSelected.length === 0) return;
    onAvoidsChange([]);
  };

  return (
    <section
      aria-labelledby={headingId}
      className={`bg-sand border border-[rgba(11,59,60,0.08)] ${
        compact
          ? 'rounded-[18px] p-4 flex flex-col gap-3'
          : 'rounded-card p-5 md:p-6 flex flex-col gap-3.5'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-col gap-0.5 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h2
              id={headingId}
              className={`font-display font-bold tracking-[-0.03em] text-deep-teal ${
                compact ? 'text-[15px]' : 'text-[17px]'
              }`}
            >
              {title}
            </h2>
            {normalizedSelected.length > 0 && (
              <span
                aria-label={`${normalizedSelected.length} on your avoid list`}
                className="inline-flex items-center px-2 py-0.5 rounded-full bg-honey-yellow text-deep-teal font-label text-[11px] font-semibold tabular-nums"
              >
                {normalizedSelected.length} selected
              </span>
            )}
          </div>
          {subtitle && (
            <p className="font-body text-[13px] leading-5 text-muted-teal">{subtitle}</p>
          )}
        </div>

        {normalizedSelected.length > 0 && (
          <button
            type="button"
            onClick={handleClear}
            disabled={disabled}
            className="apple-button min-h-[32px] px-2.5 rounded-full bg-cream border border-[rgba(11,59,60,0.16)] font-label text-[12px] font-semibold text-deep-teal hover:bg-cream/80 hover:border-honey-yellow shrink-0 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tangerine"
          >
            Clear
          </button>
        )}
      </div>

      <div
        className={`flex flex-wrap ${compact ? 'gap-1.5' : 'gap-2'}`}
        role="group"
        aria-label="Avoid list presets"
      >
        {AVOID_PRESETS.map((preset) => {
          const presetTerms = normalizeAvoidIngredients(preset.terms);
          const active = presetTerms.some((term) => selectedSet.has(term));
          return (
            <Chip
              key={preset.id}
              label={preset.label}
              variant="allergy"
              active={active}
              disabled={disabled}
              onClick={() => handleTogglePreset(preset.terms)}
              className={compact ? '!min-h-[36px] !px-3 !text-[13px]' : ''}
            />
          );
        })}
      </div>

      <form
        className="flex items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          handleAddDraft();
        }}
      >
        <label htmlFor={inputId} className="sr-only">
          Add an ingredient or additive to avoid
        </label>
        <input
          id={inputId}
          type="text"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          disabled={disabled}
          maxLength={MAX_AVOID_TERM_LENGTH}
          placeholder="Add ingredient or E-number (e.g. palm oil, E621)"
          className="flex-1 min-w-0 min-h-[44px] px-3.5 rounded-full bg-cream border border-[rgba(11,59,60,0.2)] font-body text-[14px] text-deep-teal placeholder:text-muted-teal/80 focus:border-honey-yellow focus:ring-2 focus:ring-honey-yellow focus:outline-none disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={disabled || !normalizeAvoidTerm(draft)}
          className="apple-button min-h-[44px] px-4 rounded-full bg-deep-teal text-cream font-label text-[14px] font-semibold shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tangerine"
        >
          Add
        </button>
      </form>

      {normalizedSelected.length > 0 && (
        <div className="flex flex-wrap gap-1.5" role="list" aria-label="Ingredients on your avoid list">
          {normalizedSelected.map((term) => (
            <span
              key={term}
              role="listitem"
              className="inline-flex items-center gap-1 pl-2.5 pr-1 py-0.5 rounded-full bg-cream border border-honey-yellow/60 font-label text-[12px] font-semibold text-deep-teal"
            >
              <span>{term}</span>
              <button
                type="button"
                onClick={() => handleRemoveTerm(term)}
                disabled={disabled}
                aria-label={`Remove ${term} from avoid list`}
                className="w-7 h-7 rounded-full inline-flex items-center justify-center text-muted-teal hover:text-deep-teal hover:bg-sand cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tangerine"
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  className="w-3.5 h-3.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.8}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M6 6l12 12M18 6 6 18" />
                </svg>
              </button>
            </span>
          ))}
        </div>
      )}

      {showStrictToggle && (
        <div className="flex flex-col gap-1">
          <div className="rounded-[16px] bg-cream border border-[rgba(11,59,60,0.16)] px-4 py-1.5">
            <Switch
              id={`${headingId}-strict`}
              label="Strict mode: cap score at 40 on matches"
              checked={strict}
              onChange={onStrictChange}
              disabled={disabled}
            />
          </div>
          <p className="font-body text-[12px] leading-5 text-muted-teal px-1">
            Off by default. When on, avoid-list matches apply the same 40-point ceiling as an allergy.
          </p>
        </div>
      )}
    </section>
  );
};
