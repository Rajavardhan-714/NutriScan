'use client';

import React from 'react';
import { CompareResponse, CompareScanSide } from '../types';
import { Panel } from './ui/Panel';
import { Button } from './ui/Button';
import { Chip } from './ui/Chip';
import { Alert } from './ui/Alert';
import { Skeleton } from './ui/Skeleton';

export interface CompareViewProps {
  data?: CompareResponse | null;
  loading?: boolean;
  error?: string | null;
  onBack?: () => void;
  onRetry?: () => void;
  onSelectScan?: (scanId: string) => void;
}

const GAUGE_RADIUS = 64;
const GAUGE_ARC_LENGTH = Math.PI * GAUGE_RADIUS;

function getScoreStrokeColor(score: number): string {
  if (score >= 70) return 'var(--color-leaf)';
  if (score >= 40) return 'var(--color-honey-yellow)';
  return 'var(--color-tangerine)';
}

function getScoreRatingLabel(score: number): string {
  if (score >= 70) return 'Low concern';
  if (score >= 40) return 'Moderate concern';
  return 'High concern';
}

function formatCompareDate(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

interface CompactScoreGaugeProps {
  score: number;
  label: string;
}

function CompactScoreGauge({ score, label }: CompactScoreGaugeProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const dashOffset = GAUGE_ARC_LENGTH * (1 - clamped / 100);
  const angleRad = Math.PI * (1 - clamped / 100);
  const knobX = (100 + GAUGE_RADIUS * Math.cos(angleRad)).toFixed(2);
  const knobY = (94 - GAUGE_RADIUS * Math.sin(angleRad)).toFixed(2);
  const strokeColor = getScoreStrokeColor(clamped);

  return (
    <div
      role="img"
      aria-label={`${label} safety score ${clamped} out of 100`}
      className="relative w-[200px] h-[116px] flex items-end justify-center"
    >
      <svg viewBox="0 0 200 112" className="w-full h-full overflow-visible" aria-hidden="true">
        <path
          d="M 36 94 A 64 64 0 0 1 164 94"
          fill="none"
          stroke="var(--color-deep-teal)"
          strokeOpacity={0.14}
          strokeWidth={14}
          strokeLinecap="round"
        />
        {clamped > 0 && (
          <path
            d="M 36 94 A 64 64 0 0 1 164 94"
            fill="none"
            stroke={strokeColor}
            strokeWidth={14}
            strokeLinecap="round"
            strokeDasharray={GAUGE_ARC_LENGTH.toFixed(2)}
            strokeDashoffset={dashOffset.toFixed(2)}
            className="transition-[stroke-dashoffset] duration-300 ease-out motion-reduce:transition-none"
          />
        )}
        <circle
          cx={knobX}
          cy={knobY}
          r={4}
          fill="var(--color-cream)"
          stroke="var(--color-deep-teal)"
          strokeWidth={2}
        />
      </svg>

      <div className="absolute bottom-1 flex flex-col items-center text-center">
        <span className="font-display text-[44px] leading-none font-bold tracking-[-0.03em] text-deep-teal tabular-nums">
          {clamped}
        </span>
        <span className="font-body text-[12px] text-muted-teal mt-0.5">
          {getScoreRatingLabel(clamped)}
        </span>
      </div>
    </div>
  );
}

interface ProductColumnCardProps {
  side: CompareScanSide;
  title: string;
  isWinner: boolean;
  isTie: boolean;
  onSelectScan?: (scanId: string) => void;
}

function ProductColumnCard({
  side,
  title,
  isWinner,
  isTie,
  onSelectScan,
}: ProductColumnCardProps) {
  const flaggedCount = side.items.filter((item) => {
    const tier = item.tier_applied ?? item.tier;
    return tier === 'High' || tier === 'Moderate';
  }).length;
  const formattedDate = formatCompareDate(side.created_at);

  return (
    <Panel
      surface="sand"
      rounded="card"
      className={`p-5 flex flex-col items-center gap-4 ${
        isWinner ? 'ring-2 ring-leaf/60' : ''
      }`}
    >
      <div className="w-full flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-display text-[17px] font-bold text-deep-teal truncate">
            {title}
          </h3>
          {formattedDate && (
            <p className="font-body text-[12px] text-muted-teal tabular-nums">
              {formattedDate}
            </p>
          )}
        </div>
        {isWinner && (
          <Chip
            label="Higher Score"
            variant="severity"
            severity="low"
            className="bg-cream font-semibold shrink-0"
          />
        )}
        {isTie && (
          <Chip
            label="Tied"
            variant="severity"
            severity="moderate"
            className="bg-cream font-semibold shrink-0"
          />
        )}
      </div>

      <CompactScoreGauge score={side.score} label={title} />

      <div className="w-full grid grid-cols-3 gap-2 pt-2 border-t border-[rgba(11,59,60,0.08)] text-center">
        <div className="bg-cream rounded-inner p-2.5">
          <div className="font-display text-[18px] font-bold text-deep-teal tabular-nums">
            {side.items.length}
          </div>
          <div className="font-label text-[11px] text-muted-teal">Ingredients</div>
        </div>
        <div className="bg-cream rounded-inner p-2.5">
          <div className="font-display text-[18px] font-bold text-deep-teal tabular-nums">
            {flaggedCount}
          </div>
          <div className="font-label text-[11px] text-muted-teal">Flagged</div>
        </div>
        <div className="bg-cream rounded-inner p-2.5">
          <div className="font-display text-[18px] font-bold text-deep-teal tabular-nums">
            {side.allergen_alerts.length}
          </div>
          <div className="font-label text-[11px] text-muted-teal">Allergens</div>
        </div>
      </div>

      {onSelectScan && (
        <Button
          variant="outline"
          size="sm"
          onClick={() => onSelectScan(side.scan_id)}
          className="w-full"
        >
          View full scan
        </Button>
      )}
    </Panel>
  );
}

interface IngredientChipGroupProps {
  title: string;
  items: string[];
  emptyText: string;
  severity?: 'low' | 'moderate' | 'high';
}

function IngredientChipGroup({
  title,
  items,
  emptyText,
  severity,
}: IngredientChipGroupProps) {
  return (
    <div className="bg-cream border border-[rgba(11,59,60,0.08)] rounded-inner p-4 flex flex-col gap-2.5">
      <div className="flex items-center justify-between gap-2">
        <h4 className="font-label text-[13px] font-semibold uppercase tracking-[0.08em] text-deep-teal">
          {title}
        </h4>
        <span className="font-label text-[12px] font-medium text-muted-teal tabular-nums">
          {items.length}
        </span>
      </div>
      {items.length === 0 ? (
        <p className="font-body text-[13px] text-muted-teal">{emptyText}</p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {items.map((name) => (
            <Chip
              key={name}
              label={name}
              variant={severity ? 'severity' : 'status'}
              severity={severity}
              className="bg-sand"
            />
          ))}
        </div>
      )}
    </div>
  );
}

export const CompareView: React.FC<CompareViewProps> = ({
  data,
  loading = false,
  error = null,
  onBack,
  onRetry,
  onSelectScan,
}) => {
  if (loading) {
    return (
      <section aria-busy="true" aria-label="Loading product comparison" className="flex flex-col gap-5">
        <div className="flex items-center justify-between gap-3">
          <Skeleton className="h-11 w-28 rounded-full" />
          <Skeleton className="h-7 w-48 rounded-md" />
        </div>
        <Skeleton className="h-24 w-full rounded-card" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Skeleton className="h-72 w-full rounded-card" />
          <Skeleton className="h-72 w-full rounded-card" />
        </div>
      </section>
    );
  }

  if (error) {
    return (
      <section className="flex flex-col gap-4">
        {onBack && (
          <div>
            <Button variant="outline" size="sm" onClick={onBack}>
              Back
            </Button>
          </div>
        )}
        <Alert
          variant="tangerine"
          title="Couldn't load comparison"
          action={
            onRetry ? (
              <Button variant="outline" size="sm" onClick={onRetry}>
                Try again
              </Button>
            ) : undefined
          }
        >
          {error}
        </Alert>
      </section>
    );
  }

  if (!data) {
    return (
      <section className="flex flex-col gap-4">
        {onBack && (
          <div>
            <Button variant="outline" size="sm" onClick={onBack}>
              Back
            </Button>
          </div>
        )}
        <Panel surface="sand" rounded="card" className="p-6 text-center">
          <p className="font-body text-[15px] text-muted-teal">
            Select two completed scans from History to compare them side-by-side.
          </p>
        </Panel>
      </section>
    );
  }

  const { left, right, diff } = data;
  const absDelta = Math.abs(Math.round(diff.score_delta));
  const isTie = diff.winner === 'tie';
  const winnerTitle =
    diff.winner === 'left'
      ? 'Product A scores higher'
      : diff.winner === 'right'
        ? 'Product B scores higher'
        : 'Both products are tied';
  const winnerSubtitle = isTie
    ? `Both products received a safety score of ${Math.round(left.score)}/100.`
    : diff.winner === 'left'
      ? `Product A leads by ${absDelta} ${absDelta === 1 ? 'point' : 'points'} (${Math.round(left.score)} vs ${Math.round(right.score)}).`
      : `Product B leads by ${absDelta} ${absDelta === 1 ? 'point' : 'points'} (${Math.round(right.score)} vs ${Math.round(left.score)}).`;

  const sharedAllergens = left.allergen_alerts.filter((a) =>
    right.allergen_alerts.includes(a)
  );
  const hasAnyAllergens =
    left.allergen_alerts.length > 0 || right.allergen_alerts.length > 0;

  return (
    <section
      aria-label="Side-by-side product comparison"
      className="flex flex-col gap-5 animate-spring-in motion-reduce:animate-none"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {onBack && (
            <Button
              variant="outline"
              size="sm"
              onClick={onBack}
              icon={
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  className="w-4 h-4"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M19 12H5M12 19l-7-7 7-7" />
                </svg>
              }
            >
              Back
            </Button>
          )}
          <h2 className="font-display text-[22px] md:text-[26px] font-bold text-deep-teal tracking-[-0.02em]">
            Product Comparison
          </h2>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full font-label text-[13px] font-semibold tabular-nums border ${
            isTie
              ? 'bg-honey-yellow/20 border-honey-yellow/40 text-deep-teal'
              : 'bg-leaf/20 border-leaf/40 text-deep-teal'
          }`}
        >
          {isTie ? '0 pt delta' : `Δ ${absDelta} ${absDelta === 1 ? 'pt' : 'pts'}`}
        </span>
      </div>

      {/* Winner / Tie Callout */}
      <Panel
        surface="sand"
        rounded="card"
        className="p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
      >
        <div className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className={`mt-1 w-3 h-3 rounded-full shrink-0 ${
              isTie ? 'bg-honey-yellow' : 'bg-leaf'
            }`}
          />
          <div>
            <h3 className="font-display text-[18px] font-bold text-deep-teal">
              {winnerTitle}
            </h3>
            <p className="font-body text-[14px] text-muted-teal mt-0.5">
              {winnerSubtitle}
            </p>
          </div>
        </div>
        <Chip
          label={
            isTie
              ? 'Tie'
              : diff.winner === 'left'
                ? 'Winner: Product A'
                : 'Winner: Product B'
          }
          variant="severity"
          severity={isTie ? 'moderate' : 'low'}
          className="bg-cream font-semibold self-start sm:self-center shrink-0"
        />
      </Panel>

      {/* Side-by-Side Gauges */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <ProductColumnCard
          side={left}
          title="Product A"
          isWinner={diff.winner === 'left'}
          isTie={isTie}
          onSelectScan={onSelectScan}
        />
        <ProductColumnCard
          side={right}
          title="Product B"
          isWinner={diff.winner === 'right'}
          isTie={isTie}
          onSelectScan={onSelectScan}
        />
      </div>

      {/* Allergen Alert Differences */}
      <Panel surface="sand" rounded="card" className="p-5 flex flex-col gap-3">
        <h3 className="font-display text-[17px] font-bold text-deep-teal">
          Allergen Alert Differences
        </h3>

        {!hasAnyAllergens ? (
          <Alert variant="leaf">
            No allergen alerts detected in either product.
          </Alert>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <IngredientChipGroup
              title="Only in Product A"
              items={diff.left_only_allergens}
              emptyText="None"
              severity="high"
            />
            <IngredientChipGroup
              title="In Both Products"
              items={sharedAllergens}
              emptyText="None"
              severity="high"
            />
            <IngredientChipGroup
              title="Only in Product B"
              items={diff.right_only_allergens}
              emptyText="None"
              severity="high"
            />
          </div>
        )}
      </Panel>

      {/* Flagged Ingredient Comparison */}
      <Panel surface="sand" rounded="card" className="p-5 flex flex-col gap-3">
        <h3 className="font-display text-[17px] font-bold text-deep-teal">
          Ingredient Comparison
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <IngredientChipGroup
            title="Flagged Only in Product A"
            items={diff.left_only_flagged}
            emptyText="No unique flagged ingredients"
            severity="moderate"
          />
          <IngredientChipGroup
            title="Flagged Only in Product B"
            items={diff.right_only_flagged}
            emptyText="No unique flagged ingredients"
            severity="moderate"
          />
        </div>
        <IngredientChipGroup
          title="Shared Ingredients"
          items={diff.shared_ingredients}
          emptyText="No shared ingredients found between these products."
        />
      </Panel>
    </section>
  );
};
