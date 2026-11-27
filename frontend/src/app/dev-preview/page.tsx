'use client';

import React, { useState, Suspense } from 'react';
import { notFound, useSearchParams } from 'next/navigation';
import { Alert } from '../components/ui/Alert';
import { ResultsView } from '../components/ResultsView';
import { ScorePanel } from '../components/ScorePanel';
import { IngredientList } from '../components/IngredientList';
import { IngredientRow } from '../components/IngredientRow';
import { HistoryDrawerContent } from '../components/HistoryDrawer';
import { HistoryScanItem } from '../components/HistoryRow';
import {
  ProfileDrawerContent,
  ProfileDrawerFooter,
  DEFAULT_PROFILE,
} from '../components/ProfileDrawer';
import { DietaryProfile, ParsedItem, ScanResult } from '../types';

// Exclude from production: Return 404 unless in development
function DevGuard({ children }: { children: React.ReactNode }) {
  if (process.env.NODE_ENV !== 'development') {
    notFound();
  }
  return <>{children}</>;
}

type PreviewState =
  | 'all'
  | 'header_signed_in_desktop'
  | 'header_signed_in_mobile'
  | 'scan_progress_desktop'
  | 'scan_progress_mobile'
  | 'unreadable'
  | 'file_size'
  | 'file_type'
  | 'camera_fallback'
  | 'connection_lost'
  | 'server_busy'
  | 'rate_limited'
  | 'session_expired_file'
  | 'session_expired_no_file'
  | 'signin_error'
  | 'confirmation_sent'
  | 'resend_countdown'
  | 'weak_password'
  | 'too_many_attempts'
  | 'results_skeleton'
  | 'results_default_desktop'
  | 'results_default_mobile'
  | 'results_row_expanded'
  | 'results_row_editing'
  | 'results_edit_toast'
  | 'results_row_recheck_unknown'
  | 'results_allergen_capped'
  | 'results_allergen_uncapped'
  | 'results_may_contain_true'
  | 'results_incomplete'
  | 'results_score_floor'
  | 'results_diabetic'
  | 'results_empty_list'
  | 'results_reopened_header'
  | 'results_profile_changed'
  | 'results_sticky_mobile_chip'
  | 'history_default'
  | 'history_loading'
  | 'history_empty'
  | 'history_error'
  | 'history_delete_swipe'
  | 'history_deleted_empty_undo'
  | 'profile_default'
  | 'profile_edited'
  | 'profile_saving'
  | 'profile_saved_toast'
  | 'profile_error'
  | 'profile_loading'
  | 'profile_load_failed'
  | 'profile_discard_changes';

const SAMPLE_ITEMS: ParsedItem[] = [
  { raw_name: 'Rolled oats', canonical_name: 'rolled oats', tier: 'Low', tier_applied: 'Low', penalty: 2, animal_derived: false, sugar_related: false, flags: [] },
  { raw_name: 'Cane sugar', canonical_name: 'cane sugar', tier: 'Low', tier_applied: 'Low', penalty: 2, animal_derived: false, sugar_related: true, flags: [] },
  { raw_name: 'Almonds', canonical_name: 'almonds', tier: 'Moderate', tier_applied: 'Moderate', penalty: 8, allergen_tag: 'Tree Nuts', animal_derived: false, sugar_related: false, flags: [] },
  { raw_name: 'Honey', canonical_name: 'honey', tier: 'Moderate', tier_applied: 'Moderate', penalty: 8, animal_derived: true, sugar_related: true, flags: [] },
  { raw_name: 'Soy lecithin', canonical_name: 'soy lecithin', tier: 'Low', tier_applied: 'Low', penalty: 2, allergen_tag: 'Soybeans', animal_derived: false, sugar_related: false, flags: [] },
  { raw_name: 'Dried milk', canonical_name: 'dried milk', tier: 'Moderate', tier_applied: 'Moderate', penalty: 8, allergen_tag: 'Milk', animal_derived: true, sugar_related: false, flags: [] },
  { raw_name: 'Wheat flour', canonical_name: 'wheat flour', tier: 'Low', tier_applied: 'Low', penalty: 2, allergen_tag: 'Wheat', animal_derived: false, sugar_related: false, flags: [] },
  { raw_name: 'Hydrogenated oil', canonical_name: 'hydrogenated oil', tier: 'High', tier_applied: 'High', penalty: 20, animal_derived: false, sugar_related: false, flags: [] },
  { raw_name: 'Natural flavor', canonical_name: 'natural flavor', tier: 'Unreviewed', tier_applied: 'Unreviewed', penalty: 0, animal_derived: false, sugar_related: false, flags: ['Unreviewed'] },
  { raw_name: 'Spice extract', canonical_name: 'spice extract', tier: 'Not in database', tier_applied: 'Not in database', penalty: 0, animal_derived: false, sugar_related: false, flags: ['Not in database'] },
];

const SAMPLE_RESULT: ScanResult = {
  score: 48,
  penalty_total: 52,
  cap_applied: false,
  allergen_alerts: [],
  incomplete_analysis: false,
  items: SAMPLE_ITEMS,
};

const SAMPLE_EXPLANATIONS: Record<string, string> = {
  'hydrogenated oil': 'Partially or fully hydrogenated oils are industrially hardened fats linked to trans fatty acids.',
};

const NOOP_ASYNC = async () => false;
const NOOP = () => {};

