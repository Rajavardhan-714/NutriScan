'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Header } from './components/Header';
import { ScannerCard } from './components/ScannerCard';
import { ProgressivePipeline } from './components/ProgressivePipeline';
import { ResultCard } from './components/ResultCard';
import { ProfileDrawer } from './components/ProfileDrawer';
import { HistoryDrawer } from './components/HistoryDrawer';
import { AuthSheet } from './components/AuthSheet';
import { useAuth } from './providers/AuthProvider';
import { useScanStream } from './useScanStream';

export default function Home() {
  const { user, signOut, setAuthSheetOpen } = useAuth();
  const [profileOpen, setProfileOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  // Holds the selected File in a React ref in memory only (never localStorage, sessionStorage, IndexedDB, or cache).
  const pendingFileRef = useRef<File | null>(null);
  const scanHad401Ref = useRef(false);
  const prevUserIdRef = useRef<string | undefined>(user?.id);
  const [hasPendingRetry, setHasPendingRetry] = useState(false);
  const [hasPendingFile, setHasPendingFile] = useState(false);

  const {
    stage,
    rawText,
    parsedItems,
    scanResult,
    explanations,
    retakeMessage,
    errorMessage,
    isProcessing,
    startScan,
    patchIngredients,
    undoPatch,
    loadScanDetails,
    reset,
  } = useScanStream();

  // Clear pending file and 401 flag on scan success
  useEffect(() => {
    if (scanResult) {
      pendingFileRef.current = null;
      scanHad401Ref.current = false;
      setHasPendingRetry(false);
      setHasPendingFile(false);
    }
  }, [scanResult]);

  // When a 401 auth:required event happens, set the flag only if a scan had a held file
  useEffect(() => {
    const handleAuthRequired = () => {
      if (pendingFileRef.current) {
        scanHad401Ref.current = true;
      }
    };
    window.addEventListener('auth:required', handleAuthRequired);
    return () => window.removeEventListener('auth:required', handleAuthRequired);
  }, []);

  // Key off user?.id: show Retry scan ONLY when transitioning to authenticated
  // (user?.id changes from undefined to defined) AND a file is held AND 401 fired for that scan.
  // Token refreshes or re-renders do NOT re-trigger this.
  useEffect(() => {
    const prevId = prevUserIdRef.current;
    const currentId = user?.id;
    prevUserIdRef.current = currentId;

    if (!prevId && currentId && pendingFileRef.current && scanHad401Ref.current) {
      setHasPendingRetry(true);
    }
  }, [user?.id]);

  // Clear pending file, 401 flag, and retry state on sign-out
  useEffect(() => {
    const handleSignedOut = () => {
      pendingFileRef.current = null;
      scanHad401Ref.current = false;
      setHasPendingRetry(false);
      setHasPendingFile(false);
      setProfileOpen(false);
      setHistoryOpen(false);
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
      startScan(fileToRetry);
    }
  }, [startScan]);

  // Clear pending file and 401 flag when user cancels or resets
  const handleCancel = useCallback(() => {
    pendingFileRef.current = null;
    scanHad401Ref.current = false;
    setHasPendingRetry(false);
    setHasPendingFile(false);
    reset();
  }, [reset]);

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
        {/* Section Title Header (When not showing results) */}
        {!scanResult && (
          <section className="flex flex-col gap-3">
            <div className="inline-flex items-center gap-3">
              <span aria-hidden="true" className="w-[24px] h-[1px] bg-deep-teal shrink-0" />
              <span className="font-label text-eyebrow uppercase text-muted-teal tracking-[0.14em] text-[12px] font-semibold">
                Scan
              </span>
            </div>
            <h1 className="font-display text-[32px] md:text-[55px] leading-[36px] md:leading-[60px] font-bold tracking-[-0.035em] text-deep-teal">
              Scan a label
            </h1>
            <p className="font-body text-[15px] md:text-[17px] text-muted-teal">
              Your photo is not stored.
            </p>
          </section>
        )}

        {/* 1. Scanner Card (Idle, uploading, or error) */}
        {!scanResult && (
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

        {/* 2. Progressive Pipeline Reveal during streaming */}
        {isProcessing && (
          <div className="w-full">
            <ProgressivePipeline
              stage={stage}
              rawText={rawText}
              extractedCount={parsedItems.length}
            />
          </div>
        )}

        {/* 3. Comprehensive Result Card (Batch 4 will restyle this completely) */}
        {scanResult && (
          <div className="w-full">
            <ResultCard
              result={scanResult}
              explanations={explanations}
              onPatchIngredients={patchIngredients}
              onUndo={undoPatch}
              onReset={reset}
            />
          </div>
        )}
      </main>

      {/* Dietary Profile Drawer */}
      <ProfileDrawer isOpen={profileOpen} onClose={() => setProfileOpen(false)} />

      {/* Scan History Drawer */}
      <HistoryDrawer isOpen={historyOpen} onClose={() => setHistoryOpen(false)} onSelectScan={loadScanDetails} />

      {/* Apple HIG Auth Sheet */}
      <AuthSheet hasPendingFile={hasPendingFile} />
    </div>
  );
}
