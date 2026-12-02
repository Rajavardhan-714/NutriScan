'use client';

import React, { useState } from 'react';
import { ScanResult, SeverityTier } from '../types';

interface SamplePreset {
  id: string;
  name: string;
  subtitle: string;
  result: ScanResult;
  explanations: Record<string, string>;
}

const SAMPLE_PRESETS: SamplePreset[] = [
  {
    id: 'yoghurt',
    name: 'Vanilla Yoghurt',
    subtitle: '16 ingredients · 5 Moderate, 6 Low, 3 Harmless',
    result: {
      score: 48,
      penalty_total: 52,
      cap_applied: false,
      allergen_alerts: [],
      incomplete_analysis: false,
      items: [
        { raw_name: 'Sugar', canonical_name: 'sugar', tier: 'Moderate', tier_applied: 'Moderate', penalty: 8, sugar_related: true, animal_derived: false, flags: [] },
        { raw_name: '1422 (From Maize)', canonical_name: '1422', tier: 'Moderate', tier_applied: 'Moderate', penalty: 8, sugar_related: false, animal_derived: false, flags: [] },
        { raw_name: 'Skim Milk', canonical_name: 'skim milk', tier: 'Low', tier_applied: 'Low', penalty: 2, allergen_tag: 'milk', sugar_related: false, animal_derived: true, flags: [] },
        { raw_name: 'Live Cultures', canonical_name: 'live cultures', tier: 'Harmless', tier_applied: 'Harmless', penalty: 0, sugar_related: false, animal_derived: false, flags: [] },
      ],
    },
    explanations: {
      sugar: 'Added refined sugar contributes free sugars and raises glycemic load when consumed frequently.',
      '1422': 'Modified maize starch (INS 1422) is a common processed thickener used for texture stability.',
      flavours: 'Unspecified flavouring blends may include synthetic or natural aroma compounds without full disclosure.',
      'skim milk': 'Standard dairy base ingredient; flagged as Milk allergen and Animal-derived.',
      gelatine: 'Animal-derived gelling protein typically sourced from collagen.',
      'live cultures': 'Beneficial probiotic fermentation cultures used to culture yoghurt.',
    },
  },
  {
    id: 'granola',
    name: 'Crunchy Granola',
    subtitle: '10 ingredients · 1 High, 3 Moderate',
    result: {
      score: 48,
      penalty_total: 52,
      cap_applied: false,
      allergen_alerts: [],
      incomplete_analysis: false,
      items: [
        { raw_name: 'Hydrogenated oil', canonical_name: 'hydrogenated oil', tier: 'High', tier_applied: 'High', penalty: 20, sugar_related: false, animal_derived: false, flags: [] },
        { raw_name: 'Honey', canonical_name: 'honey', tier: 'Moderate', tier_applied: 'Moderate', penalty: 8, sugar_related: true, animal_derived: true, flags: [] },
        { raw_name: 'Almonds', canonical_name: 'almonds', tier: 'Moderate', tier_applied: 'Moderate', penalty: 8, allergen_tag: 'tree nut', sugar_related: false, animal_derived: false, flags: [] },
        { raw_name: 'Rolled oats', canonical_name: 'rolled oats', tier: 'Low', tier_applied: 'Low', penalty: 2, sugar_related: false, animal_derived: false, flags: [] },
        { raw_name: 'Soy lecithin', canonical_name: 'soy lecithin', tier: 'Low', tier_applied: 'Low', penalty: 2, allergen_tag: 'soy', sugar_related: false, animal_derived: false, flags: [] },
      ],
    },
    explanations: {
      'hydrogenated oil': 'Industrially hardened vegetable oil associated with trans-fat formation and cardiovascular risk.',
      honey: 'Natural sweetener high in free sugars; elevates tier under Diabetic profiles.',
      almonds: 'Tree nut ingredient; flagged for Tree Nut allergy profiles.',
      'rolled oats': 'Whole-grain oat base providing dietary fiber with minimal processing.',
      'soy lecithin': 'Common plant-derived emulsifier; flagged for Soy allergy profiles.',
    },
  },
  {
    id: 'oatmilk',
    name: 'Pure Oat Drink',
    subtitle: '4 ingredients · 0 High, 0 Moderate',
    result: {
      score: 94,
      penalty_total: 6,
      cap_applied: false,
      allergen_alerts: [],
      incomplete_analysis: false,
      items: [
        { raw_name: 'Water', canonical_name: 'water', tier: 'Harmless', tier_applied: 'Harmless', penalty: 0, sugar_related: false, animal_derived: false, flags: [] },
        { raw_name: 'Organic Oats', canonical_name: 'organic oats', tier: 'Low', tier_applied: 'Low', penalty: 2, sugar_related: false, animal_derived: false, flags: [] },
        { raw_name: 'Cold-Pressed Sunflower Oil', canonical_name: 'sunflower oil', tier: 'Low', tier_applied: 'Low', penalty: 2, sugar_related: false, animal_derived: false, flags: [] },
        { raw_name: 'Sea Salt', canonical_name: 'sea salt', tier: 'Low', tier_applied: 'Low', penalty: 2, sugar_related: false, animal_derived: false, flags: [] },
      ],
    },
    explanations: {
      water: 'Primary liquid base; standard neutral ingredient.',
      'organic oats': 'Whole-grain oat base with naturally occurring beta-glucan fiber.',
      'sunflower oil': 'Small amount of plant oil used for creamy mouthfeel.',
      'sea salt': 'Trace mineral seasoning for flavor balance.',
    },
  },
];

