'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { DietaryProfile } from '../types';
import { API_BASE_URL as API_BASE } from '../config';
import { apiFetch } from '@/lib/apiFetch';
import { useAuth } from '../providers/AuthProvider';
import { DrawerSheet } from './ui/DrawerSheet';
import { Switch } from './ui/Switch';
import { Chip } from './ui/Chip';
import { Button } from './ui/Button';
import { Alert } from './ui/Alert';
import { Skeleton } from './ui/Skeleton';
import { ConfirmDialog } from './ui/ConfirmDialog';
import { Toast } from './ui/Toast';
import { normalizeAvoidIngredients } from '../avoidList';
import { AvoidListSelector } from './AvoidListSelector';

export const MAJOR_9_ALLERGENS = [
  { id: 'milk', label: 'Milk' },
  { id: 'eggs', label: 'Eggs' },
  { id: 'fish', label: 'Fish' },
  { id: 'crustaceans', label: 'Crustaceans' },
  { id: 'tree nuts', label: 'Tree Nuts' },
  { id: 'peanuts', label: 'Peanuts' },
  { id: 'wheat', label: 'Wheat' },
  { id: 'soybeans', label: 'Soybeans' },
  { id: 'sesame', label: 'Sesame' },
] as const;

const MAJOR_9_IDS = new Set<string>(MAJOR_9_ALLERGENS.map((a) => a.id));

export const DEFAULT_PROFILE: DietaryProfile = {
  allergies: [],
  is_diabetic: false,
  is_vegan: false,
  avoid_ingredients: [],
  avoid_strict: false,
};

export function normalizeProfile(profile: Partial<DietaryProfile> | null | undefined): DietaryProfile {
  return {
    allergies: Array.isArray(profile?.allergies) ? profile!.allergies : [],
    is_diabetic: Boolean(profile?.is_diabetic),
    is_vegan: Boolean(profile?.is_vegan),
    avoid_ingredients: normalizeAvoidIngredients(profile?.avoid_ingredients),
    avoid_strict: Boolean(profile?.avoid_strict),
  };
}

// Maps every accepted spelling (backend canonical tags, Open Food Facts tags,
// and legacy values) onto the chip ids rendered in this drawer. Keep in sync
// with backend/app/domain/allergens.py.
const ALLERGEN_CHIP_ALIASES: Record<string, string> = {
  egg: 'eggs',
  eggs: 'eggs',
  'tree nut': 'tree nuts',
  'tree nuts': 'tree nuts',
  nuts: 'tree nuts',
  shellfish: 'crustaceans',
  crustacean: 'crustaceans',
  crustaceans: 'crustaceans',
  'crustacean shellfish': 'crustaceans',
  peanut: 'peanuts',
  peanuts: 'peanuts',
  groundnut: 'peanuts',
  groundnuts: 'peanuts',
  soy: 'soybeans',
  soya: 'soybeans',
  soybean: 'soybeans',
  soybeans: 'soybeans',
  dairy: 'milk',
  gluten: 'wheat',
  'sesame seed': 'sesame',
  'sesame seeds': 'sesame',
};

export function normalizeAllergyToChipId(raw: string): string {
  const cleaned = raw.trim().toLowerCase();
  return ALLERGEN_CHIP_ALIASES[cleaned] ?? cleaned;
}

export function isAllergyChipSelected(allergies: string[], chipId: string): boolean {
  return allergies.some((a) => normalizeAllergyToChipId(a) === chipId);
}