function PreviewContent() {
  const searchParams = useSearchParams();
  const stateParam = searchParams.get('state') as PreviewState | null;
  const [selectedState, setSelectedState] = useState<PreviewState>(stateParam || 'all');

  React.useEffect(() => {
    if (stateParam) {
      setSelectedState(stateParam);
    }
  }, [stateParam]);

  const states: { id: PreviewState; label: string; group: 'Header & Progress' | 'Scanner' | 'Auth' | 'Results (4a)' | 'Results (4b)' }[] = [
    { id: 'all', label: 'All States', group: 'Header & Progress' },
    { id: 'header_signed_in_desktop', label: 'Screen 3: Signed-In Header (Desktop)', group: 'Header & Progress' },
    { id: 'header_signed_in_mobile', label: 'Screen 4: Signed-In Header (Mobile)', group: 'Header & Progress' },
    { id: 'scan_progress_desktop', label: 'Screen 5: Scan Progress + Cancel (Desktop)', group: 'Header & Progress' },
    { id: 'scan_progress_mobile', label: 'Screen 6: Scan Progress + Cancel (Mobile)', group: 'Header & Progress' },
    { id: 'unreadable', label: 'Screen 7/8: Unreadable Label', group: 'Scanner' },
    { id: 'file_size', label: 'Screen 9/10: File Too Large', group: 'Scanner' },
    { id: 'file_type', label: 'Screen 9/10: Invalid File Format', group: 'Scanner' },
    { id: 'camera_fallback', label: 'Screen 9/10: Camera Fallback Notice', group: 'Scanner' },
    { id: 'connection_lost', label: 'Screen 11/12: Connection Lost', group: 'Scanner' },
    { id: 'server_busy', label: 'Screen 11/12: Server Busy', group: 'Scanner' },
    { id: 'rate_limited', label: 'Screen 11/12: Rate Limited Scans', group: 'Scanner' },
    { id: 'session_expired_file', label: 'Screen 20/21: Session Expired (With File)', group: 'Auth' },
    { id: 'session_expired_no_file', label: 'Screen 20/21: Session Expired (No File)', group: 'Auth' },
    { id: 'signin_error', label: 'Screen 16: Sign-In Error', group: 'Auth' },
    { id: 'confirmation_sent', label: 'Screen 17: Confirmation Sent', group: 'Auth' },
    { id: 'resend_countdown', label: 'Screen 18/19: Resend Countdown', group: 'Auth' },
    { id: 'weak_password', label: 'Screen 22/23: Weak Password Error', group: 'Auth' },
    { id: 'too_many_attempts', label: 'Screen 22/23: Too Many Attempts', group: 'Auth' },
    { id: 'results_skeleton', label: 'Screen 24: Results Loading Skeleton', group: 'Results (4a)' },
    { id: 'results_default_desktop', label: 'Screen 25: Results Default (Desktop)', group: 'Results (4a)' },
    { id: 'results_default_mobile', label: 'Screen 26: Results Default (Mobile)', group: 'Results (4a)' },
    { id: 'results_row_expanded', label: 'Screen 25: Expanded Row', group: 'Results (4a)' },
    { id: 'results_row_editing', label: 'Screen 36: Editing Row', group: 'Results (4a)' },
    { id: 'results_edit_toast', label: 'Screen 36: Edit & Undo Toast', group: 'Results (4a)' },
    { id: 'results_row_recheck_unknown', label: 'Screen 37/38: Row Recheck & Unknown', group: 'Results (4a)' },
    { id: 'results_allergen_capped', label: 'Screen 27: Allergen Capped (40)', group: 'Results (4b)' },
    { id: 'results_allergen_uncapped', label: 'Screen 28/29: Allergen Uncapped (31)', group: 'Results (4b)' },
    { id: 'results_may_contain_true', label: 'Screen 28/29: May Contain Allergens', group: 'Results (4b)' },
    { id: 'results_incomplete', label: 'Screen 31: Incomplete Analysis', group: 'Results (4b)' },
    { id: 'results_score_floor', label: 'Screen 32/33: Score Floor (0)', group: 'Results (4b)' },
    { id: 'results_diabetic', label: 'Screen 30: Diabetic Profile', group: 'Results (4b)' },
    { id: 'results_empty_list', label: 'Screen 34/35: Empty List', group: 'Results (4b)' },
    { id: 'results_reopened_header', label: 'Screen 39/40: Reopened Header', group: 'Results (4b)' },
    { id: 'results_profile_changed', label: 'Screen 39/40: Profile Changed Banner', group: 'Results (4b)' },
    { id: 'results_sticky_mobile_chip', label: 'Screen 26: Sticky Mobile Score Chip', group: 'Results (4b)' },
  ];

  const show = (id: PreviewState) => selectedState === 'all' || selectedState === id;

  return (
    <div className="min-h-screen bg-cream text-deep-teal font-body p-4 md:p-8">
      {/* Header */}
      <header className="max-w-[1120px] mx-auto mb-8 border-b border-deep-teal/10 pb-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <span className="font-label text-eyebrow uppercase text-muted-teal tracking-[0.14em] font-semibold">
              Dev Only Preview Harness
            </span>
            <h1 className="font-display text-[28px] md:text-[36px] font-bold text-deep-teal">
              Batch 1–3 Error & Auth States
            </h1>
          </div>
          <span className="text-[13px] bg-honey-yellow/30 text-deep-teal px-3 py-1 rounded-full font-semibold self-start">
            NODE_ENV = {process.env.NODE_ENV}
          </span>
        </div>

        {/* State Selector Tabs */}
        <nav aria-label="Preview states" className="flex flex-wrap gap-2 mt-4">
          {states.map((s) => (
            <a
              key={s.id}
              href={s.id === 'all' ? '/dev-preview' : `/dev-preview#${s.id}`}
              onClick={(e) => {
                if (selectedState !== 'all' && s.id !== 'all') {
                  setSelectedState(s.id);
                } else if (s.id === 'all') {
                  setSelectedState('all');
                }
              }}
              className={`px-3 py-1.5 rounded-full text-[13px] font-semibold transition-colors cursor-pointer ${
                selectedState === s.id
                  ? 'bg-deep-teal text-cream'
                  : 'bg-sand border border-deep-teal/10 text-deep-teal hover:bg-sand/60'
              }`}
            >
              {s.label}
            </a>
          ))}
        </nav>
      </header>

      {/* Main Preview Container */}
      <main className="max-w-[1120px] mx-auto flex flex-col gap-12">
        {/* ===================== HEADER & PROGRESS STATES ===================== */}

        {/* Screen 3: Signed-In Header (Desktop) */}
        {show('header_signed_in_desktop') && (
          <section id="header_signed_in_desktop" className="flex flex-col gap-2">
            <h2 className="font-label text-[14px] uppercase tracking-wider text-muted-teal font-bold">
              Screen 3: Home Signed In Header (Desktop - 1440px)
            </h2>
            <div className="bg-sand border border-[rgba(11,59,60,0.08)] rounded-card p-6 w-full">
              <header className="bg-cream border border-[rgba(11,59,60,0.08)] rounded-inner px-8 h-[72px] flex items-center justify-between">
                <div className="inline-flex items-center gap-2.5">
                  <svg aria-hidden="true" viewBox="0 0 24 24" className="w-6 h-6 text-deep-teal" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2" />
                    <rect x="8" y="8" width="8" height="8" rx="1.5" />
                  </svg>
                  <span className="font-display text-[20px] font-bold tracking-[-0.035em] text-deep-teal">NutriScan</span>
                </div>
                <div className="flex items-center gap-2">
                  <button type="button" aria-label="Scan history" className="w-[44px] h-[44px] rounded-full bg-cream border border-[rgba(11,59,60,0.2)] text-deep-teal inline-flex items-center justify-center">
                    <svg aria-hidden="true" viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                      <path d="M3 3v5h5" />
                      <path d="M12 7v5l3 2" />
                    </svg>
                  </button>
                  <span className="min-h-[44px] px-4 rounded-full bg-cream border border-[rgba(11,59,60,0.2)] inline-flex items-center font-label text-[14px] font-medium text-deep-teal">
                    priya.nair@fastmail.com
                  </span>
                  <button type="button" className="min-h-[44px] px-4 rounded-full bg-cream border border-[rgba(11,59,60,0.2)] text-deep-teal font-label text-[14px] font-semibold inline-flex items-center justify-center">
                    Sign Out
                  </button>
                </div>
              </header>
            </div>
          </section>
        )}

        {/* Screen 4: Signed-In Header (Mobile) */}
        {show('header_signed_in_mobile') && (
          <section id="header_signed_in_mobile" className="flex flex-col gap-2">
            <h2 className="font-label text-[14px] uppercase tracking-wider text-muted-teal font-bold">
              Screen 4: Home Signed In Header (Mobile - 375px)
            </h2>
            <div className="bg-sand border border-[rgba(11,59,60,0.08)] rounded-card p-6 max-w-[420px] mx-auto w-full">
              <header className="bg-cream border border-[rgba(11,59,60,0.08)] rounded-inner px-4 h-[72px] flex items-center justify-between gap-2">
                <div className="inline-flex items-center gap-2 shrink-0">
                  <svg aria-hidden="true" viewBox="0 0 24 24" className="w-6 h-6 text-deep-teal" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2" />
                    <rect x="8" y="8" width="8" height="8" rx="1.5" />
                  </svg>
                  <span className="font-display text-[20px] font-bold tracking-[-0.035em] text-deep-teal">NutriScan</span>
                </div>
                <div className="flex items-center gap-1.5 min-w-0">
                  <button type="button" aria-label="Scan history" className="w-[44px] h-[44px] rounded-full bg-cream border border-[rgba(11,59,60,0.2)] text-deep-teal inline-flex items-center justify-center shrink-0">
                    <svg aria-hidden="true" viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                      <path d="M3 3v5h5" />
                      <path d="M12 7v5l3 2" />
                    </svg>
                  </button>
                  <span className="min-h-[44px] min-w-0 max-w-[84px] px-2.5 rounded-full bg-cream border border-[rgba(11,59,60,0.2)] inline-flex items-center">
                    <span className="font-label text-[13px] font-medium text-deep-teal truncate">priya.nair@fastmail.com</span>
                  </span>
                  <button type="button" className="min-h-[44px] px-3 rounded-full bg-cream border border-[rgba(11,59,60,0.2)] text-deep-teal font-label text-[13px] font-semibold inline-flex items-center justify-center shrink-0 whitespace-nowrap">
                    Sign Out
                  </button>
                </div>
              </header>
            </div>
          </section>
        )}

        {/* Screen 5: Scan Progress + Cancel (Desktop) */}
        {show('scan_progress_desktop') && (
          <section id="scan_progress_desktop" className="flex flex-col gap-2">
            <h2 className="font-label text-[14px] uppercase tracking-wider text-muted-teal font-bold">
              Screen 5: Scan In Progress with Cancel (Desktop - 1440px)
            </h2>
            <div className="bg-sand border border-[rgba(11,59,60,0.08)] rounded-card p-7 max-w-2xl mx-auto w-full">
              <div className="rounded-inner bg-cream border border-[rgba(11,59,60,0.08)] p-6 flex flex-col gap-4">
                <div className="flex items-center justify-between">
                  <span className="font-display text-[20px] font-bold tracking-[-0.035em] text-deep-teal">Reading your label</span>
                  <span className="font-label text-[13px] font-semibold text-muted-teal tabular-nums">Step 2 of 3</span>
                </div>

                <ol className="flex flex-col gap-3 pt-1">
                  <li className="flex items-center gap-3">
                    <span className="w-7 h-7 rounded-full bg-leaf/20 border border-leaf text-deep-teal inline-flex items-center justify-center shrink-0">
                      <svg aria-hidden="true" viewBox="0 0 24 24" className="w-4 h-4 text-leaf" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M20 6 9 17l-5-5" />
                      </svg>
                    </span>
                    <span className="font-label text-[15px] font-semibold text-deep-teal">Photograph the label</span>
                  </li>
                  <li className="flex items-center gap-3">
                    <span className="w-7 h-7 rounded-full bg-sand border-2 border-tangerine inline-flex items-center justify-center shrink-0">
                      <span className="w-2 h-2 rounded-full bg-tangerine" />
                    </span>
                    <span className="font-label text-[15px] font-bold text-deep-teal">Rules score each ingredient, 0 to 100</span>
                  </li>
                  <li className="flex items-center gap-3">
                    <span className="w-7 h-7 rounded-full bg-cream border border-[rgba(11,59,60,0.2)] text-muted-teal inline-flex items-center justify-center shrink-0 font-label text-[12px] font-semibold tabular-nums">
                      3
                    </span>
                    <span className="font-label text-[15px] font-medium text-muted-teal">The AI explains flags. It never scores.</span>
                  </li>
                </ol>

                <div className="pt-2">
                  <button type="button" className="min-h-[44px] px-6 rounded-full bg-cream border border-[rgba(11,59,60,0.2)] text-deep-teal font-label text-[15px] font-semibold inline-flex items-center justify-center hover:bg-sand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tangerine">
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Screen 6: Scan Progress + Cancel (Mobile) */}
        {show('scan_progress_mobile') && (
          <section id="scan_progress_mobile" className="flex flex-col gap-2">
            <h2 className="font-label text-[14px] uppercase tracking-wider text-muted-teal font-bold">
              Screen 6: Scan In Progress with Cancel (Mobile - 375px)
            </h2>
            <div className="bg-sand border border-[rgba(11,59,60,0.08)] rounded-card p-5 max-w-[420px] mx-auto w-full">
              <div className="rounded-inner bg-cream border border-[rgba(11,59,60,0.08)] p-5 flex flex-col gap-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-[20px] font-bold tracking-[-0.035em] text-deep-teal">Reading your label</span>
                  <span className="font-label text-[12px] font-semibold text-muted-teal tabular-nums shrink-0">Step 2 of 3</span>
                </div>

                <ol className="flex flex-col gap-3">
                  <li className="flex items-center gap-3">
                    <span className="w-7 h-7 rounded-full bg-leaf/20 border border-leaf text-deep-teal inline-flex items-center justify-center shrink-0">
                      <svg aria-hidden="true" viewBox="0 0 24 24" className="w-4 h-4 text-leaf" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M20 6 9 17l-5-5" />
                      </svg>
                    </span>
                    <span className="font-label text-[15px] font-semibold text-deep-teal">Photograph the label</span>
                  </li>
                  <li className="flex items-center gap-3">
                    <span className="w-7 h-7 rounded-full bg-sand border-2 border-tangerine inline-flex items-center justify-center shrink-0">
                      <span className="w-2 h-2 rounded-full bg-tangerine" />
                    </span>
                    <span className="font-label text-[15px] font-bold text-deep-teal">Rules score each ingredient, 0 to 100</span>
                  </li>
                  <li className="flex items-center gap-3">
                    <span className="w-7 h-7 rounded-full bg-cream border border-[rgba(11,59,60,0.2)] text-muted-teal inline-flex items-center justify-center shrink-0 font-label text-[12px] font-semibold tabular-nums">
                      3
                    </span>
                    <span className="font-label text-[15px] font-medium text-muted-teal">The AI explains flags. It never scores.</span>
                  </li>
                </ol>

                <button type="button" className="w-full min-h-[44px] px-6 rounded-full bg-cream border border-[rgba(11,59,60,0.2)] text-deep-teal font-label text-[15px] font-semibold inline-flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tangerine">
                  Cancel
                </button>
              </div>
            </div>
          </section>
        )}

        {/* ===================== SCANNER STATES ===================== */}

        {/* 1. Unreadable Label */}
        {show('unreadable') && (
          <section id="unreadable" className="flex flex-col gap-2">
            <h2 className="font-label text-[14px] uppercase tracking-wider text-muted-teal font-bold">
              Screen 7/8: Unreadable Label (retake_prompt)
            </h2>
            <article className="bg-sand border border-[rgba(11,59,60,0.08)] rounded-card p-6 md:p-8 flex flex-col items-center text-center gap-6 max-w-xl mx-auto w-full">
              <div className="w-16 h-16 rounded-inner bg-cream border border-[rgba(11,59,60,0.08)] flex items-center justify-center text-deep-teal">
                <svg aria-hidden="true" viewBox="0 0 48 48" className="w-10 h-10" fill="none" stroke="currentColor" strokeWidth="2">
                  <rect x="10" y="6" width="28" height="36" rx="4" />
                  <line x1="16" y1="15" x2="32" y2="15" strokeDasharray="2 3" />
                  <line x1="16" y1="22" x2="30" y2="22" strokeDasharray="2 3" />
                  <line x1="16" y1="29" x2="26" y2="29" strokeDasharray="3 3" />
                  <path d="M8 38 40 10" className="stroke-tangerine" strokeWidth="2.5" />
                </svg>
              </div>
              <div className="flex flex-col gap-2 max-w-[38ch]">
                <h3 className="font-display text-[24px] md:text-[28px] font-bold tracking-tight text-deep-teal">
                  We couldn&apos;t read this label
                </h3>
                <p className="font-body text-[15px] md:text-[17px] text-muted-teal leading-relaxed">
                  Try a clearer, well-lit photo of the ingredient list.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                <button type="button" className="min-h-[48px] px-7 rounded-full bg-tangerine text-cream font-label text-[16px] md:text-[19px] font-semibold inline-flex items-center justify-center">
                  Try again
                </button>
                <button type="button" className="min-h-[48px] px-7 rounded-full bg-cream border border-[rgba(11,59,60,0.2)] text-deep-teal font-label text-[15px] md:text-[16px] font-semibold inline-flex items-center justify-center">
                  Upload Image
                </button>
              </div>
            </article>
          </section>
        )}

        {/* 2. File Too Large */}
        {show('file_size') && (
          <section id="file_size" className="flex flex-col gap-2">
            <h2 className="font-label text-[14px] uppercase tracking-wider text-muted-teal font-bold">
              Screen 9/10: File Too Large Error (&gt; 10 MB)
            </h2>
            <div className="bg-sand border border-[rgba(11,59,60,0.08)] rounded-card p-6 max-w-xl mx-auto w-full">
              <Alert variant="tangerine">
                That image is too large. Choose one under 10 MB.
              </Alert>
            </div>
          </section>
        )}

        {/* 3. Invalid File Format */}
        {show('file_type') && (
          <section id="file_type" className="flex flex-col gap-2">
            <h2 className="font-label text-[14px] uppercase tracking-wider text-muted-teal font-bold">
              Screen 9/10: Unsupported File Type Error
            </h2>
            <div className="bg-sand border border-[rgba(11,59,60,0.08)] rounded-card p-6 max-w-xl mx-auto w-full">
              <Alert variant="tangerine">
                That file isn&apos;t an image.
              </Alert>
            </div>
          </section>
        )}

        {/* 4. Camera Fallback */}
        {show('camera_fallback') && (
          <section id="camera_fallback" className="flex flex-col gap-2">
            <h2 className="font-label text-[14px] uppercase tracking-wider text-muted-teal font-bold">
              Screen 9/10: Camera Fallback to Upload Image
            </h2>
            <div className="bg-sand border border-[rgba(11,59,60,0.08)] rounded-card p-6 max-w-xl mx-auto w-full flex flex-col gap-4">
              <Alert variant="info">
                Camera access unavailable. You can upload an image from your device instead.
              </Alert>
              <div className="flex justify-center">
                <button type="button" className="min-h-[48px] px-7 rounded-full bg-cream border border-[rgba(11,59,60,0.2)] text-deep-teal font-label text-[16px] font-semibold inline-flex items-center justify-center gap-2">
                  <svg aria-hidden="true" viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M12 16V4m0 0-4 4m4-4 4 4" /><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" /></svg>
                  Upload Image
                </button>
              </div>
            </div>
          </section>
        )}

        {/* 5. Connection Lost */}
        {show('connection_lost') && (
          <section id="connection_lost" className="flex flex-col gap-2">
            <h2 className="font-label text-[14px] uppercase tracking-wider text-muted-teal font-bold">
              Screen 11/12: Connection Lost Error
            </h2>
            <div className="bg-sand border border-[rgba(11,59,60,0.08)] rounded-card p-6 max-w-xl mx-auto w-full">
              <Alert
                variant="tangerine"
                action={
                  <button type="button" className="min-h-[36px] px-4 rounded-full bg-cream border border-[rgba(11,59,60,0.2)] font-label text-[13px] font-semibold text-deep-teal hover:bg-sand">
                    Try again
                  </button>
                }
              >
                Connection lost. Check your network and try again.
              </Alert>
            </div>
          </section>
        )}

        {/* 6. Server Busy */}
        {show('server_busy') && (
          <section id="server_busy" className="flex flex-col gap-2">
            <h2 className="font-label text-[14px] uppercase tracking-wider text-muted-teal font-bold">
              Screen 11/12: Server Busy Error
            </h2>
            <div className="bg-sand border border-[rgba(11,59,60,0.08)] rounded-card p-6 max-w-xl mx-auto w-full">
              <Alert
                variant="tangerine"
                action={
                  <button type="button" className="min-h-[36px] px-4 rounded-full bg-cream border border-[rgba(11,59,60,0.2)] font-label text-[13px] font-semibold text-deep-teal hover:bg-sand">
                    Try again
                  </button>
                }
              >
                Analysis is taking longer than usual. Please try again in a moment.
              </Alert>
            </div>
          </section>
        )}

        {/* 7. Rate Limited */}
        {show('rate_limited') && (
          <section id="rate_limited" className="flex flex-col gap-2">
            <h2 className="font-label text-[14px] uppercase tracking-wider text-muted-teal font-bold">
              Screen 11/12: Rate Limited Scans
            </h2>
            <div className="bg-sand border border-[rgba(11,59,60,0.08)] rounded-card p-6 max-w-xl mx-auto w-full">
              <Alert variant="tangerine">
                Too many scans. Please wait a minute before scanning another label.
              </Alert>
            </div>
          </section>
        )}

        {/* ===================== AUTH STATES ===================== */}

        {/* 8. Session Expired (With File) */}
        {show('session_expired_file') && (
          <section id="session_expired_file" className="flex flex-col gap-2">
            <h2 className="font-label text-[14px] uppercase tracking-wider text-muted-teal font-bold">
              Screen 20/21: Session Expired (With Photo Kept)
            </h2>
            <div className="bg-sand border border-[rgba(11,59,60,0.08)] rounded-card p-6 max-w-[420px] mx-auto w-full flex flex-col gap-4">
              <Alert variant="tangerine">
                Your session expired. Sign in to continue.
              </Alert>
              <div className="p-1 rounded-full bg-cream border border-[rgba(11,59,60,0.2)] flex">
                <span className="flex-1 py-1.5 text-center text-[13px] font-semibold bg-deep-teal text-cream rounded-full">Sign In</span>
                <span className="flex-1 py-1.5 text-center text-[13px] font-semibold text-deep-teal">Create Account</span>
              </div>
              <p className="font-body text-[14px] text-muted-teal -mt-2">
                Your photo is kept so you can retry.
              </p>
              <div className="pt-2 border-t border-[rgba(11,59,60,0.08)]">
                <p className="text-xs text-muted-teal mb-2 font-medium">Home Page Retry Banner (After re-sign in):</p>
                <Alert variant="honey-yellow" action={<button type="button" className="font-label text-[13px] font-bold text-cream bg-tangerine px-4 py-1.5 rounded-full shadow-sm">Retry scan</button>}>
                  Your photo is kept so you can retry.
                </Alert>
              </div>
            </div>
          </section>
        )}

        {/* 9. Session Expired (No File) */}
        {show('session_expired_no_file') && (
          <section id="session_expired_no_file" className="flex flex-col gap-2">
            <h2 className="font-label text-[14px] uppercase tracking-wider text-muted-teal font-bold">
              Screen 20/21: Session Expired (No Photo Kept - History/Profile 401)
            </h2>
            <div className="bg-sand border border-[rgba(11,59,60,0.08)] rounded-card p-6 max-w-[420px] mx-auto w-full flex flex-col gap-4">
              <Alert variant="tangerine">
                Your session expired. Sign in to continue.
              </Alert>
              <div className="p-1 rounded-full bg-cream border border-[rgba(11,59,60,0.2)] flex">
                <span className="flex-1 py-1.5 text-center text-[13px] font-semibold bg-deep-teal text-cream rounded-full">Sign In</span>
                <span className="flex-1 py-1.5 text-center text-[13px] font-semibold text-deep-teal">Create Account</span>
              </div>
            </div>
          </section>
        )}

        {/* 10. Sign-In Error */}
        {show('signin_error') && (
          <section id="signin_error" className="flex flex-col gap-2">
            <h2 className="font-label text-[14px] uppercase tracking-wider text-muted-teal font-bold">
              Screen 16: Invalid Credentials Sign-In Error
            </h2>
            <div className="bg-sand border border-[rgba(11,59,60,0.08)] rounded-card p-6 max-w-[420px] mx-auto w-full flex flex-col gap-4">
              <Alert variant="tangerine">
                Invalid email or password. Please try again.
              </Alert>
            </div>
          </section>
        )}

        {/* 11. Confirmation Sent */}
        {show('confirmation_sent') && (
          <section id="confirmation_sent" className="flex flex-col gap-2">
            <h2 className="font-label text-[14px] uppercase tracking-wider text-muted-teal font-bold">
              Screen 17: Account Created - Check Your Email
            </h2>
            <div className="bg-sand border border-[rgba(11,59,60,0.08)] rounded-card p-6 max-w-[420px] mx-auto w-full flex flex-col gap-4">
              <Alert variant="leaf">
                <span className="font-bold">Check your email.</span> We sent a confirmation link to finish creating your account.
              </Alert>
            </div>
          </section>
        )}

        {/* 12. Resend Countdown */}
        {show('resend_countdown') && (
          <section id="resend_countdown" className="flex flex-col gap-2">
            <h2 className="font-label text-[14px] uppercase tracking-wider text-muted-teal font-bold">
              Screen 18/19: Email Not Confirmed with Resend Countdown
            </h2>
            <div className="bg-sand border border-[rgba(11,59,60,0.08)] rounded-card p-6 max-w-[420px] mx-auto w-full flex flex-col gap-4">
              <Alert variant="honey-yellow">
                Please confirm your email before signing in.
              </Alert>
              <div className="flex items-center justify-between text-[14px]">
                <span className="text-muted-teal">Didn&apos;t receive it?</span>
                <span className="font-label font-semibold text-muted-teal">
                  Resend in 48s
                </span>
              </div>
            </div>
          </section>
        )}

        {/* 13. Weak Password */}
        {show('weak_password') && (
          <section id="weak_password" className="flex flex-col gap-2">
            <h2 className="font-label text-[14px] uppercase tracking-wider text-muted-teal font-bold">
              Screen 22/23: Weak Password Validation Warning
            </h2>
            <div className="bg-sand border border-[rgba(11,59,60,0.08)] rounded-card p-6 max-w-[420px] mx-auto w-full flex flex-col gap-4">
              <Alert variant="honey-yellow">
                That password is too short. Use at least 8 characters.
              </Alert>
            </div>
          </section>
        )}

        {/* 14. Too Many Attempts */}
        {show('too_many_attempts') && (
          <section id="too_many_attempts" className="flex flex-col gap-2">
            <h2 className="font-label text-[14px] uppercase tracking-wider text-muted-teal font-bold">
              Screen 22/23: Too Many Sign-In Attempts (Rate Limited)
            </h2>
            <div className="bg-sand border border-[rgba(11,59,60,0.08)] rounded-card p-6 max-w-[420px] mx-auto w-full flex flex-col gap-4">
              <Alert variant="tangerine">
                Too many attempts. Try again in a minute.
              </Alert>
            </div>
          </section>
        )}

        {/* ===================== BATCH 4A RESULTS STATES ===================== */}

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

        {/* Screen 36: Edit & Undo Toast */}
        {show('results_edit_toast') && (
          <section id="results_edit_toast" className="flex flex-col gap-2">
            <h2 className="font-label text-[14px] uppercase tracking-wider text-muted-teal font-bold">
              Screen 36: Edit &amp; Undo Toast
            </h2>
            <div className="bg-sand border border-[rgba(11,59,60,0.08)] rounded-card p-6 max-w-[420px] mx-auto w-full flex justify-center">
              <div
                role="status"
                className="rounded-full bg-deep-teal text-cream px-5 py-2.5 flex items-center gap-4 border border-cream/15"
              >
                <span className="font-label text-[15px] font-medium">Updated.</span>
                <button
                  type="button"
                  className="min-h-[44px] px-2 font-label text-[15px] font-semibold text-cream underline underline-offset-4 rounded-full"
                >
                  Undo
                </button>
              </div>
            </div>
          </section>
        )}

        {/* Screen 37/38: Row Recheck & Unknown */}
        {show('results_row_recheck_unknown') && (
          <section id="results_row_recheck_unknown" className="flex flex-col gap-2">
            <h2 className="font-label text-[14px] uppercase tracking-wider text-muted-teal font-bold">
              Screen 37/38: Row Recheck &amp; Unknown
            </h2>
            <ul className="max-w-[700px] w-full mx-auto flex flex-col gap-2.5">
              <IngredientRow
                item={{
                  raw_name: 'Sunflower lecithin',
                  canonical_name: 'sunflower lecithin',
                  tier: 'Low',
                  tier_applied: 'Low',
                  penalty: 2,
                  animal_derived: false,
                  sugar_related: false,
                  flags: [],
                }}
                isExpanded={false}
                isEditing={false}
                isRechecking={true}
                canRemove={true}
                isMutating={true}
                onToggleExpand={NOOP}
                onStartEdit={NOOP}
                onCancelEdit={NOOP}
                onSaveEdit={NOOP}
                onRemove={NOOP}
              />
              <IngredientRow
                item={{
                  raw_name: 'Monkfruit blend',
                  canonical_name: 'monkfruit blend',
                  tier: 'Not in database',
                  tier_applied: 'Not in database',
                  penalty: 0,
                  animal_derived: false,
                  sugar_related: false,
                  flags: ['Not in database'],
                }}
                isExpanded={false}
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

        {/* ===================== BATCH 5: HISTORY DRAWER STATES ===================== */}

        {/* Screen 41/42: History Default (Desktop & Mobile) */}
        {show('history_default') && (() => {
          const now = new Date();
          const todayIso = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 14, 14).toISOString();
          const yesterdayIso = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 18, 40).toISOString();
          const earlierIso = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 3, 16, 52).toISOString();
          const sampleHistory: HistoryScanItem[] = [
            {
              scan_id: 'hist-1',
              created_at: todayIso,
              status: 'completed',
              score: 48,
              ingredient_count: 10,
              allergen_alerts: ['Milk'],
            },
            {
              scan_id: 'hist-2',
              created_at: yesterdayIso,
              status: 'completed',
              score: 72,
              ingredient_count: 1,
              allergen_alerts: [],
            },
            {
              scan_id: 'hist-3',
              created_at: earlierIso,
              status: 'completed',
              score: 31,
              ingredient_count: 14,
              allergen_alerts: [],
            },
          ];
          return (
            <section id="history_default" className="flex flex-col gap-2">
              <h2 className="font-label text-[14px] uppercase tracking-wider text-muted-teal font-bold">
                Screen 41/42: History Default (Today, Yesterday, Earlier this week)
              </h2>
              <div className="bg-sand border border-[rgba(11,59,60,0.08)] rounded-card p-6 max-w-[440px] mx-auto w-full">
                <HistoryDrawerContent
                  items={sampleHistory}
                  loading={false}
                  error={null}
                  deleteError={null}
                  swipedScanId={null}
                  onSwipeOpenChange={NOOP}
                  onRetry={NOOP}
                  onScanLabel={NOOP}
                  onSelectScan={NOOP}
                  onRequestDelete={NOOP}
                  onSwipeDelete={NOOP}
                />
              </div>
            </section>
          );
        })()}

        {/* Screen 43: History Loading */}
        {show('history_loading') && (
          <section id="history_loading" className="flex flex-col gap-2">
            <h2 className="font-label text-[14px] uppercase tracking-wider text-muted-teal font-bold">
              Screen 43: History Loading Skeleton
            </h2>
            <div className="bg-sand border border-[rgba(11,59,60,0.08)] rounded-card p-6 max-w-[440px] mx-auto w-full">
              <HistoryDrawerContent
                items={[]}
                loading={true}
                error={null}
                deleteError={null}
                swipedScanId={null}
                onSwipeOpenChange={NOOP}
                onRetry={NOOP}
                onScanLabel={NOOP}
                onSelectScan={NOOP}
                onRequestDelete={NOOP}
                onSwipeDelete={NOOP}
              />
            </div>
          </section>
        )}

        {/* Screen 44: History Empty */}
        {show('history_empty') && (
          <section id="history_empty" className="flex flex-col gap-2">
            <h2 className="font-label text-[14px] uppercase tracking-wider text-muted-teal font-bold">
              Screen 44: History Empty State
            </h2>
            <div className="bg-sand border border-[rgba(11,59,60,0.08)] rounded-card p-6 max-w-[440px] mx-auto w-full">
              <HistoryDrawerContent
                items={[]}
                loading={false}
                error={null}
                deleteError={null}
                swipedScanId={null}
                onSwipeOpenChange={NOOP}
                onRetry={NOOP}
                onScanLabel={NOOP}
                onSelectScan={NOOP}
                onRequestDelete={NOOP}
                onSwipeDelete={NOOP}
              />
            </div>
          </section>
        )}

        {/* Screen 45: History Error */}
        {show('history_error') && (
          <section id="history_error" className="flex flex-col gap-2">
            <h2 className="font-label text-[14px] uppercase tracking-wider text-muted-teal font-bold">
              Screen 45: History Error State
            </h2>
            <div className="bg-sand border border-[rgba(11,59,60,0.08)] rounded-card p-6 max-w-[440px] mx-auto w-full">
              <HistoryDrawerContent
                items={[]}
                loading={false}
                error="Couldn't load your history."
                deleteError={null}
                swipedScanId={null}
                onSwipeOpenChange={NOOP}
                onRetry={NOOP}
                onScanLabel={NOOP}
                onSelectScan={NOOP}
                onRequestDelete={NOOP}
                onSwipeDelete={NOOP}
              />
            </div>
          </section>
        )}

        {/* Screen 49: History Swipe-Left Delete Revealed */}
        {show('history_delete_swipe') && (() => {
          const sampleSwipe: HistoryScanItem[] = [
            {
              scan_id: 'swipe-1',
              created_at: new Date().toISOString(),
              status: 'completed',
              score: 72,
              ingredient_count: 6,
              allergen_alerts: [],
            },
          ];
          return (
            <section id="history_delete_swipe" className="flex flex-col gap-2">
              <h2 className="font-label text-[14px] uppercase tracking-wider text-muted-teal font-bold">
                Screen 49: History Swipe-Left Delete Action
              </h2>
              <div className="bg-sand border border-[rgba(11,59,60,0.08)] rounded-card p-6 max-w-[440px] mx-auto w-full">
                <HistoryDrawerContent
                  items={sampleSwipe}
                  loading={false}
                  error={null}
                  deleteError={null}
                  swipedScanId="swipe-1"
                  onSwipeOpenChange={NOOP}
                  onRetry={NOOP}
                  onScanLabel={NOOP}
                  onSelectScan={NOOP}
                  onRequestDelete={NOOP}
                  onSwipeDelete={NOOP}
                />
              </div>
            </section>
          );
        })()}

        {/* Screen 50/51: History Deleted Empty + Undo Toast */}
        {show('history_deleted_empty_undo') && (
          <section id="history_deleted_empty_undo" className="flex flex-col gap-2">
            <h2 className="font-label text-[14px] uppercase tracking-wider text-muted-teal font-bold">
              Screen 50/51: History Deleted Empty + Undo Toast
            </h2>
            <div className="bg-sand border border-[rgba(11,59,60,0.08)] rounded-card p-6 max-w-[440px] mx-auto w-full flex flex-col gap-4">
              <HistoryDrawerContent
                items={[]}
                loading={false}
                error={null}
                deleteError={null}
                swipedScanId={null}
                onSwipeOpenChange={NOOP}
                onRetry={NOOP}
                onScanLabel={NOOP}
                onSelectScan={NOOP}
                onRequestDelete={NOOP}
                onSwipeDelete={NOOP}
              />
              <div className="bg-deep-teal text-cream rounded-full px-5 py-3 flex items-center justify-between gap-4 shadow-lg">
                <span className="font-body text-[14px] font-medium">Scan deleted.</span>
                <span className="font-label text-[14px] font-semibold text-tangerine">Undo</span>
              </div>
            </div>
          </section>
        )}

        {/* ===================== BATCH 6: PROFILE DRAWER STATES ===================== */}

        {/* Screen 52/53: Profile Default (Nothing Selected, Save Disabled) */}
        {show('profile_default') && (
          <section id="profile_default" className="flex flex-col gap-2">
            <h2 className="font-label text-[14px] uppercase tracking-wider text-muted-teal font-bold">
              Screen 52/53: Profile Default (Nothing Selected, Save Disabled)
            </h2>
            <div className="bg-sand border border-[rgba(11,59,60,0.08)] rounded-card p-6 max-w-[440px] mx-auto w-full flex flex-col gap-5">
              <div className="border-b border-[rgba(11,59,60,0.08)] pb-4">
                <h3 className="font-display text-[22px] font-bold tracking-[-0.035em] text-deep-teal">Profile</h3>
                <p className="font-body text-[14px] text-muted-teal truncate">priya.nair@fastmail.com</p>
              </div>
              <ProfileDrawerContent
                profile={DEFAULT_PROFILE}
                isLoading={false}
                loadError={null}
                saveError={null}
                isSaving={false}
                isDirty={false}
                onToggleDiabetic={NOOP}
                onToggleVegan={NOOP}
                onToggleAllergy={NOOP}
                onRetryLoad={NOOP}
              />
              <div className="border-t border-[rgba(11,59,60,0.08)] pt-4">
                <ProfileDrawerFooter
                  isLoading={false}
                  loadError={null}
                  isDirty={false}
                  isSaving={false}
                  onSave={NOOP}
                  onSignOut={NOOP}
                />
              </div>
            </div>
          </section>
        )}

        {/* Screen 55: Profile Edited (Diabetic On, Milk & Tree Nuts Selected, Save Enabled) */}
        {show('profile_edited') && (() => {
          const editedProfile: DietaryProfile = {
            allergies: ['milk', 'tree nuts'],
            is_diabetic: true,
            is_vegan: false,
          };
          return (
            <section id="profile_edited" className="flex flex-col gap-2">
              <h2 className="font-label text-[14px] uppercase tracking-wider text-muted-teal font-bold">
                Screen 55: Profile Edited (Save Enabled)
              </h2>
              <div className="bg-sand border border-[rgba(11,59,60,0.08)] rounded-card p-6 max-w-[440px] mx-auto w-full flex flex-col gap-5">
                <ProfileDrawerContent
                  profile={editedProfile}
                  isLoading={false}
                  loadError={null}
                  saveError={null}
                  isSaving={false}
                  isDirty={true}
                  onToggleDiabetic={NOOP}
                  onToggleVegan={NOOP}
                  onToggleAllergy={NOOP}
                  onRetryLoad={NOOP}
                />
                <div className="border-t border-[rgba(11,59,60,0.08)] pt-4">
                  <ProfileDrawerFooter
                    isLoading={false}
                    loadError={null}
                    isDirty={true}
                    isSaving={false}
                    onSave={NOOP}
                    onSignOut={NOOP}
                  />
                </div>
              </div>
            </section>
          );
        })()}

        {/* Screen 56: Profile Saving */}
        {show('profile_saving') && (() => {
          const savingProfile: DietaryProfile = {
            allergies: ['milk', 'tree nuts'],
            is_diabetic: true,
            is_vegan: false,
          };
          return (
            <section id="profile_saving" className="flex flex-col gap-2">
              <h2 className="font-label text-[14px] uppercase tracking-wider text-muted-teal font-bold">
                Screen 56: Profile Saving (In-Flight)
              </h2>
              <div className="bg-sand border border-[rgba(11,59,60,0.08)] rounded-card p-6 max-w-[440px] mx-auto w-full flex flex-col gap-5">
                <ProfileDrawerContent
                  profile={savingProfile}
                  isLoading={false}
                  loadError={null}
                  saveError={null}
                  isSaving={true}
                  isDirty={true}
                  onToggleDiabetic={NOOP}
                  onToggleVegan={NOOP}
                  onToggleAllergy={NOOP}
                  onRetryLoad={NOOP}
                />
                <div className="border-t border-[rgba(11,59,60,0.08)] pt-4">
                  <ProfileDrawerFooter
                    isLoading={false}
                    loadError={null}
                    isDirty={true}
                    isSaving={true}
                    onSave={NOOP}
                    onSignOut={NOOP}
                  />
                </div>
              </div>
            </section>
          );
        })()}

        {/* Screen 57: Profile Saved Toast */}
        {show('profile_saved_toast') && (() => {
          const savedProfile: DietaryProfile = {
            allergies: ['milk', 'tree nuts'],
            is_diabetic: true,
            is_vegan: false,
          };
          return (
            <section id="profile_saved_toast" className="flex flex-col gap-2">
              <h2 className="font-label text-[14px] uppercase tracking-wider text-muted-teal font-bold">
                Screen 57: Profile Saved Toast
              </h2>
              <div className="bg-sand border border-[rgba(11,59,60,0.08)] rounded-card p-6 max-w-[440px] mx-auto w-full flex flex-col gap-5">
                <ProfileDrawerContent
                  profile={savedProfile}
                  isLoading={false}
                  loadError={null}
                  saveError={null}
                  isSaving={false}
                  isDirty={false}
                  onToggleDiabetic={NOOP}
                  onToggleVegan={NOOP}
                  onToggleAllergy={NOOP}
                  onRetryLoad={NOOP}
                />
                <div className="border-t border-[rgba(11,59,60,0.08)] pt-4">
                  <ProfileDrawerFooter
                    isLoading={false}
                    loadError={null}
                    isDirty={false}
                    isSaving={false}
                    onSave={NOOP}
                    onSignOut={NOOP}
                  />
                </div>
                <div className="bg-deep-teal text-cream rounded-full px-5 py-3 flex items-center justify-center gap-2.5 shadow-lg">
                  <svg aria-hidden="true" viewBox="0 0 24 24" className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M20 6 9 17l-5-5" />
                  </svg>
                  <span className="font-label text-[15px] font-semibold">Profile saved</span>
                </div>
              </div>
            </section>
          );
        })()}

        {/* Screen 58: Profile Save Error */}
        {show('profile_error') && (() => {
          const errorProfile: DietaryProfile = {
            allergies: ['milk', 'tree nuts'],
            is_diabetic: true,
            is_vegan: false,
          };
          return (
            <section id="profile_error" className="flex flex-col gap-2">
              <h2 className="font-label text-[14px] uppercase tracking-wider text-muted-teal font-bold">
                Screen 58: Profile Save Error
              </h2>
              <div className="bg-sand border border-[rgba(11,59,60,0.08)] rounded-card p-6 max-w-[440px] mx-auto w-full flex flex-col gap-5">
                <ProfileDrawerContent
                  profile={errorProfile}
                  isLoading={false}
                  loadError={null}
                  saveError="Couldn't save your profile. Try again."
                  isSaving={false}
                  isDirty={true}
                  onToggleDiabetic={NOOP}
                  onToggleVegan={NOOP}
                  onToggleAllergy={NOOP}
                  onRetryLoad={NOOP}
                />
                <div className="border-t border-[rgba(11,59,60,0.08)] pt-4">
                  <ProfileDrawerFooter
                    isLoading={false}
                    loadError={null}
                    isDirty={true}
                    isSaving={false}
                    onSave={NOOP}
                    onSignOut={NOOP}
                  />
                </div>
              </div>
            </section>
          );
        })()}

        {/* Screen 54: Profile Loading Skeleton */}
        {show('profile_loading') && (
          <section id="profile_loading" className="flex flex-col gap-2">
            <h2 className="font-label text-[14px] uppercase tracking-wider text-muted-teal font-bold">
              Screen 54: Profile Loading Skeleton
            </h2>
            <div className="bg-sand border border-[rgba(11,59,60,0.08)] rounded-card p-6 max-w-[440px] mx-auto w-full flex flex-col gap-5">
              <ProfileDrawerContent
                profile={DEFAULT_PROFILE}
                isLoading={true}
                loadError={null}
                saveError={null}
                isSaving={false}
                isDirty={false}
                onToggleDiabetic={NOOP}
                onToggleVegan={NOOP}
                onToggleAllergy={NOOP}
                onRetryLoad={NOOP}
              />
              <div className="border-t border-[rgba(11,59,60,0.08)] pt-4">
                <ProfileDrawerFooter
                  isLoading={true}
                  loadError={null}
                  isDirty={false}
                  isSaving={false}
                  onSave={NOOP}
                  onSignOut={NOOP}
                />
              </div>
            </div>
          </section>
        )}

        {/* Screen 59/60: Profile Load Failed */}
        {show('profile_load_failed') && (
          <section id="profile_load_failed" className="flex flex-col gap-2">
            <h2 className="font-label text-[14px] uppercase tracking-wider text-muted-teal font-bold">
              Screen 59/60: Profile Load Failed
            </h2>
            <div className="bg-sand border border-[rgba(11,59,60,0.08)] rounded-card p-6 max-w-[440px] mx-auto w-full flex flex-col gap-5">
              <ProfileDrawerContent
                profile={DEFAULT_PROFILE}
                isLoading={false}
                loadError="Couldn't load your profile."
                saveError={null}
                isSaving={false}
                isDirty={false}
                onToggleDiabetic={NOOP}
                onToggleVegan={NOOP}
                onToggleAllergy={NOOP}
                onRetryLoad={NOOP}
              />
              <div className="border-t border-[rgba(11,59,60,0.08)] pt-4">
                <ProfileDrawerFooter
                  isLoading={false}
                  loadError="Couldn't load your profile."
                  isDirty={false}
                  isSaving={false}
                  onSave={NOOP}
                  onSignOut={NOOP}
                />
              </div>
            </div>
          </section>
        )}

        {/* Screen 61/62: Profile Discard Changes Confirm */}
        {show('profile_discard_changes') && (
          <section id="profile_discard_changes" className="flex flex-col gap-2">
            <h2 className="font-label text-[14px] uppercase tracking-wider text-muted-teal font-bold">
              Screen 61/62: Profile Discard Changes Confirm
            </h2>
            <div className="max-w-[360px] mx-auto w-full bg-cream border border-[rgba(11,59,60,0.2)] rounded-card p-6 flex flex-col gap-5 text-center">
              <h3 className="font-display text-[22px] font-bold tracking-[-0.035em] text-deep-teal">
                Discard changes?
              </h3>
              <div className="flex items-center gap-3">
                <span className="flex-1 min-h-[44px] px-4 rounded-full bg-cream border border-[rgba(11,59,60,0.2)] text-deep-teal font-label text-[15px] font-semibold inline-flex items-center justify-center">
                  Discard
                </span>
                <span className="flex-1 min-h-[44px] px-4 rounded-full bg-tangerine text-cream font-label text-[17px] font-semibold inline-flex items-center justify-center">
                  Keep editing
                </span>
              </div>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}

export default function DevPreviewPage() {
  return (
    <DevGuard>
      <Suspense fallback={<div className="p-8">Loading preview harness...</div>}>
        <PreviewContent />
      </Suspense>
    </DevGuard>
  );
}
