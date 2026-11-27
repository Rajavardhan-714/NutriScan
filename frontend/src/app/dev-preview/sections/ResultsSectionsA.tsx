'use client';

import React from 'react';
import { ResultsView } from '../../components/ResultsView';
import { ScorePanel } from '../../components/ScorePanel';
import { IngredientList } from '../../components/IngredientList';
import { IngredientRow } from '../../components/IngredientRow';
import { SectionProps, SAMPLE_ITEMS, SAMPLE_RESULT, SAMPLE_EXPLANATIONS, NOOP_ASYNC, NOOP } from '../fixtures';

export function ResultsSectionsA({ show }: SectionProps) {
  return (
    <>
        {/* Screen 24: Results Loading Skeleton */}
        {show('results_skeleton') && (
          <section id="results_skeleton" className="flex flex-col gap-2">
            <h2 className="font-label text-[14px] uppercase tracking-wider text-muted-teal font-bold">
              Screen 24: Results Loading Skeleton
            </h2>
            <ResultsView
              result={null}
              explanations={{}}
              isLoading={true}
              onPatchIngredients={NOOP_ASYNC}
              onUndo={NOOP_ASYNC}
              onScanAnother={NOOP}
            />
          </section>
        )}

        {/* Screen 25: Results Default (Desktop) */}
        {show('results_default_desktop') && (
          <section id="results_default_desktop" className="flex flex-col gap-2">
            <h2 className="font-label text-[14px] uppercase tracking-wider text-muted-teal font-bold">
              Screen 25: Results Default (Desktop - 1440px)
            </h2>
            <ResultsView
              result={SAMPLE_RESULT}
              explanations={SAMPLE_EXPLANATIONS}
              isLiveScan={true}
              initialIngredients={SAMPLE_ITEMS.map((i) => i.raw_name)}
              onPatchIngredients={NOOP_ASYNC}
              onUndo={NOOP_ASYNC}
              onScanAnother={NOOP}
            />
          </section>
        )}

        {/* Screen 26: Results Default (Mobile - 375px) */}
        {show('results_default_mobile') && (
          <section id="results_default_mobile" className="flex flex-col gap-2">
            <h2 className="font-label text-[14px] uppercase tracking-wider text-muted-teal font-bold">
              Screen 26: Results Default (Mobile - 375px)
            </h2>
            <div className="max-w-[375px] w-full mx-auto flex flex-col gap-5">
              <ScorePanel result={SAMPLE_RESULT} onScanAnother={NOOP} />
              <IngredientList
                items={SAMPLE_ITEMS}
                explanations={SAMPLE_EXPLANATIONS}
                expandedIndex={null}
                editingIndex={null}
                recheckingIndex={null}
                isMutating={false}
                canResetList={false}
                onToggleExpand={NOOP}
                onStartEdit={NOOP}
                onCancelEdit={NOOP}
                onSaveEdit={NOOP}
                onRemoveItem={NOOP}
                onAddUnknown={NOOP}
                onResetList={NOOP}
                onScanAnother={NOOP}
              />
            </div>
          </section>
        )}

        {/* Screen 25: Expanded Row */}
        {show('results_row_expanded') && (
          <section id="results_row_expanded" className="flex flex-col gap-2">
            <h2 className="font-label text-[14px] uppercase tracking-wider text-muted-teal font-bold">
              Screen 25: Expanded Ingredient Row
            </h2>
            <ul className="max-w-[700px] w-full mx-auto flex flex-col gap-2.5">
              <IngredientRow
                item={SAMPLE_ITEMS[7]}
                explanation={SAMPLE_EXPLANATIONS['hydrogenated oil']}
                isExpanded={true}
                isEditing={false}
                isRechecking={false}
                canRemove={true}
                isMutating={false}
                onToggleExpand={NOOP}
                onStartEdit={NOOP}
                onCancelEdit={NOOP}
                onSaveEdit={NOOP}
                onRemove={NOOP}
              />
            </ul>
          </section>
        )}
        {/* ===================== BATCH 4B RESULTS STATES ===================== */}

        {/* Screen 27: Allergen Capped */}
        {show('results_allergen_capped') && (
          <section id="results_allergen_capped" className="flex flex-col gap-2">
            <h2 className="font-label text-[14px] uppercase tracking-wider text-muted-teal font-bold">
              Screen 27: Allergen Alert (Capped at 40)
            </h2>
            <ResultsView
              result={{
                score: 40,
                penalty_total: 45,
                cap_applied: true,
                allergen_alerts: ['milk'],
                incomplete_analysis: false,
                items: SAMPLE_ITEMS.map((item) =>
                  item.canonical_name === 'dried milk'
                    ? { ...item, flags: ['Allergen conflict: milk'] }
                    : item
                ),
              }}
              explanations={SAMPLE_EXPLANATIONS}
              isLiveScan={true}
              onPatchIngredients={NOOP_ASYNC}
              onUndo={NOOP_ASYNC}
              onScanAnother={NOOP}
            />
          </section>
        )}

        {/* Screen 28/29: Allergen Uncapped (31) */}
        {show('results_allergen_uncapped') && (
          <section id="results_allergen_uncapped" className="flex flex-col gap-2">
            <h2 className="font-label text-[14px] uppercase tracking-wider text-muted-teal font-bold">
              Screen 28/29: Allergen Alert (Uncapped, Score 31)
            </h2>
            <ResultsView
              result={{
                score: 31,
                penalty_total: 69,
                cap_applied: false,
                allergen_alerts: ['milk'],
                incomplete_analysis: false,
                items: SAMPLE_ITEMS.map((item) =>
                  item.canonical_name === 'dried milk'
                    ? { ...item, flags: ['Allergen conflict: milk'] }
                    : item
                ),
              }}
              explanations={SAMPLE_EXPLANATIONS}
              isLiveScan={true}
              onPatchIngredients={NOOP_ASYNC}
              onUndo={NOOP_ASYNC}
              onScanAnother={NOOP}
            />
          </section>
        )}

        {/* Screen 28/29: May Contain Allergens True on Natural flavor */}
        {show('results_may_contain_true') && (
          <section id="results_may_contain_true" className="flex flex-col gap-2">
            <h2 className="font-label text-[14px] uppercase tracking-wider text-muted-teal font-bold">
              Screen 28/29: may_contain_allergens True on Natural flavor
            </h2>
            <ResultsView
              result={{
                ...SAMPLE_RESULT,
                items: SAMPLE_ITEMS.map((item) =>
                  item.canonical_name === 'natural flavor'
                    ? { ...item, may_contain_allergens: true }
                    : { ...item, may_contain_allergens: false }
                ),
              }}
              explanations={SAMPLE_EXPLANATIONS}
              isLiveScan={true}
              onPatchIngredients={NOOP_ASYNC}
              onUndo={NOOP_ASYNC}
              onScanAnother={NOOP}
            />
          </section>
        )}

        {/* Screen 31: Incomplete Analysis (3 of 10 = 30%) */}
        {show('results_incomplete') && (
          <section id="results_incomplete" className="flex flex-col gap-2">
            <h2 className="font-label text-[14px] uppercase tracking-wider text-muted-teal font-bold">
              Screen 31: Incomplete Analysis (30%)
            </h2>
            <ResultsView
              result={{
                ...SAMPLE_RESULT,
                incomplete_analysis: true,
                items: [
                  ...SAMPLE_ITEMS.slice(0, 9),
                  {
                    raw_name: 'Gum acacia',
                    canonical_name: 'gum acacia',
                    tier: 'Not in database',
                    tier_applied: 'Not in database',
                    penalty: 0,
                    animal_derived: false,
                    sugar_related: false,
                    flags: ['Not in database'],
                  },
                ],
              }}
              explanations={SAMPLE_EXPLANATIONS}
              isLiveScan={true}
              onPatchIngredients={NOOP_ASYNC}
              onUndo={NOOP_ASYNC}
              onScanAnother={NOOP}
            />
          </section>
        )}

        {/* Screen 32/33: Score Floor (6 High items, penalty_total 120, score 0) */}
        {show('results_score_floor') && (
          <section id="results_score_floor" className="flex flex-col gap-2">
            <h2 className="font-label text-[14px] uppercase tracking-wider text-muted-teal font-bold">
              Screen 32/33: Score Floor (0)
            </h2>
            <ResultsView
              result={{
                score: 0,
                penalty_total: 120,
                cap_applied: false,
                allergen_alerts: [],
                incomplete_analysis: false,
                items: Array.from({ length: 6 }, (_, i) => ({
                  raw_name: `High risk ingredient ${i + 1}`,
                  canonical_name: `high risk ingredient ${i + 1}`,
                  tier: 'High',
                  tier_applied: 'High',
                  penalty: 20,
                  animal_derived: false,
                  sugar_related: false,
                  flags: [],
                })),
              }}
              explanations={{}}
              isLiveScan={true}
              onPatchIngredients={NOOP_ASYNC}
              onUndo={NOOP_ASYNC}
              onScanAnother={NOOP}
            />
          </section>
        )}

        {/* Screen 30: Diabetic Profile (Honey and Cane sugar bumped) */}
        {show('results_diabetic') && (
          <section id="results_diabetic" className="flex flex-col gap-2">
            <h2 className="font-label text-[14px] uppercase tracking-wider text-muted-teal font-bold">
              Screen 30: Diabetic Profile (Honey &amp; Cane sugar bumped)
            </h2>
            <ResultsView
              result={{
                score: 30,
                penalty_total: 70,
                cap_applied: false,
                allergen_alerts: [],
                incomplete_analysis: false,
                items: SAMPLE_ITEMS.map((item) => {
                  if (item.canonical_name === 'honey') {
                    return {
                      ...item,
                      tier: 'Moderate',
                      tier_applied: 'High',
                      penalty: 20,
                      flags: ['Diabetic: elevated to High'],
                    };
                  }
                  if (item.canonical_name === 'cane sugar') {
                    return {
                      ...item,
                      tier: 'Low',
                      tier_applied: 'Moderate',
                      penalty: 8,
                      flags: ['Diabetic: elevated to Moderate'],
                    };
                  }
                  return item;
                }),
              }}
              explanations={SAMPLE_EXPLANATIONS}
              isLiveScan={true}
              onPatchIngredients={NOOP_ASYNC}
              onUndo={NOOP_ASYNC}
              onScanAnother={NOOP}
            />
          </section>
        )}

        {/* Screen 34/35: Empty List */}
        {show('results_empty_list') && (
          <section id="results_empty_list" className="flex flex-col gap-2">
            <h2 className="font-label text-[14px] uppercase tracking-wider text-muted-teal font-bold">
              Screen 34/35: Empty Ingredient List
            </h2>
            <div className="flex flex-col lg:flex-row gap-6 items-start">
              <aside className="w-full lg:w-[390px] shrink-0">
                <ScorePanel result={SAMPLE_RESULT} isEmptyList={true} onScanAnother={NOOP} />
              </aside>
              <IngredientList
                items={[]}
                explanations={{}}
                expandedIndex={null}
                editingIndex={null}
                recheckingIndex={null}
                isMutating={false}
                canResetList={true}
                isEmptyList={true}
                onToggleExpand={NOOP}
                onStartEdit={NOOP}
                onCancelEdit={NOOP}
                onSaveEdit={NOOP}
                onRemoveItem={NOOP}
                onAddUnknown={NOOP}
                onResetList={NOOP}
                onScanAnother={NOOP}
              />
            </div>
          </section>
        )}

        {/* Screen 39/40: Reopened Scan Header */}
        {show('results_reopened_header') && (
          <section id="results_reopened_header" className="flex flex-col gap-2">
            <h2 className="font-label text-[14px] uppercase tracking-wider text-muted-teal font-bold">
              Screen 39/40: Reopened Scan Header
            </h2>
            <ResultsView
              result={SAMPLE_RESULT}
              explanations={SAMPLE_EXPLANATIONS}
              isLiveScan={false}
              createdAt="2026-11-22T14:14:00Z"
              onPatchIngredients={NOOP_ASYNC}
              onUndo={NOOP_ASYNC}
              onScanAnother={NOOP}
            />
          </section>
        )}

        {/* Screen 39/40: Profile Changed Banner */}
        {show('results_profile_changed') && (
          <section id="results_profile_changed" className="flex flex-col gap-2">
            <h2 className="font-label text-[14px] uppercase tracking-wider text-muted-teal font-bold">
              Screen 39/40: Profile Changed Banner (Dismiss Only)
            </h2>
            <ResultsView
              result={SAMPLE_RESULT}
              explanations={SAMPLE_EXPLANATIONS}
              isLiveScan={false}
              createdAt="2026-11-22T14:14:00Z"
              profileChangedSinceScan={true}
              onPatchIngredients={NOOP_ASYNC}
              onUndo={NOOP_ASYNC}
              onScanAnother={NOOP}
            />
          </section>
        )}

        {/* Screen 26: Sticky Mobile Score Chip */}
        {show('results_sticky_mobile_chip') && (
          <section id="results_sticky_mobile_chip" className="flex flex-col gap-2">
            <h2 className="font-label text-[14px] uppercase tracking-wider text-muted-teal font-bold">
              Screen 26: Sticky Mobile Score Chip
            </h2>
            <div className="max-w-[375px] w-full mx-auto bg-cream border border-[rgba(11,59,60,0.08)] rounded-inner overflow-hidden">
              <div
                aria-hidden="true"
                className="px-4 py-2 bg-cream border-y border-[rgba(11,59,60,0.08)] flex items-center justify-between"
              >
                <div className="inline-flex items-center gap-2.5">
                  <svg viewBox="0 0 28 28" className="w-7 h-7" aria-hidden="true">
                    <circle
                      cx="14"
                      cy="14"
                      r={10.5}
                      fill="none"
                      stroke="var(--color-deep-teal)"
                      strokeOpacity={0.2}
                      strokeWidth={3.5}
                    />
                    <circle
                      cx="14"
                      cy="14"
                      r={10.5}
                      fill="none"
                      stroke="var(--color-honey-yellow)"
                      strokeWidth={3.5}
                      strokeLinecap="round"
                      strokeDasharray="65.97"
                      strokeDashoffset="34.30"
                      transform="rotate(-90 14 14)"
                    />
                  </svg>
                  <span className="font-display text-[18px] font-bold text-deep-teal tabular-nums">
                    48
                  </span>
                  <span className="font-body text-[13px] text-muted-teal">Safety Score</span>
                </div>
                <span className="font-body text-[12px] text-muted-teal tabular-nums">
                  100 − 52 = 48
                </span>
              </div>
            </div>
          </section>
        )}

        {/* Screen 36: Editing Row */}
        {show('results_row_editing') && (
          <section id="results_row_editing" className="flex flex-col gap-2">
            <h2 className="font-label text-[14px] uppercase tracking-wider text-muted-teal font-bold">
              Screen 36: Editing Ingredient Row
            </h2>
            <ul className="max-w-[700px] w-full mx-auto flex flex-col gap-2.5">
              <IngredientRow
                item={SAMPLE_ITEMS[7]}
                explanation={SAMPLE_EXPLANATIONS['hydrogenated oil']}
                isExpanded={false}
                isEditing={true}
                isRechecking={false}
                canRemove={true}
                isMutating={false}
                onToggleExpand={NOOP}
                onStartEdit={NOOP}
                onCancelEdit={NOOP}
                onSaveEdit={NOOP}
                onRemove={NOOP}
              />
            </ul>
          </section>
        )}
        {/* ===================== BATCH 4B RESULTS STATES ===================== */}

        {/* Screen 27: Allergen Capped */}
        {show('results_allergen_capped') && (
          <section id="results_allergen_capped" className="flex flex-col gap-2">
            <h2 className="font-label text-[14px] uppercase tracking-wider text-muted-teal font-bold">
              Screen 27: Allergen Alert (Capped at 40)
            </h2>
            <ResultsView
              result={{
                score: 40,
                penalty_total: 45,
                cap_applied: true,
                allergen_alerts: ['milk'],
                incomplete_analysis: false,
                items: SAMPLE_ITEMS.map((item) =>
                  item.canonical_name === 'dried milk'
                    ? { ...item, flags: ['Allergen conflict: milk'] }
                    : item
                ),
              }}
              explanations={SAMPLE_EXPLANATIONS}
              isLiveScan={true}
              onPatchIngredients={NOOP_ASYNC}
              onUndo={NOOP_ASYNC}
              onScanAnother={NOOP}
            />
          </section>
        )}

        {/* Screen 28/29: Allergen Uncapped (31) */}
        {show('results_allergen_uncapped') && (
          <section id="results_allergen_uncapped" className="flex flex-col gap-2">
            <h2 className="font-label text-[14px] uppercase tracking-wider text-muted-teal font-bold">
              Screen 28/29: Allergen Alert (Uncapped, Score 31)
            </h2>
            <ResultsView
              result={{
                score: 31,
                penalty_total: 69,
                cap_applied: false,
                allergen_alerts: ['milk'],
                incomplete_analysis: false,
                items: SAMPLE_ITEMS.map((item) =>
                  item.canonical_name === 'dried milk'
                    ? { ...item, flags: ['Allergen conflict: milk'] }
                    : item
                ),
              }}
              explanations={SAMPLE_EXPLANATIONS}
              isLiveScan={true}
              onPatchIngredients={NOOP_ASYNC}
              onUndo={NOOP_ASYNC}
              onScanAnother={NOOP}
            />
          </section>
        )}

        {/* Screen 28/29: May Contain Allergens True on Natural flavor */}
        {show('results_may_contain_true') && (
          <section id="results_may_contain_true" className="flex flex-col gap-2">
            <h2 className="font-label text-[14px] uppercase tracking-wider text-muted-teal font-bold">
              Screen 28/29: may_contain_allergens True on Natural flavor
            </h2>
            <ResultsView
              result={{
                ...SAMPLE_RESULT,
                items: SAMPLE_ITEMS.map((item) =>
                  item.canonical_name === 'natural flavor'
                    ? { ...item, may_contain_allergens: true }
                    : { ...item, may_contain_allergens: false }
                ),
              }}
              explanations={SAMPLE_EXPLANATIONS}
              isLiveScan={true}
              onPatchIngredients={NOOP_ASYNC}
              onUndo={NOOP_ASYNC}
              onScanAnother={NOOP}
            />
          </section>
        )}

        {/* Screen 31: Incomplete Analysis (3 of 10 = 30%) */}
        {show('results_incomplete') && (
          <section id="results_incomplete" className="flex flex-col gap-2">
            <h2 className="font-label text-[14px] uppercase tracking-wider text-muted-teal font-bold">
              Screen 31: Incomplete Analysis (30%)
            </h2>
            <ResultsView
              result={{
                ...SAMPLE_RESULT,
                incomplete_analysis: true,
                items: [
                  ...SAMPLE_ITEMS.slice(0, 9),
                  {
                    raw_name: 'Gum acacia',
                    canonical_name: 'gum acacia',
                    tier: 'Not in database',
                    tier_applied: 'Not in database',
                    penalty: 0,
                    animal_derived: false,
                    sugar_related: false,
                    flags: ['Not in database'],
                  },
                ],
              }}
              explanations={SAMPLE_EXPLANATIONS}
              isLiveScan={true}
              onPatchIngredients={NOOP_ASYNC}
              onUndo={NOOP_ASYNC}
              onScanAnother={NOOP}
            />
          </section>
        )}

        {/* Screen 32/33: Score Floor (6 High items, penalty_total 120, score 0) */}
        {show('results_score_floor') && (
          <section id="results_score_floor" className="flex flex-col gap-2">
            <h2 className="font-label text-[14px] uppercase tracking-wider text-muted-teal font-bold">
              Screen 32/33: Score Floor (0)
            </h2>
            <ResultsView
              result={{
                score: 0,
                penalty_total: 120,
                cap_applied: false,
                allergen_alerts: [],
                incomplete_analysis: false,
                items: Array.from({ length: 6 }, (_, i) => ({
                  raw_name: `High risk ingredient ${i + 1}`,
                  canonical_name: `high risk ingredient ${i + 1}`,
                  tier: 'High',
                  tier_applied: 'High',
                  penalty: 20,
                  animal_derived: false,
                  sugar_related: false,
                  flags: [],
                })),
              }}
              explanations={{}}
              isLiveScan={true}
              onPatchIngredients={NOOP_ASYNC}
              onUndo={NOOP_ASYNC}
              onScanAnother={NOOP}
            />
          </section>
        )}

        {/* Screen 30: Diabetic Profile (Honey and Cane sugar bumped) */}
        {show('results_diabetic') && (
          <section id="results_diabetic" className="flex flex-col gap-2">
            <h2 className="font-label text-[14px] uppercase tracking-wider text-muted-teal font-bold">
              Screen 30: Diabetic Profile (Honey &amp; Cane sugar bumped)
            </h2>
            <ResultsView
              result={{
                score: 30,
                penalty_total: 70,
                cap_applied: false,
                allergen_alerts: [],
                incomplete_analysis: false,
                items: SAMPLE_ITEMS.map((item) => {
                  if (item.canonical_name === 'honey') {
                    return {
                      ...item,
                      tier: 'Moderate',
                      tier_applied: 'High',
                      penalty: 20,
                      flags: ['Diabetic: elevated to High'],
                    };
                  }
                  if (item.canonical_name === 'cane sugar') {
                    return {
                      ...item,
                      tier: 'Low',
                      tier_applied: 'Moderate',
                      penalty: 8,
                      flags: ['Diabetic: elevated to Moderate'],
                    };
                  }
                  return item;
                }),
              }}
              explanations={SAMPLE_EXPLANATIONS}
              isLiveScan={true}
              onPatchIngredients={NOOP_ASYNC}
              onUndo={NOOP_ASYNC}
              onScanAnother={NOOP}
            />
          </section>
        )}

        {/* Screen 34/35: Empty List */}
        {show('results_empty_list') && (
          <section id="results_empty_list" className="flex flex-col gap-2">
            <h2 className="font-label text-[14px] uppercase tracking-wider text-muted-teal font-bold">
              Screen 34/35: Empty Ingredient List
            </h2>
            <div className="flex flex-col lg:flex-row gap-6 items-start">
              <aside className="w-full lg:w-[390px] shrink-0">
                <ScorePanel result={SAMPLE_RESULT} isEmptyList={true} onScanAnother={NOOP} />
              </aside>
              <IngredientList
                items={[]}
                explanations={{}}
                expandedIndex={null}
                editingIndex={null}
                recheckingIndex={null}
                isMutating={false}
                canResetList={true}
                isEmptyList={true}
                onToggleExpand={NOOP}
                onStartEdit={NOOP}
                onCancelEdit={NOOP}
                onSaveEdit={NOOP}
                onRemoveItem={NOOP}
                onAddUnknown={NOOP}
                onResetList={NOOP}
                onScanAnother={NOOP}
              />
            </div>
          </section>
        )}

        {/* Screen 39/40: Reopened Scan Header */}
        {show('results_reopened_header') && (
          <section id="results_reopened_header" className="flex flex-col gap-2">
            <h2 className="font-label text-[14px] uppercase tracking-wider text-muted-teal font-bold">
              Screen 39/40: Reopened Scan Header
            </h2>
            <ResultsView
              result={SAMPLE_RESULT}
              explanations={SAMPLE_EXPLANATIONS}
              isLiveScan={false}
              createdAt="2026-11-22T14:14:00Z"
              onPatchIngredients={NOOP_ASYNC}
              onUndo={NOOP_ASYNC}
              onScanAnother={NOOP}
            />
          </section>
        )}

        {/* Screen 39/40: Profile Changed Banner */}
        {show('results_profile_changed') && (
          <section id="results_profile_changed" className="flex flex-col gap-2">
            <h2 className="font-label text-[14px] uppercase tracking-wider text-muted-teal font-bold">
              Screen 39/40: Profile Changed Banner (Dismiss Only)
            </h2>
            <ResultsView
              result={SAMPLE_RESULT}
              explanations={SAMPLE_EXPLANATIONS}
              isLiveScan={false}
              createdAt="2026-11-22T14:14:00Z"
              profileChangedSinceScan={true}
              onPatchIngredients={NOOP_ASYNC}
              onUndo={NOOP_ASYNC}
              onScanAnother={NOOP}
            />
          </section>
        )}

        {/* Screen 26: Sticky Mobile Score Chip */}
        {show('results_sticky_mobile_chip') && (
          <section id="results_sticky_mobile_chip" className="flex flex-col gap-2">
            <h2 className="font-label text-[14px] uppercase tracking-wider text-muted-teal font-bold">
              Screen 26: Sticky Mobile Score Chip
            </h2>
            <div className="max-w-[375px] w-full mx-auto bg-cream border border-[rgba(11,59,60,0.08)] rounded-inner overflow-hidden">
              <div
                aria-hidden="true"
                className="px-4 py-2 bg-cream border-y border-[rgba(11,59,60,0.08)] flex items-center justify-between"
              >
                <div className="inline-flex items-center gap-2.5">
                  <svg viewBox="0 0 28 28" className="w-7 h-7" aria-hidden="true">
                    <circle
                      cx="14"
                      cy="14"
                      r={10.5}
                      fill="none"
                      stroke="var(--color-deep-teal)"
                      strokeOpacity={0.2}
                      strokeWidth={3.5}
                    />
                    <circle
                      cx="14"
                      cy="14"
                      r={10.5}
                      fill="none"
                      stroke="var(--color-honey-yellow)"
                      strokeWidth={3.5}
                      strokeLinecap="round"
                      strokeDasharray="65.97"
                      strokeDashoffset="34.30"
                      transform="rotate(-90 14 14)"
                    />
                  </svg>
                  <span className="font-display text-[18px] font-bold text-deep-teal tabular-nums">
                    48
                  </span>
                  <span className="font-body text-[13px] text-muted-teal">Safety Score</span>
                </div>
                <span className="font-body text-[12px] text-muted-teal tabular-nums">
                  100 − 52 = 48
                </span>
              </div>
            </div>
          </section>
        )}
    </>
  );
}