export function areProfilesEqual(a: DietaryProfile, b: DietaryProfile): boolean {
  if (
    a.is_diabetic !== b.is_diabetic ||
    a.is_vegan !== b.is_vegan ||
    Boolean(a.avoid_strict) !== Boolean(b.avoid_strict)
  ) {
    return false;
  }
  const setA = new Set(a.allergies.map(normalizeAllergyToChipId).filter(Boolean));
  const setB = new Set(b.allergies.map(normalizeAllergyToChipId).filter(Boolean));
  if (setA.size !== setB.size) return false;
  for (const item of setA) {
    if (!setB.has(item)) return false;
  }
  const avoidA = new Set(normalizeAvoidIngredients(a.avoid_ingredients));
  const avoidB = new Set(normalizeAvoidIngredients(b.avoid_ingredients));
  if (avoidA.size !== avoidB.size) return false;
  for (const item of avoidA) {
    if (!avoidB.has(item)) return false;
  }
  return true;
}

export interface ProfileDrawerContentProps {
  profile: DietaryProfile;
  isLoading: boolean;
  loadError: string | null;
  saveError: string | null;
  isSaving: boolean;
  isDirty: boolean;
  onToggleDiabetic: (checked: boolean) => void;
  onToggleVegan: (checked: boolean) => void;
  onToggleAllergy: (chipId: string) => void;
  onRetryLoad: () => void;
  onAvoidsChange?: (ingredients: string[]) => void;
  onStrictChange?: (strict: boolean) => void;
}

