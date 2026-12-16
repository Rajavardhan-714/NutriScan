'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Header } from './components/Header';
import { ScannerCard } from './components/ScannerCard';
import { LandingShowcase } from './components/LandingShowcase';
import { ResultsView } from './components/ResultsView';
import { AllergySelector } from './components/AllergySelector';
import { AvoidListSelector } from './components/AvoidListSelector';
import { CompareView } from './components/CompareView';
import { ProfileDrawer, areProfilesEqual, normalizeProfile } from './components/ProfileDrawer';
import {
  loadGuestAvoidList,
  normalizeAvoidIngredients,
  saveGuestAvoidList,
} from './avoidList';
import { HistoryDrawer } from './components/HistoryDrawer';
import { AuthSheet } from './components/AuthSheet';
import { SiteFooter } from './components/SiteFooter';
import { useAuth } from './providers/AuthProvider';
import { useScanStream } from './useScanStream';
import { CompareResponse, DietaryProfile } from './types';
import { API_BASE_URL } from './config';
import { apiFetch } from '../lib/apiFetch';

let healthWarmed = false;
let healthReady = false;

export default function Home() {
  const { user, signOut, setAuthSheetOpen, signInSuccessCount } = useAuth();
  const [backendReady, setBackendReady] = useState(healthReady);

  // Wake up the backend (e.g. Render free-tier cold start) as soon as the scanner opens.
  useEffect(() => {
    if (healthReady || healthWarmed) return;
    healthWarmed = true;
    fetch(`${API_BASE_URL}/health`)
      .then((res) => {
        if (res.ok) {
          healthReady = true;
          setBackendReady(true);
        }
      })
      .catch(() => {});
  }, []);
  const [profileOpen, setProfileOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  // Holds the selected File in a React ref in memory only (never localStorage, sessionStorage, IndexedDB, or cache).
  const pendingFileRef = useRef<File | null>(null);
  const scanHad401Ref = useRef(false);
  const prevSignInCountRef = useRef(signInSuccessCount);
  const [hasPendingRetry, setHasPendingRetry] = useState(false);
  const [hasPendingFile, setHasPendingFile] = useState(false);
  const [isLiveScan, setIsLiveScan] = useState(false);
  const [initialIngredients, setInitialIngredients] = useState<string[]>([]);
  const [profileChangedSinceScan, setProfileChangedSinceScan] = useState(false);
  const [sampleScan, setSampleScan] = useState<{
    result: NonNullable<typeof scanResult>;
    explanations: Record<string, string>;
  } | null>(null);
  const [compareIds, setCompareIds] = useState<{ left: string; right: string } | null>(null);
  const [compareData, setCompareData] = useState<CompareResponse | null>(null);
  const [compareLoading, setCompareLoading] = useState(false);
  const [compareError, setCompareError] = useState<string | null>(null);
  const [selectedAllergies, setSelectedAllergies] = useState<string[]>([]);
  const [isRescoringAllergies, setIsRescoringAllergies] = useState(false);
  const [selectedAvoids, setSelectedAvoids] = useState<string[]>([]);
  const [avoidStrict, setAvoidStrict] = useState(false);
  const [isRescoringAvoids, setIsRescoringAvoids] = useState(false);
  const hasCustomizedAllergiesRef = useRef(false);
  const hasCustomizedAvoidsRef = useRef(false);
  const capturedInitialForScanRef = useRef<string | null>(null);
  const savedProfileRef = useRef<DietaryProfile | null>(null);
  const scanTimeProfileRef = useRef<DietaryProfile | null>(null);

  const handleScan401 = useCallback(() => {
    scanHad401Ref.current = true;
  }, []);

  const handleScanNon401Error = useCallback(() => {
    pendingFileRef.current = null;
    scanHad401Ref.current = false;
    setHasPendingRetry(false);
    setHasPendingFile(false);
  }, []);

  const {
    stage,
    scanId,
    scanResult,
    explanations,
    retakeMessage,
    errorMessage,
    createdAt,
    isProcessing,
    startScan,
    startBarcodeScan,
    patchIngredients,
    rescoreAllergies,
    undoPatch,
    loadScanDetails,
    reset,
  } = useScanStream({
    onScan401: handleScan401,
    onScanNon401Error: handleScanNon401Error,
  });

  // Clear pending file and 401 flag on scan success, and capture initial ingredients once per scan
  useEffect(() => {
    if (scanResult) {
      pendingFileRef.current = null;
      scanHad401Ref.current = false;
      const id = requestAnimationFrame(() => {
        setHasPendingRetry(false);
        setHasPendingFile(false);
        if (scanId && capturedInitialForScanRef.current !== scanId) {
          capturedInitialForScanRef.current = scanId;
          setInitialIngredients(scanResult.items.map((item) => item.raw_name));
        }
      });
      if (isLiveScan && !scanTimeProfileRef.current && savedProfileRef.current) {
        scanTimeProfileRef.current = savedProfileRef.current;
      }
      return () => cancelAnimationFrame(id);
    }
  }, [scanResult, scanId, isLiveScan]);

  // Key off signInSuccessCount increment from AuthProvider:
  // Shows Retry banner ONLY when:
  // 1. signInSuccessCount increments from a successful signIn or session-granting signUp
  // 2. A file is held in pendingFileRef
  // 3. scanHad401Ref is true (401 occurred for that scan)
  // Token refreshes, tab refocus, and non-401 failures do NOT increment signInSuccessCount.
  useEffect(() => {
    if (signInSuccessCount > prevSignInCountRef.current) {
      prevSignInCountRef.current = signInSuccessCount;
      if (pendingFileRef.current && scanHad401Ref.current) {
        setHasPendingRetry(true);
        scanHad401Ref.current = false;
      }
    }
  }, [signInSuccessCount]);

  // Clear pending file, 401 flag, retry state, and profile/banner state on sign-out
  useEffect(() => {
    const handleSignedOut = () => {
      pendingFileRef.current = null;
      scanHad401Ref.current = false;
      setHasPendingRetry(false);
      setHasPendingFile(false);
      setProfileOpen(false);
      setHistoryOpen(false);
      setCompareIds(null);
      setCompareData(null);
      setCompareLoading(false);
      setCompareError(null);
      savedProfileRef.current = null;
      scanTimeProfileRef.current = null;
      hasCustomizedAllergiesRef.current = false;
      setSelectedAllergies([]);
      setIsRescoringAllergies(false);
      hasCustomizedAvoidsRef.current = false;
      const guestAvoids = loadGuestAvoidList();
      setSelectedAvoids(guestAvoids.ingredients);
      setAvoidStrict(guestAvoids.strict);
      setIsRescoringAvoids(false);
      setProfileChangedSinceScan(false);
      reset();
    };

    window.addEventListener('auth:signed-out', handleSignedOut);
    return () => window.removeEventListener('auth:signed-out', handleSignedOut);
  }, [reset]);

  const handleScan = useCallback((file: File) => {
    pendingFileRef.current = file;
    scanHad401Ref.current = false;
    setHasPendingRetry(false);
    setHasPendingFile(true);
    setIsLiveScan(true);
    setProfileChangedSinceScan(false);
    setSampleScan(null);
    setCompareIds(null);
    setCompareData(null);
    setCompareError(null);
    scanTimeProfileRef.current = savedProfileRef.current;
    capturedInitialForScanRef.current = null;
    setInitialIngredients([]);
    startScan(file, selectedAllergies, {
      is_diabetic: savedProfileRef.current?.is_diabetic ?? false,
      is_vegan: savedProfileRef.current?.is_vegan ?? false,
      avoid_ingredients: selectedAvoids,
      avoid_strict: avoidStrict,
    });
  }, [startScan, selectedAllergies, selectedAvoids, avoidStrict]);

  const handleBarcodeScan = useCallback((barcode: string) => {
    pendingFileRef.current = null;
    scanHad401Ref.current = false;
    setHasPendingRetry(false);
    setHasPendingFile(false);
    setIsLiveScan(true);
    setProfileChangedSinceScan(false);
    setSampleScan(null);
    setCompareIds(null);
    setCompareData(null);
    setCompareError(null);
    scanTimeProfileRef.current = savedProfileRef.current;
    capturedInitialForScanRef.current = null;
    setInitialIngredients([]);
    startBarcodeScan(barcode, selectedAllergies, {
      is_diabetic: savedProfileRef.current?.is_diabetic ?? false,
      is_vegan: savedProfileRef.current?.is_vegan ?? false,
      avoid_ingredients: selectedAvoids,
      avoid_strict: avoidStrict,
    });
  }, [startBarcodeScan, selectedAllergies, selectedAvoids, avoidStrict]);

  const handleNewFileChosen = useCallback((file: File) => {
    pendingFileRef.current = file;
    scanHad401Ref.current = false;
    setHasPendingRetry(false);
    setHasPendingFile(true);
  }, []);

  const handleRetryScan = useCallback(() => {
    if (pendingFileRef.current) {
      const fileToRetry = pendingFileRef.current;
      scanHad401Ref.current = false;
      setHasPendingRetry(false);
      setIsLiveScan(true);
      setProfileChangedSinceScan(false);
      scanTimeProfileRef.current = savedProfileRef.current;
      capturedInitialForScanRef.current = null;
      setInitialIngredients([]);
      startScan(fileToRetry, selectedAllergies, {
        is_diabetic: savedProfileRef.current?.is_diabetic ?? false,
        is_vegan: savedProfileRef.current?.is_vegan ?? false,
        avoid_ingredients: selectedAvoids,
        avoid_strict: avoidStrict,
      });
    }
  }, [startScan, selectedAllergies, selectedAvoids, avoidStrict]);

  // Clear pending file and 401 flag when user cancels or resets
  const handleCancel = useCallback(() => {
    pendingFileRef.current = null;
    scanHad401Ref.current = false;
    setHasPendingRetry(false);
    setHasPendingFile(false);
    setIsLiveScan(false);
    setProfileChangedSinceScan(false);
    setSampleScan(null);
    setCompareIds(null);
    setCompareData(null);
    setCompareLoading(false);
    setCompareError(null);
    scanTimeProfileRef.current = null;
    capturedInitialForScanRef.current = null;
    setInitialIngredients([]);
    reset();
  }, [reset]);

  const handleSelectHistoryScan = useCallback(
    (id: string) => {
      setIsLiveScan(false);
      setProfileChangedSinceScan(false);
      setSampleScan(null);
      setCompareIds(null);
      setCompareData(null);
      setCompareError(null);
      scanTimeProfileRef.current = null;
      capturedInitialForScanRef.current = null;
      setInitialIngredients([]);
      loadScanDetails(id);
    },
    [loadScanDetails]
  );

  const handleCompareScans = useCallback(
    async (leftId: string, rightId: string) => {
      reset();
      setSampleScan(null);
      setIsLiveScan(false);
      setProfileChangedSinceScan(false);
      setCompareIds({ left: leftId, right: rightId });
      setCompareData(null);
      setCompareError(null);
      setCompareLoading(true);

      try {
        const res = await apiFetch(
          `${API_BASE_URL}/api/compare?left=${encodeURIComponent(leftId)}&right=${encodeURIComponent(rightId)}`
        );
        if (!res.ok) {
          const body = await res.json().catch(() => null);
          const msg =
            (body && (typeof body.detail === 'string' ? body.detail : body.detail?.message)) ||
            `Failed to compare scans (${res.status})`;
          throw new Error(msg);
        }
        const data: CompareResponse = await res.json();
        setCompareData(data);
      } catch (err) {
        setCompareError(err instanceof Error ? err.message : 'Unable to compare these scans right now.');
      } finally {
        setCompareLoading(false);
      }
    },
    [reset]
  );

  const handleProfileLoaded = useCallback((rawLoaded: DietaryProfile) => {
    const loaded = normalizeProfile(rawLoaded);
    savedProfileRef.current = loaded;
    if (!hasCustomizedAllergiesRef.current) {
      setSelectedAllergies(loaded.allergies);
    }
    if (!hasCustomizedAvoidsRef.current) {
      setSelectedAvoids(loaded.avoid_ingredients ?? []);
      setAvoidStrict(Boolean(loaded.avoid_strict));
    }
  }, []);

  const handleProfileSaved = useCallback(
    (rawSaved: DietaryProfile) => {
      const saved = normalizeProfile(rawSaved);
      savedProfileRef.current = saved;
      setSelectedAllergies(saved.allergies);
      setSelectedAvoids(saved.avoid_ingredients ?? []);
      setAvoidStrict(Boolean(saved.avoid_strict));
      hasCustomizedAllergiesRef.current = false;
      hasCustomizedAvoidsRef.current = false;
      if (scanResult || (isProcessing && stage === 'idle')) {
        if (!isLiveScan || !scanTimeProfileRef.current) {
          setProfileChangedSinceScan(true);
        } else if (!areProfilesEqual(saved, scanTimeProfileRef.current)) {
          setProfileChangedSinceScan(true);
        }
      }
    },
    [scanResult, isProcessing, stage, isLiveScan]
  );

  // Guests get their avoid list from localStorage; signed-in users load it from their profile.
  useEffect(() => {
    if (!user) {
      const guestAvoids = loadGuestAvoidList();
      const id = requestAnimationFrame(() => {
        setSelectedAvoids(guestAvoids.ingredients);
        setAvoidStrict(guestAvoids.strict);
      });
      return () => cancelAnimationFrame(id);
    }
    let cancelled = false;
    apiFetch(`${API_BASE_URL}/api/profile`)
      .then(async (res) => (res.ok ? res.json() : null))
      .then((data: DietaryProfile | null) => {
        if (cancelled || !data) return;
        const loaded = normalizeProfile(data);
        savedProfileRef.current = loaded;
        if (!hasCustomizedAllergiesRef.current) {
          setSelectedAllergies(loaded.allergies);
        }
        if (!hasCustomizedAvoidsRef.current) {
          setSelectedAvoids(loaded.avoid_ingredients ?? []);
          setAvoidStrict(Boolean(loaded.avoid_strict));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [user]);

  const persistProfileAvoids = useCallback(
    async (nextAvoids: string[], nextStrict: boolean) => {
      if (!user || !savedProfileRef.current) return;
      const nextProfile: DietaryProfile = {
        ...normalizeProfile(savedProfileRef.current),
        avoid_ingredients: normalizeAvoidIngredients(nextAvoids),
        avoid_strict: nextStrict,
      };
      savedProfileRef.current = nextProfile;
      try {
        const res = await apiFetch(`${API_BASE_URL}/api/profile`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(nextProfile),
        });
        if (res.ok) {
          const saved: DietaryProfile = await res.json();
          savedProfileRef.current = normalizeProfile(saved);
        }
      } catch {
        // Keep the local selection; the next explicit profile save retries persistence.
      }
    },
    [user]
  );

  const handlePreScanAllergiesChange = useCallback((nextAllergies: string[]) => {
    hasCustomizedAllergiesRef.current = true;
    setSelectedAllergies(nextAllergies);
  }, []);

  const handlePostScanAllergiesChange = useCallback(
    async (nextAllergies: string[]) => {
      hasCustomizedAllergiesRef.current = true;
      setSelectedAllergies(nextAllergies);
      if (sampleScan || !scanId) return false;
      setIsRescoringAllergies(true);
      try {
        return await rescoreAllergies(nextAllergies, {
          is_diabetic: savedProfileRef.current?.is_diabetic ?? false,
          is_vegan: savedProfileRef.current?.is_vegan ?? false,
          avoid_ingredients: selectedAvoids,
          avoid_strict: avoidStrict,
        });
      } finally {
        setIsRescoringAllergies(false);
      }
    },
    [sampleScan, scanId, rescoreAllergies, selectedAvoids, avoidStrict]
  );

  const handlePreScanAvoidsChange = useCallback(
    (nextAvoids: string[], nextStrict: boolean) => {
      hasCustomizedAvoidsRef.current = true;
      const normalized = normalizeAvoidIngredients(nextAvoids);
      setSelectedAvoids(normalized);
      setAvoidStrict(nextStrict);
      if (user) {
        void persistProfileAvoids(normalized, nextStrict);
      } else {
        saveGuestAvoidList({ ingredients: normalized, strict: nextStrict });
      }
    },
    [user, persistProfileAvoids]
  );

  const handlePostScanAvoidsChange = useCallback(
    async (nextAvoids: string[], nextStrict: boolean) => {
      hasCustomizedAvoidsRef.current = true;
      const normalized = normalizeAvoidIngredients(nextAvoids);
      setSelectedAvoids(normalized);
      setAvoidStrict(nextStrict);
      if (user) {
        void persistProfileAvoids(normalized, nextStrict);
      } else {
        saveGuestAvoidList({ ingredients: normalized, strict: nextStrict });
      }
      if (sampleScan || !scanId) return false;
      setIsRescoringAvoids(true);
      try {
        return await rescoreAllergies(selectedAllergies, {
          is_diabetic: savedProfileRef.current?.is_diabetic ?? false,
          is_vegan: savedProfileRef.current?.is_vegan ?? false,
          avoid_ingredients: normalized,
          avoid_strict: nextStrict,
        });
      } finally {
        setIsRescoringAvoids(false);
      }
    },
    [sampleScan, scanId, rescoreAllergies, selectedAllergies, user, persistProfileAvoids]
  );

  const handleOpenHistory = () => {
    if (!user) {
      setAuthSheetOpen(true);
    } else {
      setHistoryOpen(true);
    }
  };

  const handleOpenProfile = () => {
    if (!user) {
      setAuthSheetOpen(true);
    } else {
      setProfileOpen(true);
    }
  };

  const handleCloseHistory = useCallback(() => setHistoryOpen(false), []);
  const handleCloseProfile = useCallback(() => setProfileOpen(false), []);

  return (
    <div className="flex-1 flex flex-col min-h-screen bg-cream text-deep-teal font-body antialiased">
      {/* Top Header */}
      <Header
        user={user}
        onOpenHistory={handleOpenHistory}
        onOpenProfile={handleOpenProfile}
        onSignIn={() => setAuthSheetOpen(true)}
        onSignOut={() => signOut()}
      />

      {/* Main Content Container (max-w-[1120px] per Stitch) */}
      <main className="flex-1 w-full max-w-[1120px] mx-auto px-4 md:px-8 py-8 md:py-12 flex flex-col gap-8">
        {/* Section Title Header (When not showing results, compare, or loading details) */}
        {!scanResult && !sampleScan && !compareIds && !(isProcessing && stage === 'idle') && (
          <section className="flex flex-col gap-2.5">
            <span className="inline-flex w-fit items-center gap-2 px-3 py-1 rounded-full bg-sand border border-[rgba(11,59,60,0.08)] font-label text-[12px] font-semibold text-deep-teal">
              <span className="w-2 h-2 rounded-full bg-tangerine" aria-hidden="true" />
              Deterministic Rules · 0 to 100
            </span>
            <h1 className="font-display text-[32px] md:text-[52px] leading-[36px] md:leading-[56px] font-bold tracking-[-0.03em] text-deep-teal">
              Scan a label
            </h1>
            <p className="font-body text-[15px] md:text-[17px] text-muted-teal max-w-[54ch]">
              Snap any ingredient list for an instant 0–100 safety breakdown. Your photo is never stored.
            </p>
          </section>
        )}

        {/* 1. Scanner Card (Idle, uploading, or error) */}
        {!scanResult && !sampleScan && !compareIds && !(isProcessing && stage === 'idle') && (
          <div className="flex flex-col gap-5">
            <ScannerCard
              onScan={handleScan}
              onBarcodeSubmit={handleBarcodeScan}
              isProcessing={isProcessing}
              stage={stage}
              errorMessage={errorMessage}
              retakeMessage={retakeMessage}
              onCancel={handleCancel}
              onReset={handleCancel}
              hasPendingRetry={hasPendingRetry}
              onRetryScan={handleRetryScan}
              onFileSelected={handleNewFileChosen}
              isBackendWaking={!backendReady}
            />
            <AllergySelector
              selectedAllergies={selectedAllergies}
              onChange={handlePreScanAllergiesChange}
              disabled={isProcessing}
              title="Select your allergies (optional)"
              subtitle="Selected allergies are flagged and capped immediately when you scan."
            />
            <AvoidListSelector
              selectedAvoids={selectedAvoids}
              strict={avoidStrict}
              onAvoidsChange={(nextAvoids) =>
                handlePreScanAvoidsChange(nextAvoids, avoidStrict)
              }
              onStrictChange={(nextStrict) =>
                handlePreScanAvoidsChange(selectedAvoids, nextStrict)
              }
              disabled={isProcessing}
              title="My Avoids (optional)"
              subtitle="Flag ingredients you would rather avoid. Works without signing in and saves on this device; signed-in users sync to their profile."
            />
          </div>
        )}

        {/* 1b. Interactive Sample Explorer & Bento Principles (Idle only) */}
        {!scanResult && !sampleScan && !compareIds && !isProcessing && stage === 'idle' && (
          <LandingShowcase
            onSelectSample={(result, sampleExplanations) => {
              setSampleScan({ result, explanations: sampleExplanations });
            }}
          />
        )}

        {/* 2. Batch 4 Results View (Live, Saved, or Sample Preview) */}
        {!compareIds && (scanResult || sampleScan || (isProcessing && stage === 'idle')) && (
          <ResultsView
            result={scanResult ?? sampleScan?.result ?? null}
            explanations={sampleScan ? sampleScan.explanations : explanations}
            isLoading={!scanResult && !sampleScan && isProcessing}
            isLiveScan={isLiveScan}
            createdAt={createdAt}
            initialIngredients={
              sampleScan
                ? sampleScan.result.items.map((item) => item.raw_name)
                : initialIngredients
            }
            profileChangedSinceScan={profileChangedSinceScan}
            selectedAllergies={selectedAllergies}
            onAllergiesChange={sampleScan ? undefined : handlePostScanAllergiesChange}
            isRescoringAllergies={isRescoringAllergies}
            selectedAvoids={selectedAvoids}
            avoidStrict={avoidStrict}
            onAvoidsChange={sampleScan ? undefined : handlePostScanAvoidsChange}
            isRescoringAvoids={isRescoringAvoids}
            onPatchIngredients={sampleScan ? async () => false : patchIngredients}
            onUndo={sampleScan ? async () => false : undoPatch}
            onScanAnother={handleCancel}
          />
        )}

        {/* 3. Side-by-Side Comparison View */}
        {compareIds && (
          <CompareView
            data={compareData}
            loading={compareLoading}
            error={compareError}
            onBack={handleCancel}
            onRetry={() => handleCompareScans(compareIds.left, compareIds.right)}
            onSelectScan={handleSelectHistoryScan}
          />
        )}
      </main>

      {/* Dietary Profile Drawer */}
      <ProfileDrawer
        isOpen={profileOpen}
        onClose={handleCloseProfile}
        onProfileLoaded={handleProfileLoaded}
        onProfileSaved={handleProfileSaved}
      />

      {/* Scan History Drawer */}
      <HistoryDrawer
        isOpen={historyOpen}
        onClose={handleCloseHistory}
        onSelectScan={handleSelectHistoryScan}
        activeScanId={scanId}
        onActiveScanDeleted={handleCancel}
        onCompareScans={handleCompareScans}
      />

      {/* Apple HIG Auth Sheet */}
      <AuthSheet hasPendingFile={hasPendingFile} />

      <SiteFooter />
    </div>
  );
}
