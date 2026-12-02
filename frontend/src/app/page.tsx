'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Header } from './components/Header';
import { ScannerCard } from './components/ScannerCard';
import { ResultsView } from './components/ResultsView';
import { ProfileDrawer, areProfilesEqual } from './components/ProfileDrawer';
import { HistoryDrawer } from './components/HistoryDrawer';
import { AuthSheet } from './components/AuthSheet';
import { SiteFooter } from './components/SiteFooter';
import { useAuth } from './providers/AuthProvider';
import { useScanStream } from './useScanStream';
import { DietaryProfile } from './types';
import { API_BASE_URL } from './config';

export default function Home() {
  const { user, signOut, setAuthSheetOpen, signInSuccessCount } = useAuth();

  // Wake up the backend (e.g. Render free-tier cold start) as soon as the scanner opens.
  useEffect(() => {
    fetch(`${API_BASE_URL}/health`).catch(() => {});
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
    patchIngredients,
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
      savedProfileRef.current = null;
      scanTimeProfileRef.current = null;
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
    scanTimeProfileRef.current = savedProfileRef.current;
    capturedInitialForScanRef.current = null;
    setInitialIngredients([]);
    startScan(file);
  }, [startScan]);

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
      startScan(fileToRetry);
    }
  }, [startScan]);

  // Clear pending file and 401 flag when user cancels or resets
  const handleCancel = useCallback(() => {
    pendingFileRef.current = null;
    scanHad401Ref.current = false;
    setHasPendingRetry(false);
    setHasPendingFile(false);
    setIsLiveScan(false);
    setProfileChangedSinceScan(false);
    scanTimeProfileRef.current = null;
    capturedInitialForScanRef.current = null;
    setInitialIngredients([]);
    reset();
  }, [reset]);

  const handleSelectHistoryScan = useCallback(
    (id: string) => {
      setIsLiveScan(false);
      setProfileChangedSinceScan(false);
      scanTimeProfileRef.current = null;
      capturedInitialForScanRef.current = null;
      setInitialIngredients([]);
      loadScanDetails(id);
    },
    [loadScanDetails]
  );

  const handleProfileLoaded = useCallback((loaded: DietaryProfile) => {
    savedProfileRef.current = loaded;
  }, []);

  const handleProfileSaved = useCallback(
    (saved: DietaryProfile) => {
      savedProfileRef.current = saved;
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
      <main className="flex-1 w-full max-w-[1120px] mx-auto px-4 md:px-8 py-8 md:py-14 flex flex-col gap-10">
        {/* Section Title Header (When not showing results or loading details) */}
        {!scanResult && !(isProcessing && stage === 'idle') && (
          <section className="flex flex-col gap-3">
            <h1 className="font-display text-[32px] md:text-[55px] leading-[36px] md:leading-[60px] font-bold tracking-[-0.035em] text-deep-teal">
              Scan a label
            </h1>
            <p className="font-body text-[15px] md:text-[17px] text-muted-teal">
              Your photo is not stored.
            </p>
          </section>
        )}

        {/* 1. Scanner Card (Idle, uploading, or error) */}
        {!scanResult && !(isProcessing && stage === 'idle') && (
          <ScannerCard
            onScan={handleScan}
            isProcessing={isProcessing}
            stage={stage}
            errorMessage={errorMessage}
            retakeMessage={retakeMessage}
            onCancel={handleCancel}
            onReset={handleCancel}
            hasPendingRetry={hasPendingRetry}
            onRetryScan={handleRetryScan}
            onFileSelected={handleNewFileChosen}
          />
        )}

        {/* 2. Batch 4 Results View (or Loading Skeleton when loading saved scan details) */}
        {(scanResult || (isProcessing && stage === 'idle')) && (
          <ResultsView
            result={scanResult}
            explanations={explanations}
            isLoading={!scanResult && isProcessing}
            isLiveScan={isLiveScan}
            createdAt={createdAt}
            initialIngredients={initialIngredients}
            profileChangedSinceScan={profileChangedSinceScan}
            onPatchIngredients={patchIngredients}
            onUndo={undoPatch}
            onScanAnother={handleCancel}
          />
        )}
      </main>

      {/* Dietary Profile Drawer */}
      <ProfileDrawer
        isOpen={profileOpen}
        onClose={() => setProfileOpen(false)}
        onProfileLoaded={handleProfileLoaded}
        onProfileSaved={handleProfileSaved}
      />

      {/* Scan History Drawer */}
      <HistoryDrawer
        isOpen={historyOpen}
        onClose={() => setHistoryOpen(false)}
        onSelectScan={handleSelectHistoryScan}
        activeScanId={scanId}
        onActiveScanDeleted={handleCancel}
      />

      {/* Apple HIG Auth Sheet */}
      <AuthSheet hasPendingFile={hasPendingFile} />

      <SiteFooter />
    </div>
  );
}