export function ProfileDrawerContent({
  profile,
  isLoading,
  loadError,
  saveError,
  isSaving,
  onToggleDiabetic,
  onToggleVegan,
  onToggleAllergy,
  onRetryLoad,
  onAvoidsChange,
  onStrictChange,
}: ProfileDrawerContentProps) {
  if (isLoading) {
    return (
      <div aria-busy="true" aria-label="Loading profile" className="flex flex-col gap-6">
        <div className="flex flex-col gap-3">
          <Skeleton className="h-4 w-28 rounded-full bg-cream" />
          {[0, 1].map((idx) => (
            <div key={idx} className="flex flex-col gap-1.5">
              <div className="w-full h-[52px] rounded-[16px] bg-cream border border-[rgba(11,59,60,0.08)] px-4 flex items-center justify-between">
                <Skeleton className="h-4 w-20 rounded-full" />
                <Skeleton className="w-[46px] h-[28px] rounded-full" />
              </div>
              <Skeleton className="h-3 w-3/4 rounded-full bg-cream mx-1" />
            </div>
          ))}
        </div>

        <div className="flex flex-col gap-3">
          <Skeleton className="h-4 w-24 rounded-full bg-cream" />
          <Skeleton className="h-3 w-44 rounded-full bg-cream" />
          <div className="flex flex-wrap gap-2">
            {['w-16', 'w-20', 'w-16', 'w-28', 'w-24', 'w-20', 'w-20', 'w-24', 'w-20'].map((wClass, idx) => (
              <Skeleton
                key={idx}
                className={`h-[44px] ${wClass} rounded-full bg-cream`}
              />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <Alert
        variant="tangerine"
        action={
          <Button variant="outline" onClick={onRetryLoad} className="min-h-[44px]">
            Try again
          </Button>
        }
      >
        {loadError}
      </Alert>
    );
  }

  const extraAllergies = profile.allergies.filter(
    (a) => !MAJOR_9_IDS.has(normalizeAllergyToChipId(a))
  );

  return (
    <div className="flex flex-col gap-6">
      {saveError && (
        <Alert variant="tangerine">{saveError}</Alert>
      )}

      {/* Section 1: Dietary profile */}
      <section aria-labelledby="dietary-heading" className="flex flex-col gap-3">
        <h2
          id="dietary-heading"
          className="font-display text-[17px] font-semibold text-deep-teal"
        >
          Dietary profile
        </h2>

        {/* Diabetic switch row */}
        <div className="flex flex-col gap-1.5">
          <div className="rounded-[16px] bg-cream border border-[rgba(11,59,60,0.2)] px-4 py-1.5">
            <Switch
              id="profile-switch-diabetic"
              label="Diabetic"
              checked={profile.is_diabetic}
              onChange={onToggleDiabetic}
              disabled={isSaving}
            />
          </div>
          <p className="font-body text-[13px] leading-5 text-muted-teal px-1">
            Sugar-related items rise one tier. High stays high.
          </p>
        </div>

        {/* Vegan switch row */}
        <div className="flex flex-col gap-1.5">
          <div className="rounded-[16px] bg-cream border border-[rgba(11,59,60,0.2)] px-4 py-1.5">
            <Switch
              id="profile-switch-vegan"
              label="Vegan"
              checked={profile.is_vegan}
              onChange={onToggleVegan}
              disabled={isSaving}
            />
          </div>
          <p className="font-body text-[13px] leading-5 text-muted-teal px-1">
            Animal-derived items receive a Not vegan flag without changing the score.
          </p>
        </div>
      </section>

      {/* Section 2: Allergy tags */}
      <section aria-labelledby="allergy-heading" className="flex flex-col gap-3">
        <div className="flex flex-col gap-0.5">
          <h2
            id="allergy-heading"
            className="font-display text-[17px] font-bold tracking-[-0.035em] text-deep-teal"
          >
            Allergy tags
          </h2>
          <p className="font-body text-[13px] leading-5 text-muted-teal">
            A match caps the score at 40.
          </p>
        </div>

        <div className="flex flex-wrap gap-2" role="group" aria-label="Allergy tags">
          {MAJOR_9_ALLERGENS.map((allergy) => (
            <Chip
              key={allergy.id}
              label={allergy.label}
              variant="allergy"
              active={isAllergyChipSelected(profile.allergies, allergy.id)}
              disabled={isSaving}
              onClick={() => onToggleAllergy(allergy.id)}
            />
          ))}
        </div>

        {extraAllergies.length > 0 && (
          <p className="font-body text-[12px] text-muted-teal px-1">
            Other saved tags: {extraAllergies.join(', ')}
          </p>
        )}
      </section>

      {/* Section 3: Personal avoid list ("My Avoids") */}
      <AvoidListSelector
        selectedAvoids={profile.avoid_ingredients ?? []}
        strict={Boolean(profile.avoid_strict)}
        onAvoidsChange={onAvoidsChange ?? (() => {})}
        onStrictChange={onStrictChange ?? (() => {})}
        disabled={isSaving}
        title="My Avoids"
        subtitle="Flag ingredients or additives to watch for. Matches show an amber badge; strict mode also caps the score at 40."
        compact
      />

      {/* Section 4: Privacy line */}
      <div className="pt-1 flex items-center gap-2 text-muted-teal">
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className="w-4 h-4 text-deep-teal shrink-0"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <rect x="5" y="11" width="14" height="10" rx="2" />
          <path d="M8 11V7a4 4 0 0 1 8 0v4" />
        </svg>
        <span className="font-body text-[14px] text-muted-teal">
          Your photo is not stored.
        </span>
      </div>
    </div>
  );
}

export interface ProfileDrawerFooterProps {
  isLoading: boolean;
  loadError: string | null;
  isDirty: boolean;
  isSaving: boolean;
  onSave: () => void;
  onSignOut: () => void;
}

export function ProfileDrawerFooter({
  isLoading,
  loadError,
  isDirty,
  isSaving,
  onSave,
  onSignOut,
}: ProfileDrawerFooterProps) {
  if (isLoading) {
    return (
      <div className="flex flex-col gap-2" aria-hidden="true">
        <Skeleton className="w-full h-[48px] rounded-full bg-cream" />
        <Skeleton className="w-24 h-[44px] mx-auto rounded-full bg-cream" />
      </div>
    );
  }

  const saveDisabled = Boolean(loadError) || !isDirty || isSaving;

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        onClick={onSave}
        disabled={saveDisabled}
        aria-busy={isSaving}
        className={`w-full min-h-[48px] rounded-full font-label text-[18px] leading-6 font-semibold inline-flex items-center justify-center gap-2.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tangerine ${
          isSaving
            ? 'bg-tangerine/80 text-cream cursor-not-allowed'
            : saveDisabled
              ? 'bg-sand border border-[rgba(11,59,60,0.2)] text-muted-teal cursor-not-allowed'
              : 'bg-tangerine text-cream hover:opacity-95 cursor-pointer'
        }`}
      >
        {isSaving && (
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="w-5 h-5 animate-spin motion-reduce:animate-none"
            fill="none"
          >
            <circle
              cx="12"
              cy="12"
              r="9"
              stroke="currentColor"
              strokeOpacity="0.3"
              strokeWidth="2.2"
            />
            <path
              d="M12 3a9 9 0 0 1 9 9"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
          </svg>
        )}
        <span>Save</span>
      </button>

      <button
        type="button"
        onClick={onSignOut}
        disabled={isSaving}
        className="w-full min-h-[44px] rounded-full font-label text-[15px] font-semibold text-deep-teal hover:bg-cream inline-flex items-center justify-center cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tangerine"
      >
        Sign Out
      </button>
    </div>
  );
}

export interface ProfileDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onProfileLoaded?: (profile: DietaryProfile) => void;
  onProfileSaved?: (profile: DietaryProfile) => void;
}

export const ProfileDrawer: React.FC<ProfileDrawerProps> = ({
  isOpen,
  onClose,
  onProfileLoaded,
  onProfileSaved,
}) => {
  const { user, signOut } = useAuth();
  const [profile, setProfile] = useState<DietaryProfile>(DEFAULT_PROFILE);
  const [savedSnapshot, setSavedSnapshot] = useState<DietaryProfile | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [showDiscardDialog, setShowDiscardDialog] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const isFetchingRef = useRef(false);
  const isMountedRef = useRef(true);
  // Keep the latest callbacks in refs so fetchProfile stays referentially stable.
  // Depending on inline parent callbacks here re-runs the load effect after every
  // parent render and causes an endless loading -> content -> loading flicker.
  const onCloseRef = useRef(onClose);
  const onProfileLoadedRef = useRef(onProfileLoaded);

  useEffect(() => {
    onCloseRef.current = onClose;
    onProfileLoadedRef.current = onProfileLoaded;
  }, [onClose, onProfileLoaded]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const resetAllProfileState = useCallback(() => {
    setProfile(DEFAULT_PROFILE);
    setSavedSnapshot(null);
    setIsLoading(false);
    setLoadError(null);
    setSaveError(null);
    setIsSaving(false);
    setShowDiscardDialog(false);
    setToastMessage(null);
    isFetchingRef.current = false;
  }, []);

  // Clear all profile state and drop unsaved edits immediately on sign-out
  useEffect(() => {
    const handleSignedOut = () => {
      resetAllProfileState();
      onCloseRef.current();
    };
    window.addEventListener('auth:signed-out', handleSignedOut);
    return () => window.removeEventListener('auth:signed-out', handleSignedOut);
  }, [resetAllProfileState]);

  const fetchProfile = useCallback(async () => {
    if (isFetchingRef.current) return;
    isFetchingRef.current = true;
    setIsLoading(true);
    setLoadError(null);
    setSaveError(null);

    try {
      const res = await apiFetch(`${API_BASE}/api/profile`);
      if (res.status === 401) {
        if (isMountedRef.current) {
          onCloseRef.current();
        }
        return;
      }
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data: DietaryProfile = await res.json();
      const loaded: DietaryProfile = normalizeProfile(data);
      if (isMountedRef.current) {
        setProfile(loaded);
        setSavedSnapshot(loaded);
        onProfileLoadedRef.current?.(loaded);
      }
    } catch {
      if (isMountedRef.current) {
        setLoadError("Couldn't load your profile.");
      }
    } finally {
      isFetchingRef.current = false;
      if (isMountedRef.current) {
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      const id = requestAnimationFrame(() => {
        setShowDiscardDialog(false);
        setSaveError(null);
        void fetchProfile();
      });
      return () => cancelAnimationFrame(id);
    }
  }, [isOpen, fetchProfile]);

  const isDirty = savedSnapshot !== null && !areProfilesEqual(profile, savedSnapshot);

  const toggleAllergy = (chipId: string) => {
    if (isSaving) return;
    setProfile((prev) => {
      const selected = isAllergyChipSelected(prev.allergies, chipId);
      const updated = selected
        ? prev.allergies.filter((a) => normalizeAllergyToChipId(a) !== chipId)
        : [...prev.allergies, chipId];
      return { ...prev, allergies: updated };
    });
  };

  const handleSave = async () => {
    if (isSaving || isLoading || loadError || !isDirty) return;
    setIsSaving(true);
    setSaveError(null);

    try {
      const res = await apiFetch(`${API_BASE}/api/profile`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(profile),
      });
      if (res.status === 401) {
        if (isMountedRef.current) {
          onClose();
        }
        return;
      }
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const saved: DietaryProfile = await res.json();
      const normalizedSaved: DietaryProfile = normalizeProfile(saved);
      if (isMountedRef.current) {
        setProfile(normalizedSaved);
        setSavedSnapshot(normalizedSaved);
        setToastMessage('Profile saved');
        onProfileSaved?.(normalizedSaved);
      }
    } catch {
      if (isMountedRef.current) {
        setSaveError("Couldn't save your profile. Try again.");
      }
    } finally {
      if (isMountedRef.current) {
        setIsSaving(false);
      }
    }
  };

  const handleRequestClose = () => {
    if (isSaving) return;
    if (isDirty) {
      setShowDiscardDialog(true);
      return;
    }
    onClose();
  };

  const handleConfirmDiscard = () => {
    setShowDiscardDialog(false);
    setProfile(savedSnapshot || DEFAULT_PROFILE);
    setSaveError(null);
    onClose();
  };

  const handleSignOut = async () => {
    if (isSaving) return;
    resetAllProfileState();
    await signOut();
    onClose();
  };

  return (
    <>
      <DrawerSheet
        isOpen={isOpen}
        onClose={handleRequestClose}
        title="Profile"
        subtitle={user?.email || undefined}
        closeLabel="Close profile"
        variant="drawer"
        footer={
          <ProfileDrawerFooter
            isLoading={isLoading}
            loadError={loadError}
            isDirty={isDirty}
            isSaving={isSaving}
            onSave={() => {
              void handleSave();
            }}
            onSignOut={() => {
              void handleSignOut();
            }}
          />
        }
      >
        <ProfileDrawerContent
          profile={profile}
          isLoading={isLoading}
          loadError={loadError}
          saveError={saveError}
          isSaving={isSaving}
          isDirty={isDirty}
          onToggleDiabetic={(checked) =>
            setProfile((p) => ({ ...p, is_diabetic: checked }))
          }
          onToggleVegan={(checked) =>
            setProfile((p) => ({ ...p, is_vegan: checked }))
          }
          onToggleAllergy={toggleAllergy}
          onAvoidsChange={(ingredients) =>
            setProfile((p) => ({
              ...p,
              avoid_ingredients: normalizeAvoidIngredients(ingredients),
            }))
          }
          onStrictChange={(strict) =>
            setProfile((p) => ({ ...p, avoid_strict: strict }))
          }
          onRetryLoad={() => {
            void fetchProfile();
          }}
        />
      </DrawerSheet>

      <ConfirmDialog
        isOpen={showDiscardDialog}
        title="Discard changes?"
        description="You have unsaved changes to your dietary profile."
        confirmText="Discard"
        cancelText="Keep editing"
        isDestructive={false}
        onConfirm={handleConfirmDiscard}
        onCancel={() => setShowDiscardDialog(false)}
      />

      <Toast
        message={toastMessage}
        onClose={() => setToastMessage(null)}
        durationMs={4000}
        variant="deep-teal"
      />
    </>
  );
};