function getTierStyles(tier: SeverityTier) {
  switch (tier) {
    case 'High':
      return { dot: 'bg-tangerine', badge: 'bg-tangerine/12 text-tangerine border-tangerine/25' };
    case 'Moderate':
      return { dot: 'bg-honey-yellow', badge: 'bg-honey-yellow/20 text-deep-teal border-honey-yellow/40' };
    case 'Harmless':
      return { dot: 'bg-leaf/40 border-[1.6px] border-leaf', badge: 'bg-leaf/10 text-deep-teal border-leaf/25' };
    default:
      return { dot: 'bg-leaf', badge: 'bg-leaf/15 text-deep-teal border-leaf/30' };
  }
}

export interface LandingShowcaseProps {
  onSelectSample: (result: ScanResult, explanations: Record<string, string>) => void;
}

export const LandingShowcase: React.FC<LandingShowcaseProps> = ({ onSelectSample }) => {
  const [activeId, setActiveId] = useState<string>(SAMPLE_PRESETS[0].id);
  const [expandedName, setExpandedName] = useState<string | null>(SAMPLE_PRESETS[0].result.items[0].canonical_name);

  const activePreset = SAMPLE_PRESETS.find((p) => p.id === activeId) ?? SAMPLE_PRESETS[0];
  const score = activePreset.result.score;
  const ringColor = score >= 75 ? '#6BBF59' : score >= 50 ? '#F2B134' : '#C7421D';
  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (score / 100) * circumference;

  const handleTabChange = (preset: SamplePreset) => {
    setActiveId(preset.id);
    setExpandedName(preset.result.items[0]?.canonical_name ?? null);
  };

  return (
    <div className="flex flex-col gap-6 w-full">
      {/* Interactive Sample Explorer */}
      <section
        aria-label="Interactive sample scans"
        className="bg-sand/75 border border-[rgba(11,59,60,0.09)] rounded-card p-5 md:p-7 flex flex-col gap-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-col gap-1">
            <span className="font-label text-[11px] uppercase tracking-[0.08em] font-semibold text-tangerine">
              Interactive Preview
            </span>
            <h2 className="font-display text-[20px] md:text-[22px] font-bold tracking-tight text-deep-teal">
              See what a scan reveals before you upload
            </h2>
          </div>

          {/* Preset Switcher Tabs */}
          <div role="tablist" aria-label="Sample products" className="flex flex-wrap gap-2">
            {SAMPLE_PRESETS.map((preset) => {
              const selected = preset.id === activePreset.id;
              return (
                <button
                  key={preset.id}
                  role="tab"
                  type="button"
                  aria-selected={selected}
                  onClick={() => handleTabChange(preset)}
                  className={`apple-button min-h-[36px] px-3.5 rounded-full font-label text-[13px] font-semibold transition-colors cursor-pointer ${
                    selected
                      ? 'bg-deep-teal text-cream shadow-sm'
                      : 'bg-cream text-deep-teal border border-[rgba(11,59,60,0.14)] hover:bg-sand'
                  }`}
                >
                  {preset.name} · {preset.result.score}
                </button>
              );
            })}
          </div>
        </div>

        {/* Preview Body */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Score Summary Card */}
          <div className="lg:col-span-4 bg-cream border border-[rgba(11,59,60,0.08)] rounded-[20px] p-5 flex flex-col justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="relative w-20 h-20 shrink-0 flex items-center justify-center">
                <svg viewBox="0 0 84 84" className="w-20 h-20 -rotate-90" aria-hidden="true">
                  <circle cx="42" cy="42" r={radius} fill="none" stroke="rgba(11,59,60,0.1)" strokeWidth="8" />
                  <circle
                    cx="42"
                    cy="42"
                    r={radius}
                    fill="none"
                    stroke={ringColor}
                    strokeWidth="8"
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={dashOffset}
                    className="transition-all duration-300"
                  />
                </svg>
                <span className="absolute font-display text-[22px] font-bold text-deep-teal tabular-nums">
                  {score}
                </span>
              </div>
              <div className="flex flex-col gap-1">
                <span className="font-display text-[17px] font-bold text-deep-teal">
                  {activePreset.name}
                </span>
                <span className="font-body text-[13px] text-muted-teal">
                  {activePreset.subtitle}
                </span>
                <span className="inline-flex w-fit items-center px-2.5 py-0.5 rounded-full bg-sand font-label text-[12px] font-semibold text-deep-teal tabular-nums">
                  100 − {activePreset.result.penalty_total} = {score}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onSelectSample(activePreset.result, activePreset.explanations)}
              className="apple-button w-full min-h-[42px] px-4 rounded-full bg-tangerine text-cream font-label text-[14px] font-semibold inline-flex items-center justify-center gap-2 hover:opacity-95 cursor-pointer"
            >
              <span>Open full breakdown</span>
              <span aria-hidden="true">→</span>
            </button>
          </div>

          {/* Clickable Sample Rows */}
          <div className="lg:col-span-8 flex flex-col gap-2">
            {activePreset.result.items.slice(0, 4).map((item) => {
              const isOpen = expandedName === item.canonical_name;
              const tier = item.tier_applied || item.tier;
              const styles = getTierStyles(tier);
              const explanation = activePreset.explanations[item.canonical_name];
              return (
                <div
                  key={item.canonical_name}
                  className="bg-cream border border-[rgba(11,59,60,0.08)] rounded-[16px] overflow-hidden"
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setExpandedName(isOpen ? null : item.canonical_name)}
                    className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-sand/40 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-wrap">
                      <span aria-hidden="true" className={`w-2.5 h-2.5 rounded-full shrink-0 ${styles.dot}`} />
                      <span className="font-label text-[14px] font-semibold text-deep-teal truncate">
                        {item.raw_name}
                      </span>
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-full border font-label text-[11px] font-semibold ${styles.badge}`}>
                        {tier}
                      </span>
                      {item.allergen_tag && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-sand font-label text-[11px] font-medium text-deep-teal">
                          {item.allergen_tag.charAt(0).toUpperCase() + item.allergen_tag.slice(1)}
                        </span>
                      )}
                    </div>
                    <span className="font-label text-[13px] font-semibold text-deep-teal tabular-nums shrink-0">
                      −{item.penalty}
                    </span>
                  </button>
                  {isOpen && explanation && (
                    <div className="px-4 pb-3 pt-1 border-t border-[rgba(11,59,60,0.06)] bg-cream/70">
                      <p className="font-body text-[13px] text-muted-teal leading-relaxed">
                        {explanation}
                      </p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 3-Card Bento Strip */}
      <section aria-label="Scoring principles" className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <article className="bg-sand/60 border border-[rgba(11,59,60,0.08)] rounded-[22px] p-5 flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-leaf" aria-hidden="true" />
            <span className="w-2.5 h-2.5 rounded-full bg-honey-yellow" aria-hidden="true" />
            <span className="w-2.5 h-2.5 rounded-full bg-tangerine" aria-hidden="true" />
            <h3 className="font-display text-[15px] font-bold text-deep-teal ml-1">
              Transparent Rules
            </h3>
          </div>
          <p className="font-body text-[13px] text-muted-teal leading-relaxed">
            Every product starts at 100. Harmless is a 0-penalty tier; Low deducts 2, Moderate deducts 8, and High deducts 20.
          </p>
        </article>

        <article className="bg-sand/60 border border-[rgba(11,59,60,0.08)] rounded-[22px] p-5 flex flex-col gap-2">
          <h3 className="font-display text-[15px] font-bold text-deep-teal">
            Personal Guardrails
          </h3>
          <p className="font-body text-[13px] text-muted-teal leading-relaxed">
            Set allergies, Diabetic sugar sensitivity, or Vegan flags in your Profile to tailor alerts.
          </p>
        </article>

        <article className="bg-sand/60 border border-[rgba(11,59,60,0.08)] rounded-[22px] p-5 flex flex-col gap-2">
          <h3 className="font-display text-[15px] font-bold text-deep-teal">
            Zero-Storage Privacy
          </h3>
          <p className="font-body text-[13px] text-muted-teal leading-relaxed">
            Label photos are processed in memory and discarded right after text extraction.
          </p>
        </article>
      </section>
    </div>
  );
};
