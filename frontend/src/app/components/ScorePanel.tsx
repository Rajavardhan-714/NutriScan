'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ScanResult, SeverityTier } from '../types';
import { Chip } from './ui/Chip';

export interface ScorePanelProps {
  result: ScanResult | null;
  productSummary?: string | null;
  isEmptyList?: boolean;
  avoidStrict?: boolean;
  gaugeRef?: React.RefObject<HTMLDivElement | null>;
  onScanAnother: () => void;
}

const GAUGE_RADIUS = 96;
const GAUGE_ARC_LENGTH = Math.PI * GAUGE_RADIUS; // ~301.59

export const ScorePanel: React.FC<ScorePanelProps> = ({
  result,
  productSummary = null,
  isEmptyList = false,
  avoidStrict = false,
  gaugeRef,
  onScanAnother,
}) => {
  const score = result?.score ?? 0;
  const penalty_total = result?.penalty_total;
  const cap_applied = result?.cap_applied === true;
  const allergen_alerts = result?.allergen_alerts ?? [];
  const incomplete_analysis = result?.incomplete_analysis === true;
  const items = result?.items ?? [];
  const isV2 = result?.scoring_version === 'v2';
  const isV3 = result?.scoring_version === 'v3';
  const isRangeModel = isV2 || isV3;
  const score_min = result?.score_min;
  const score_max = result?.score_max;

  const clampedScore = Math.max(0, Math.min(100, score));
  const dashOffset = GAUGE_ARC_LENGTH * (1 - clampedScore / 100);

  // Compute knob coordinates along semicircle (center 140, 134, radius 96, angle pi -> 0)
  const angleRad = Math.PI * (1 - clampedScore / 100);
  const knobX = (140 + GAUGE_RADIUS * Math.cos(angleRad)).toFixed(2);
  const knobY = (134 - GAUGE_RADIUS * Math.sin(angleRad)).toFixed(2);

  // Announce score changes via aria-live only AFTER initial render
  const prevScoreRef = useRef<number | null>(null);
  const [liveAnnouncement, setLiveAnnouncement] = useState<string>('');

  useEffect(() => {
    if (isEmptyList || !result) return;
    if (prevScoreRef.current === null) {
      prevScoreRef.current = result.score;
      return;
    }
    if (prevScoreRef.current !== result.score) {
      prevScoreRef.current = result.score;
      setLiveAnnouncement(`Safety score updated to ${result.score} out of 100.`);
    }
  }, [result, isEmptyList]);

  const isFloored = !isV3 && typeof penalty_total === 'number' && penalty_total > 100 && score === 0;
  const hasAllergenAlerts = allergen_alerts.length > 0;
  const isCappedAllergen = !isRangeModel && hasAllergenAlerts && cap_applied;
  const isCapped = !isRangeModel && cap_applied;
  const avoidMatchedItems = isEmptyList
    ? []
    : items.filter((item) => item.flags.includes('On avoid list'));
  const hasAvoidMatches = avoidMatchedItems.length > 0;
  const hasRange =
    !isEmptyList &&
    typeof score_min === 'number' &&
    typeof score_max === 'number' &&
    score_min < score_max;
  const showAllergenGateChip = isRangeModel && !isEmptyList && hasAllergenAlerts;
  const showNotVeganChip =
    isRangeModel && !isEmptyList && items.some((item) => item.flags.includes('Not vegan'));

  // Equation / Cap chip rules (Batch 4b):
  // - If v3 -> "{score}% safe"
  // - Else if cap_applied is true -> "Capped at 40"
  // - Else if penalty_total > 100 && score === 0 -> "100 − {penalty_total} → 0"
  // - Else if penalty_total is a number && 100 - penalty_total === score -> "100 − {penalty_total} = {score}"
  // - Otherwise hide
  let equationChipText: string | null = null;
  if (!isEmptyList && result) {
    if (isV3) {
      equationChipText = `${score}% safe`;
    } else if (isCapped) {
      equationChipText = 'Capped at 40';
    } else if (isFloored) {
      equationChipText = `100 − ${penalty_total} → 0`;
    } else if (typeof penalty_total === 'number' && 100 - penalty_total === score) {
      equationChipText = `100 − ${penalty_total} = ${score}`;
    }
  }

  // Coverage chip: mirror backend/app/domain/scoring.py lines 35-36 & 80-83
  const unknownCount = items.filter(
    (item) =>
      (item.tier === 'Not in database' || item.tier === 'Unreviewed') &&
      !item.flags.includes('Precautionary / Traces')
  ).length;
  const unknownPct =
    !isEmptyList && items.length > 0 ? Math.round((unknownCount / items.length) * 100) : null;

  // may_contain_allergens summary line: ONLY when >= 1 item has may_contain_allergens === true
  const mayContainItems = isEmptyList
    ? []
    : items.filter((item) => item.may_contain_allergens === true);
  let mayContainSummary: string | null = null;
  if (mayContainItems.length === 1) {
    const only = mayContainItems[0];
    const kind = only.tier === 'Not in database' ? 'unknown' : 'unreviewed';
    mayContainSummary = `${only.raw_name} is ${kind} and may contain allergens.`;
  } else if (mayContainItems.length > 1) {
    const names = mayContainItems.map((i) => i.raw_name).join(', ');
    mayContainSummary = `${names} are unreviewed and may contain allergens.`;
  }

  // Tier counts & penalty sums grouped by (tier_applied ?? tier)
  const tally = { Low: 0, Moderate: 0, High: 0 };
  const sums = { Low: 0, Moderate: 0, High: 0 };

  for (const item of items) {
    const effectiveTier: SeverityTier = item.tier_applied ?? item.tier;
    if (effectiveTier === 'Low' || effectiveTier === 'Moderate' || effectiveTier === 'High') {
      tally[effectiveTier] += 1;
      sums[effectiveTier] += item.penalty;
    }
  }

  const showBreakdown = !isEmptyList && typeof penalty_total === 'number';
  const subtotalsMatchTotal =
    showBreakdown && sums.Low + sums.Moderate + sums.High === penalty_total;

  return (
    <section
      aria-label="Safety Score"
      className="bg-sand border border-[rgba(11,59,60,0.08)] rounded-card p-5 md:p-7 flex flex-col gap-5"
    >
      <span className="font-label text-eyebrow uppercase text-muted-teal">Safety Score</span>

      {/* Live announcement only on subsequent score changes */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </div>

      {/* Semicircle Gauge */}
      <div className="flex flex-col items-center" ref={gaugeRef}>
        <div
          role="img"
          aria-label={
            isEmptyList ? 'Safety score unavailable' : `Safety score ${clampedScore} out of 100`
          }
          className="relative w-65 md:w-70 h-38.5 md:h-41 flex items-end justify-center"
        >
          <svg viewBox="0 0 280 164" className="w-full h-full overflow-visible" aria-hidden="true">
            {/* Tick marks at 0, 25, 50, 75, 100 */}
            <line
              x1="30"
              y1="134"
              x2="24"
              y2="134"
              stroke="var(--color-deep-teal)"
              strokeOpacity={0.35}
              strokeWidth={1.4}
              strokeLinecap="round"
            />
            <text
              x="15"
              y="138"
              textAnchor="middle"
              fill="var(--color-muted-teal)"
              fontSize="10"
              fontWeight="600"
              className="tabular-nums"
            >
              0
            </text>

            <line
              x1="62.2"
              y1="56.2"
              x2="58.0"
              y2="52.0"
              stroke="var(--color-deep-teal)"
              strokeOpacity={0.35}
              strokeWidth={1.4}
              strokeLinecap="round"
            />
            <text
              x="47"
              y="45"
              textAnchor="middle"
              fill="var(--color-muted-teal)"
              fontSize="10"
              fontWeight="600"
              className="tabular-nums"
            >
              25
            </text>

            <line
              x1="140"
              y1="24"
              x2="140"
              y2="18"
              stroke="var(--color-deep-teal)"
              strokeOpacity={0.35}
              strokeWidth={1.4}
              strokeLinecap="round"
            />
            <text
              x="140"
              y="11"
              textAnchor="middle"
              fill="var(--color-muted-teal)"
              fontSize="10"
              fontWeight="600"
              className="tabular-nums"
            >
              50
            </text>

            <line
              x1="217.8"
              y1="56.2"
              x2="222.0"
              y2="52.0"
              stroke="var(--color-deep-teal)"
              strokeOpacity={0.35}
              strokeWidth={1.4}
              strokeLinecap="round"
            />
            <text
              x="233"
              y="45"
              textAnchor="middle"
              fill="var(--color-muted-teal)"
              fontSize="10"
              fontWeight="600"
              className="tabular-nums"
            >
              75
            </text>

            <line
              x1="250"
              y1="134"
              x2="256"
              y2="134"
              stroke="var(--color-deep-teal)"
              strokeOpacity={0.35}
              strokeWidth={1.4}
              strokeLinecap="round"
            />
            <text
              x="268"
              y="138"
              textAnchor="middle"
              fill="var(--color-muted-teal)"
              fontSize="10"
              fontWeight="600"
              className="tabular-nums"
            >
              100
            </text>

            {/* Thicker subtle underlay */}
            <path
              d="M 44 134 A 96 96 0 0 1 236 134"
              fill="none"
              stroke="var(--color-deep-teal)"
              strokeOpacity={0.1}
              strokeWidth={26}
              strokeLinecap="round"
            />
            {/* Deep Teal track at 20% opacity */}
            <path
              d="M 44 134 A 96 96 0 0 1 236 134"
              fill="none"
              stroke="var(--color-deep-teal)"
              strokeOpacity={0.2}
              strokeWidth={18}
              strokeLinecap="round"
            />

            {!isEmptyList && clampedScore > 0 && (
              <path
                d="M 44 134 A 96 96 0 0 1 236 134"
                fill="none"
                stroke="var(--color-honey-yellow)"
                strokeWidth={18}
                strokeLinecap="round"
                strokeDasharray={GAUGE_ARC_LENGTH.toFixed(2)}
                strokeDashoffset={dashOffset.toFixed(2)}
              />
            )}

            {!isEmptyList && (
              <circle
                cx={knobX}
                cy={knobY}
                r={5}
                fill="var(--color-cream)"
                stroke={isFloored ? 'var(--color-tangerine)' : 'var(--color-deep-teal)'}
                strokeWidth={2.5}
              />
            )}
          </svg>

          <div className="absolute bottom-2 flex flex-col items-center text-center">
            {isV3 && !isEmptyList ? (
              <span className="font-display text-[48px] md:text-[54px] leading-none font-bold tracking-[-0.035em] text-deep-teal tabular-nums inline-flex items-baseline">
                {clampedScore}
                <span className="text-[26px] md:text-[30px] font-semibold ml-0.5">%</span>
              </span>
            ) : (
              <span className="font-display text-[80px] md:text-[86px] leading-none font-bold tracking-[-0.035em] text-deep-teal tabular-nums">
                {isEmptyList ? '—' : clampedScore}
              </span>
            )}
            <span className="font-body text-[14px] leading-5 text-muted-teal mt-1">
              {isV3 ? 'Safety rating' : '0 to 100'}
            </span>
          </div>
        </div>

        {result?.provisional && (
          <p
            role="status"
            className="font-body text-[13px] leading-5 text-muted-teal text-center mt-2 inline-flex items-center gap-1.5"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-tangerine animate-pulse" aria-hidden="true" />
            Refining unreviewed ingredients…
          </p>
        )}

        {hasRange && (
          <p className="font-body text-[13px] leading-5 text-muted-teal text-center mt-2 max-w-[34ch] tabular-nums">
            Could be as low as {score_min} if {unknownCount} unreviewed or unknown ingredient(s) turn out to be High.
          </p>
        )}

        {(showAllergenGateChip || showNotVeganChip) && (
          <div className="flex flex-wrap items-center justify-center gap-2 mt-3">
            {showAllergenGateChip && (
              <Chip variant="severity" severity="high" label="Not for your profile" />
            )}
            {showNotVeganChip && <Chip variant="status" label="Not vegan" />}
          </div>
        )}

        {/* Equation / Cap & Coverage Chips */}
        {(equationChipText !== null || unknownPct !== null) && (
          <div className="flex flex-wrap items-center justify-center gap-2 mt-4">
            {equationChipText !== null && (
              <span className="inline-flex items-center px-3.5 py-1.5 rounded-full bg-cream border border-[rgba(11,59,60,0.08)] font-label text-[14px] font-semibold text-deep-teal tabular-nums">
                {equationChipText}
              </span>
            )}
            {unknownPct !== null && (
              <span className="inline-flex items-center px-3.5 py-1.5 rounded-full bg-cream border border-[rgba(11,59,60,0.08)] font-body text-[14px] text-muted-teal tabular-nums">
                Unreviewed or unknown: {unknownPct}%
              </span>
            )}
          </div>
        )}
      </div>

      {/* Allergen Alert Card (Screens 27, 28, 29) */}
      {!isEmptyList && hasAllergenAlerts && (
        <div
          role={isCappedAllergen ? 'status' : 'alert'}
          className="bg-cream border border-[rgba(11,59,60,0.08)] border-l-4 border-l-tangerine rounded-inner p-4 flex items-start gap-3"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="w-5 h-5 text-tangerine shrink-0 mt-0.5"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.6}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <circle cx="12" cy="12" r="9" />
            <path d="M12 8v5" />
            <path d="M12 16.5h.01" />
          </svg>
          <p className="font-body text-[14px] leading-[1.45] text-deep-teal font-medium">
            {isCappedAllergen
              ? 'Allergen alert. An ingredient matches your allergy tags, so the score is capped at 40.'
              : 'Allergen alert. An ingredient matches your allergy tags.'}
          </p>
        </div>
      )}

      {/* Personal Avoid List Summary Card (amber preference alert) */}
      {!isEmptyList && hasAvoidMatches && (
        <div
          role="status"
          className="bg-cream border border-[rgba(11,59,60,0.08)] border-l-4 border-l-honey-yellow rounded-inner p-4 flex items-start gap-3"
        >
          <span
            aria-hidden="true"
            className="w-2.5 h-2.5 rounded-full bg-honey-yellow shrink-0 mt-1.5"
          />
          <div className="flex flex-col gap-1">
            <p className="font-body text-[14px] leading-[1.45] text-deep-teal font-medium">
              {avoidMatchedItems.length === 1
                ? '1 ingredient matches your avoid list'
                : `${avoidMatchedItems.length} ingredients match your avoid list`}
              {`: ${avoidMatchedItems.map((item) => item.raw_name).join(', ')}.`}
            </p>
            <p className="font-body text-[13px] leading-5 text-muted-teal">
              {avoidStrict
                ? 'Strict mode is on: avoid-list matches cap the score at 40.'
                : 'Avoid-list matches are preferences. Turn on strict mode to cap the score at 40.'}
            </p>
          </div>
        </div>
      )}

      {/* may_contain_allergens Summary Line (Screens 28, 29) — only when >=1 item has may_contain_allergens === true */}
      {mayContainSummary && (
        <div className="bg-cream border border-[rgba(11,59,60,0.08)] rounded-[14px] px-3.5 py-2.5 flex items-start gap-2.5">
          <span
            aria-hidden="true"
            className="w-2.5 h-2.5 rounded-full border-[1.6px] border-deep-teal shrink-0 mt-1.5"
          />
          <p className="font-body text-[13px] leading-5 text-deep-teal">{mayContainSummary}</p>
        </div>
      )}

      {/* Incomplete Analysis Card (Screen 31) */}
      {!isEmptyList && incomplete_analysis && (
        <div
          role="status"
          className="bg-cream border border-[rgba(11,59,60,0.08)] border-l-4 border-l-deep-teal rounded-inner p-4 flex items-start gap-3"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="w-5 h-5 text-deep-teal shrink-0 mt-0.5"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.6}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <circle cx="12" cy="12" r="9" />
            <path d="M12 11v5" />
            <path d="M12 8h.01" />
          </svg>
          <p className="font-body text-[14px] leading-[1.45] text-deep-teal">
            Incomplete analysis. 30% or more of this list is unreviewed or unknown, so a high score is not certified safety.
          </p>
        </div>
      )}

      {/* Tier Tally Row (hidden in empty state) */}
      {!isEmptyList && (
        <div
          className="grid grid-cols-3 rounded-inner bg-cream border border-[rgba(11,59,60,0.08)] divide-x divide-[rgba(11,59,60,0.08)]"
          aria-label="Tier tallies"
        >
          <div className="px-2.5 md:px-3 py-2.5 flex items-center justify-center gap-1.5">
            <span aria-hidden="true" className="w-2.5 h-2.5 rounded-full bg-leaf shrink-0" />
            <span className="font-label text-[12px] md:text-[13px] font-medium text-muted-teal">Low</span>
            <span className="font-label text-[12px] md:text-[13px] font-semibold text-deep-teal tabular-nums">
              {tally.Low}
            </span>
          </div>
          <div className="px-2 md:px-3 py-2.5 flex items-center justify-center gap-1 md:gap-1.5">
            <span aria-hidden="true" className="w-2.5 h-2.5 rounded-full bg-honey-yellow shrink-0" />
            <span className="font-label text-[12px] md:text-[13px] font-medium text-muted-teal">Moderate</span>
            <span className="font-label text-[12px] md:text-[13px] font-semibold text-deep-teal tabular-nums">
              {tally.Moderate}
            </span>
          </div>
          <div className="px-2.5 md:px-3 py-2.5 flex items-center justify-center gap-1.5">
            <span aria-hidden="true" className="w-2.5 h-2.5 rounded-full bg-tangerine shrink-0" />
            <span className="font-label text-[12px] md:text-[13px] font-medium text-muted-teal">High</span>
            <span className="font-label text-[12px] md:text-[13px] font-semibold text-deep-teal tabular-nums">
              {tally.High}
            </span>
          </div>
        </div>
      )}

      {/* Collapsed Disclosure: Penalty breakdown (only if penalty_total is defined and not empty) */}
      {showBreakdown && (
        <details className="pt-2 border-t border-[rgba(11,59,60,0.08)] group">
          <summary className="min-h-11 flex items-center justify-between cursor-pointer list-none font-label text-[15px] font-semibold text-deep-teal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tangerine rounded-inner px-1">
            <span>Penalty breakdown</span>
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="w-5 h-5 text-deep-teal transition-transform group-open:rotate-180 motion-reduce:transition-none"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.6}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M6 9l6 6 6-6" />
            </svg>
          </summary>
          <div className="pt-2 pb-1 px-1 font-body text-[14px] text-muted-teal flex flex-col gap-1.5 tabular-nums">
            {subtotalsMatchTotal && (
              <>
                <div className="flex justify-between">
                  <span>Low ({tally.Low})</span>
                  <span className="text-deep-teal font-medium">{sums.Low}</span>
                </div>
                <div className="flex justify-between">
                  <span>Moderate ({tally.Moderate})</span>
                  <span className="text-deep-teal font-medium">{sums.Moderate}</span>
                </div>
                <div className="flex justify-between">
                  <span>High ({tally.High})</span>
                  <span className="text-deep-teal font-medium">{sums.High}</span>
                </div>
              </>
            )}
            <div
              className={`flex justify-between font-semibold text-deep-teal ${
                subtotalsMatchTotal ? 'pt-1.5 border-t border-[rgba(11,59,60,0.08)]' : ''
              }`}
            >
              <span>Total</span>
              <span>{penalty_total}</span>
            </div>
          </div>
        </details>
      )}

      {/* AI Product Summary Card */}
      {!isEmptyList && productSummary && (
        <div className="bg-cream border border-[rgba(11,59,60,0.1)] rounded-[16px] p-4 flex flex-col gap-1.5">
          <span className="font-label text-[11px] uppercase tracking-[0.14em] font-semibold text-muted-teal">
            AI Product Breakdown
          </span>
          <p className="font-body text-[14px] leading-[1.55] text-deep-teal whitespace-pre-line">
            {productSummary}
          </p>
          <p className="font-body text-[12px] text-muted-teal pt-0.5">
            Written by the AI. It does not change the score.
          </p>
        </div>
      )}

      {/* Primary Tangerine Pill, Full Width */}
      <button
        type="button"
        onClick={onScanAnother}
        className="apple-button w-full min-h-12 rounded-full bg-tangerine text-cream font-label text-[19px] leading-6 font-semibold inline-flex items-center justify-center hover:opacity-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tangerine focus-visible:ring-offset-2 focus-visible:ring-offset-sand"
      >
        Scan another
      </button>
    </section>
  );
};
