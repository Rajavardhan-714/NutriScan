'use client';

import React, { useState, useEffect } from 'react';
import { Scanner } from './components/Scanner';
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

  // Reset in-memory states and close drawers upon sign-out
  useEffect(() => {
    const handleSignedOut = () => {
      setProfileOpen(false);
      setHistoryOpen(false);
      reset();
    };

    window.addEventListener('auth:signed-out', handleSignedOut);
    return () => window.removeEventListener('auth:signed-out', handleSignedOut);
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
    <div className="flex-1 flex flex-col min-h-screen">
      {/* Persistent Non-Medical Advice Notice Banner (Visible in initial viewport) */}
      <aside aria-label="Medical Disclaimer" className="bg-neutral-900/90 border-b border-white/5 py-2 px-4 text-center">
        <p className="text-[11px] text-neutral-400 font-medium max-w-2xl mx-auto flex items-center justify-center gap-1.5">
          <svg className="w-3.5 h-3.5 text-blue-400 shrink-0" fill="currentColor" viewBox="0 0 20 20">
            <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />
          </svg>
          <span>
            <strong>Notice:</strong> NutriScan provides transparent rule-based ingredient analysis. It does not provide medical advice, diagnosis, or clinical recommendations.
          </span>
        </p>
      </aside>

      {/* Main Navigation Bar */}
      <header className="sticky top-0 z-30 bg-[#0a0d14]/80 backdrop-blur-xl border-b border-white/5 px-4 sm:px-8 py-3.5 flex items-center justify-between max-w-5xl mx-auto w-full">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-500 flex items-center justify-center text-white font-bold text-sm shadow-md shadow-blue-500/20">
            N
          </div>
          <div>
            <h1 className="text-base font-bold tracking-tight text-white leading-none">NutriScan</h1>
            <span className="text-[10px] text-neutral-400 font-medium">Instant Label Intelligence</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleOpenHistory}
            className="apple-button flex items-center gap-1.5 py-1.5 px-3 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-neutral-200 cursor-pointer"
          >
            <svg className="w-3.5 h-3.5 text-neutral-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <span>History</span>
          </button>

          <button
            onClick={handleOpenProfile}
            className="apple-button flex items-center gap-1.5 py-1.5 px-3 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-neutral-200 cursor-pointer"
          >
            <svg className="w-3.5 h-3.5 text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
            </svg>
            <span>Profile</span>
          </button>

          {/* User Auth Pill or Sign In Button */}
          {user ? (
            <div className="flex items-center gap-1.5 pl-1.5 border-l border-white/10">
              <div
                className="flex items-center gap-1.5 py-1 px-2.5 rounded-full bg-blue-500/10 border border-blue-500/20 text-[11px] text-blue-300 font-medium max-w-[130px] sm:max-w-[170px] truncate"
                title={user.email || 'Authenticated User'}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0"></span>
                <span className="truncate">{user.email?.split('@')[0] || 'User'}</span>
              </div>
              <button
                onClick={() => signOut()}
                className="apple-button py-1.5 px-2.5 rounded-full bg-white/5 hover:bg-red-500/20 hover:text-red-300 hover:border-red-500/30 border border-white/10 text-xs font-medium text-neutral-300 transition-colors cursor-pointer"
                title="Sign Out"
              >
                Sign Out
              </button>
            </div>
          ) : (
            <div className="pl-1.5 border-l border-white/10">
              <button
                onClick={() => setAuthSheetOpen(true)}
                className="apple-button py-1.5 px-3.5 rounded-full bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium shadow-sm shadow-blue-500/20 transition-all cursor-pointer"
              >
                Sign In
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 w-full max-w-lg mx-auto p-4 sm:p-6 flex flex-col justify-start">
        {/* Error Alert */}
        {errorMessage && (
          <div className="mb-4 p-4 rounded-2xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs flex items-start gap-3 animate-spring-in">
            <svg className="w-4 h-4 text-red-400 shrink-0 mt-0.5" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
            </svg>
            <div className="flex-1">
              <p className="font-semibold text-red-200">Analysis Error</p>
              <p className="mt-0.5">{errorMessage}</p>
            </div>
            <button onClick={reset} className="apple-button text-neutral-400 hover:text-white font-bold cursor-pointer">✕</button>
          </div>
        )}

        {/* Retake Prompt Alert (When < 2 ingredients detected) */}
        {retakeMessage && (
          <div className="mb-6 glass-panel p-6 border-amber-500/30 bg-amber-500/10 text-center animate-spring-in">
            <div className="w-12 h-12 rounded-full bg-amber-500/20 text-amber-400 flex items-center justify-center mx-auto mb-3">
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
              </svg>
            </div>
            <h3 className="text-base font-semibold text-amber-300 mb-1">Retake Photo</h3>
            <p className="text-xs text-neutral-300 mb-5 max-w-xs mx-auto leading-relaxed">
              {retakeMessage} Ensure good aisle lighting and sharp focus on the ingredients panel.
            </p>
            <button
              onClick={reset}
              className="apple-button py-2.5 px-6 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-medium text-xs shadow-lg shadow-amber-600/20 cursor-pointer"
            >
              Try Again
            </button>
          </div>
        )}

        {/* 1. Scanner (Shown when idle) */}
        {stage === 'idle' && (
          <div className="animate-spring-in">
            <div className="text-center mb-6">
              <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white mb-2">
                Decode What You Eat
              </h2>
              <p className="text-xs sm:text-sm text-neutral-400 max-w-sm mx-auto">
                Snap any food label to reveal hidden allergens, additive tiers, and transparent safety ratings in seconds.
              </p>
            </div>
            <Scanner onScan={startScan} isProcessing={isProcessing} />
          </div>
        )}

        {/* 2. Progressive Pipeline Stage Reveal */}
        {isProcessing && (
          <ProgressivePipeline
            stage={stage}
            rawText={rawText}
            extractedCount={parsedItems.length}
          />
        )}

        {/* 3. Comprehensive Result Card */}
        {scanResult && (
          <ResultCard
            result={scanResult}
            explanations={explanations}
            onPatchIngredients={patchIngredients}
            onUndo={undoPatch}
            onReset={reset}
          />
        )}
      </main>

      {/* Dietary Profile Drawer */}
      <ProfileDrawer isOpen={profileOpen} onClose={() => setProfileOpen(false)} />

      {/* Scan History Drawer */}
      <HistoryDrawer isOpen={historyOpen} onClose={() => setHistoryOpen(false)} onSelectScan={loadScanDetails} />

      {/* Apple HIG Auth Sheet */}
      <AuthSheet />
    </div>
  );
}
