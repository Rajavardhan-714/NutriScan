'use client';

import React, { useId } from 'react';
import {
  MAJOR_9_ALLERGENS,
  isAllergyChipSelected,
  normalizeAllergyToChipId,
} from './ProfileDrawer';
import { Chip } from './ui/Chip';

export interface AllergySelectorProps {
  selectedAllergies: string[];
  onChange: (allergies: string[]) => void;
  disabled?: boolean;
  title?: string;
  subtitle?: string;
  compact?: boolean;
}

export const AllergySelector: React.FC<AllergySelectorProps> = ({
  selectedAllergies,
  onChange,
  disabled = false,
  title = 'Check for allergies',
  subtitle,
  compact = false,
}) => {
  const headingId = useId();

  const selectedChipIds = new Set(
    selectedAllergies.map(normalizeAllergyToChipId).filter(Boolean)
  );
  const selectedCount = selectedChipIds.size;

  const handleToggle = (chipId: string) => {
    if (disabled) return;
    if (isAllergyChipSelected(selectedAllergies, chipId)) {
      onChange(
        selectedAllergies.filter((a) => normalizeAllergyToChipId(a) !== chipId)
      );
    } else {
      onChange([...selectedAllergies, chipId]);
    }
  };

  const handleClear = () => {
    if (disabled || selectedCount === 0) return;
    onChange([]);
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
            {selectedCount > 0 && (
              <span
                aria-label={`${selectedCount} selected`}
                className="inline-flex items-center px-2 py-0.5 rounded-full bg-tangerine text-cream font-label text-[11px] font-semibold tabular-nums"
              >
                {selectedCount} selected
              </span>
            )}
          </div>
          {subtitle && (
            <p className="font-body text-[13px] leading-5 text-muted-teal">
              {subtitle}
            </p>
          )}
        </div>

        {selectedCount > 0 && (
          <button
            type="button"
            onClick={handleClear}
            disabled={disabled}
            className="apple-button min-h-[32px] px-2.5 rounded-full bg-cream border border-[rgba(11,59,60,0.16)] font-label text-[12px] font-semibold text-deep-teal hover:bg-cream/80 hover:border-tangerine/40 shrink-0 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tangerine"
          >
            Clear
          </button>
        )}
      </div>

      <div
        className={`flex flex-wrap ${compact ? 'gap-1.5' : 'gap-2'}`}
        role="group"
        aria-labelledby={headingId}
      >
        {MAJOR_9_ALLERGENS.map((allergy) => (
          <Chip
            key={allergy.id}
            label={allergy.label}
            variant="allergy"
            active={isAllergyChipSelected(selectedAllergies, allergy.id)}
            disabled={disabled}
            onClick={() => handleToggle(allergy.id)}
            className={compact ? '!min-h-[36px] !px-3 !text-[13px]' : ''}
          />
        ))}
      </div>
    </section>
  );
};
