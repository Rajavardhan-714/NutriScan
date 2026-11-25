'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ScanResult, SeverityTier } from '../types';

export interface ScorePanelProps {
  result: ScanResult;
  onScanAnother: () => void;
}

const GAUGE_RADIUS = 96;
const GAUGE_ARC_LENGTH = Math.PI * GAUGE_RADIUS; // ~301.59

export const ScorePanel: React.FC<ScorePanelProps> = ({ result, onScanAnother }) => {
  const { score, penalty_total, items } = result;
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
    if (prevScoreRef.current === null) {
      prevScoreRef.current = score;
      return;
    }
    if (prevScoreRef.current !== score) {
      prevScoreRef.current = score;
      setLiveAnnouncement(`Safety score updated to ${score} out of 100.`);
    }
  }, [score]);

  // Equation chip: render ONLY when penalty_total is a number AND 100 - penalty_total === score
  const showEquationChip =
    typeof penalty_total === 'number' && 100 - penalty_total === score;

  // Coverage chip: mirror backend/app/domain/scoring.py lines 35-36 & 80-83
  const unknownCount = items.filter(
    (item) =>
      (item.tier === 'Not in database' || item.tier === 'Unreviewed') &&
      !item.flags.includes('Precautionary / Traces')
  ).length;
  const unknownPct = items.length > 0 ? Math.round((unknownCount / items.length) * 100) : null;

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

  const showBreakdown = typeof penalty_total === 'number';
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
      <div className="flex flex-col items-center">
        <div
          role="img"
          aria-label={`Safety score ${clampedScore} out of 100`}
          className="relative w-[260px] md:w-[280px] h-[154px] md:h-[164px] flex items-end justify-center"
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
            {/* Honey Yellow value arc */}
            <path
              d="M 44 134 A 96 96 0 0 1 236 134"
              fill="none"
              stroke="var(--color-honey-yellow)"
              strokeWidth={18}
              strokeLinecap="round"
              strokeDasharray={GAUGE_ARC_LENGTH.toFixed(2)}
              strokeDashoffset={dashOffset.toFixed(2)}
            />
            {/* Knob at arc end */}
            <circle
              cx={knobX}
              cy={knobY}
              r={5}
              fill="var(--color-cream)"
              stroke="var(--color-deep-teal)"
              strokeWidth={2.5}
            />
          </svg>

          <div className="absolute bottom-1 flex flex-col items-center text-center">
            <span className="font-display text-[80px] md:text-[86px] leading-none font-bold tracking-[-0.035em] text-deep-teal tabular-nums">
              {clampedScore}
            </span>
            <span className="font-body text-[14px] leading-5 text-muted-teal mt-1">0 to 100</span>
          </div>
        </div>

        {/* Equation & Coverage Chips */}
        {(showEquationChip || unknownPct !== null) && (
          <div className="flex flex-wrap items-center justify-center gap-2 mt-4">
            {showEquationChip && (
              <span className="inline-flex items-center px-3.5 py-1.5 rounded-full bg-cream border border-[rgba(11,59,60,0.08)] font-label text-[14px] font-semibold text-deep-teal tabular-nums">
                100 − {penalty_total} = {score}
              </span>
            )}
            {unknownPct !== null && (
              <span className="inline-flex items-center px-3.5 py-1.5 rounded-full bg-cream border border-[rgba(11,59,60,0.08)] font-body text-[14px] text-muted-teal tabular-nums">
                Unreviewed or unknown: {unknownPct}%.
              </span>
            )}
          </div>
        )}
      </div>

      {/* Tier Tally Row */}
      <div className="grid grid-cols-3 gap-2" aria-label="Tier tallies">
        <div className="rounded-full bg-cream border border-[rgba(11,59,60,0.08)] px-2.5 md:px-3 py-2 flex items-center justify-center gap-1.5">
          <span aria-hidden="true" className="w-2.5 h-2.5 rounded-full bg-leaf shrink-0" />
          <span className="font-label text-[12px] md:text-[13px] font-medium text-muted-teal">Low</span>
          <span className="font-label text-[12px] md:text-[13px] font-bold text-deep-teal tabular-nums">
            {tally.Low}
          </span>
        </div>
        <div className="rounded-full bg-cream border border-[rgba(11,59,60,0.08)] px-2 md:px-3 py-2 flex items-center justify-center gap-1 md:gap-1.5">
          <span aria-hidden="true" className="w-2.5 h-2.5 rounded-full bg-honey-yellow shrink-0" />
          <span className="font-label text-[12px] md:text-[13px] font-medium text-muted-teal">Moderate</span>
          <span className="font-label text-[12px] md:text-[13px] font-bold text-deep-teal tabular-nums">
            {tally.Moderate}
          </span>
        </div>
        <div className="rounded-full bg-cream border border-[rgba(11,59,60,0.08)] px-2.5 md:px-3 py-2 flex items-center justify-center gap-1.5">
          <span aria-hidden="true" className="w-2.5 h-2.5 rounded-full bg-tangerine shrink-0" />
          <span className="font-label text-[12px] md:text-[13px] font-medium text-muted-teal">High</span>
          <span className="font-label text-[12px] md:text-[13px] font-bold text-deep-teal tabular-nums">
            {tally.High}
          </span>
        </div>
      </div>

      {/* Collapsed Disclosure: Penalty breakdown (only if penalty_total is defined) */}
      {showBreakdown && (
        <details className="pt-2 border-t border-[rgba(11,59,60,0.08)] group">
          <summary className="min-h-[44px] flex items-center justify-between cursor-pointer list-none font-label text-[15px] font-semibold text-deep-teal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tangerine rounded-inner px-1">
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

      {/* Primary Tangerine Pill, Full Width */}
      <button
        type="button"
        onClick={onScanAnother}
        className="apple-button w-full min-h-[48px] rounded-full bg-tangerine text-cream font-label text-[19px] leading-6 font-semibold inline-flex items-center justify-center hover:opacity-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tangerine focus-visible:ring-offset-2 focus-visible:ring-offset-sand"
      >
        Scan another
      </button>
    </section>
  );
};
