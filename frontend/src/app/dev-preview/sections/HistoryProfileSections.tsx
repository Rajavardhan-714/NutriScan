'use client';

import React from 'react';
import { HistoryDrawerContent } from '../../components/HistoryDrawer';
import { HistoryScanItem } from '../../components/HistoryRow';
import { ProfileDrawerContent, ProfileDrawerFooter, DEFAULT_PROFILE } from '../../components/ProfileDrawer';
import { DietaryProfile } from '../../types';
import { SectionProps, SAMPLE_ITEMS, SAMPLE_RESULT, SAMPLE_EXPLANATIONS, NOOP_ASYNC, NOOP } from '../fixtures';

export function HistoryProfileSections({ show }: SectionProps) {
  return (
    <>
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
                <span className="font-label text-[14px] font-semibold text-honey-yellow">Undo</span>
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
    </>
  );
}
