'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { API_BASE_URL } from '../config';
import { apiFetch } from '@/lib/apiFetch';

interface UncuratedIngredient {
  id: string;
  canonical_name: string;
  tier: string;
  allergen_tag?: string;
  animal_derived?: boolean;
  sugar_related?: boolean;
  scan_frequency: number;
  aliases: string[];
}

export default function CuratorPortal() {
  const [adminKey, setAdminKey] = useState<string>('');
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [queue, setQueue] = useState<UncuratedIngredient[]>([]);
  const [total, setTotal] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Active item triage state
  const [citationUrl, setCitationUrl] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [curatorId, setCuratorId] = useState<string>('nutritionist@nutriscan.org');
  const [submitting, setSubmitting] = useState<boolean>(false);

  // Check saved session token on load
  useEffect(() => {
    const saved = sessionStorage.getItem('nutriscan_curator_key');
    if (saved) {
      setAdminKey(saved);
      setIsAuthenticated(true);
    }
  }, []);

  const fetchQueue = useCallback(async (key: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch(`${API_BASE_URL}/api/admin/curation/queue?limit=50`, {
        headers: {
          'X-Admin-Key': key,
        },
        skipAuthRedirect: true,
      });
      if (res.status === 401) {
        setIsAuthenticated(false);
        sessionStorage.removeItem('nutriscan_curator_key');
        setError('Invalid Curator Token. Access denied.');
        return;
      }
      if (!res.ok) {
        throw new Error(`Failed to fetch curation queue (HTTP ${res.status})`);
      }
      const data = await res.json();
      setQueue(data.items || []);
      setTotal(data.total || 0);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error reaching backend API');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAuthenticated && adminKey) {
      fetchQueue(adminKey);
    }
  }, [isAuthenticated, adminKey, fetchQueue]);

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminKey.trim()) return;
    sessionStorage.setItem('nutriscan_curator_key', adminKey.trim());
    setIsAuthenticated(true);
    fetchQueue(adminKey.trim());
  };

  const handleLogout = () => {
    sessionStorage.removeItem('nutriscan_curator_key');
    setIsAuthenticated(false);
    setAdminKey('');
    setQueue([]);
  };

  const currentItem = queue[0];

  const handleAssignTier = async (tier: 'Low' | 'Moderate' | 'High') => {
    if (!currentItem) return;

    if (!citationUrl.trim()) {
      setError('Regulatory or scientific citation URL is required.');
      return;
    }

    try {
      new URL(citationUrl);
    } catch {
      setError('Please provide a valid URL format (e.g. https://www.fda.gov/...)');
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const res = await apiFetch(`${API_BASE_URL}/api/admin/curation/${currentItem.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'X-Admin-Key': adminKey,
        },
        body: JSON.stringify({
          tier,
          curator_id: curatorId,
          citation_url: citationUrl,
          notes: notes || undefined,
        }),
        skipAuthRedirect: true,
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.detail || `Curation failed (HTTP ${res.status})`);
      }

      setSuccessMsg(`Assigned '${currentItem.canonical_name}' -> ${tier}`);
      setTimeout(() => setSuccessMsg(null), 3500);

      // Reset form and advance queue
      setCitationUrl('');
      setNotes('');
      setQueue((prev) => prev.slice(1));
      setTotal((prev) => Math.max(0, prev - 1));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Submission failed');
    } finally {
      setSubmitting(false);
    }
  };

  // Keyboard shortcut listener (1 for Low, 2 for Moderate, 3 for High)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't trigger shortcuts if user is typing in inputs
      if (['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement)?.tagName)) {
        return;
      }
      if (e.key === '1') {
        e.preventDefault();
        handleAssignTier('Low');
      } else if (e.key === '2') {
        e.preventDefault();
        handleAssignTier('Moderate');
      } else if (e.key === '3') {
        e.preventDefault();
        handleAssignTier('High');
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  return (
    <div className="flex-1 flex flex-col min-h-screen bg-deep-teal text-cream">
      {/* Top Header */}
      <header className="sticky top-0 z-30 bg-deep-teal/95 border-b border-cream/10 px-4 sm:px-8 py-3.5 flex items-center justify-between max-w-5xl mx-auto w-full">
        <div className="flex items-center gap-3">
          <Link href="/" className="w-8 h-8 rounded-xl bg-gradient-to-tr from-purple-600 to-indigo-500 flex items-center justify-center text-white font-bold text-sm shadow-md shadow-purple-500/20">
            C
          </Link>
          <div>
            <h1 className="text-base font-bold tracking-tight text-white leading-none">NutriScan Curator</h1>
            <span className="text-[10px] text-neutral-400 font-medium">Nutritionist Verification & Curation Portal</span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="apple-button text-xs font-medium text-neutral-400 hover:text-white py-1.5 px-3 rounded-full bg-white/5 border border-white/10"
          >
            ← Back to Scanner
          </Link>
          {isAuthenticated && (
            <button
              onClick={handleLogout}
              className="apple-button text-xs font-medium text-red-400 hover:text-red-300 py-1.5 px-3 rounded-full bg-red-500/10 border border-red-500/20"
            >
              Sign Out
            </button>
          )}
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 w-full max-w-2xl mx-auto p-4 sm:p-6 flex flex-col justify-start">
        {/* Token Authentication View */}
        {!isAuthenticated ? (
          <div className="my-auto glass-panel p-8 text-center animate-spring-in max-w-md mx-auto w-full">
            <div className="w-12 h-12 rounded-2xl bg-purple-500/20 text-purple-400 flex items-center justify-center mx-auto mb-4">
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
              </svg>
            </div>
            <h2 className="text-xl font-bold tracking-tight text-white mb-2">Curator Access</h2>
            <p className="text-xs text-neutral-400 mb-6 leading-relaxed">
              Enter your Curator Secret Token to review uncurated ingredient tiers and publish clinical citations.
            </p>

            {error && (
              <div className="mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs text-left">
                {error}
              </div>
            )}

            <form onSubmit={handleLogin} className="flex flex-col gap-3">
              <input
                type="password"
                placeholder="Enter Curator Token (e.g. dev-curator-secret)"
                value={adminKey}
                onChange={(e) => setAdminKey(e.target.value)}
                className="w-full py-2.5 px-4 rounded-xl bg-white/5 border border-white/10 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-purple-500 transition-colors"
                autoFocus
              />
              <button
                type="submit"
                className="apple-button w-full py-2.5 px-4 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-medium text-xs shadow-lg shadow-purple-600/20"
              >
                Enter Portal
              </button>
            </form>
          </div>
        ) : (
          /* Curation Triage Workstation */
          <div className="animate-spring-in flex flex-col gap-4">
            {/* Notification Toasts */}
            {successMsg && (
              <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2 animate-spring-in">
                <svg className="w-4 h-4 text-emerald-400 shrink-0" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                </svg>
                <span>{successMsg}</span>
              </div>
            )}

            {error && (
              <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs flex items-center justify-between animate-spring-in">
                <span>{error}</span>
                <button onClick={() => setError(null)} className="text-neutral-400 hover:text-white">✕</button>
              </div>
            )}

            {/* Queue Counter Bar */}
            <div className="flex items-center justify-between px-1">
              <span className="text-xs font-semibold text-neutral-300">
                Prioritized Queue: <span className="text-purple-400">{total} unreviewed items</span>
              </span>
              <button
                onClick={() => fetchQueue(adminKey)}
                className="text-[11px] text-neutral-400 hover:text-white flex items-center gap-1"
                disabled={loading}
              >
                <svg className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                </svg>
                <span>Refresh</span>
              </button>
            </div>

            {loading && queue.length === 0 ? (
              <div className="glass-panel p-12 text-center text-neutral-400 text-xs">
                Loading priority curation items...
              </div>
            ) : queue.length === 0 ? (
              <div className="glass-panel p-12 text-center">
                <div className="w-12 h-12 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center mx-auto mb-3">
                  ✓
                </div>
                <h3 className="text-base font-bold text-white mb-1">Queue Empty</h3>
                <p className="text-xs text-neutral-400">All high-priority additives in database have been curated.</p>
              </div>
            ) : (
              /* Active Item Triage Card */
              <div className="glass-panel p-6 border-white/10 flex flex-col gap-5">
                {/* Ingredient Header */}
                <div className="flex items-start justify-between">
                  <div>
                    <span className="text-[10px] uppercase font-bold tracking-wider text-purple-400 bg-purple-500/10 border border-purple-500/20 px-2 py-0.5 rounded-md">
                      Frequency Rank: {currentItem.scan_frequency} Scans
                    </span>
                    <h2 className="text-2xl font-extrabold tracking-tight text-white mt-1 capitalize">
                      {currentItem.canonical_name}
                    </h2>
                    <p className="text-[11px] text-neutral-400 mt-0.5">ID: {currentItem.id}</p>
                  </div>

                  <span className="text-xs py-1 px-2.5 rounded-full bg-amber-500/10 text-amber-300 border border-amber-500/20 font-medium">
                    Unreviewed
                  </span>
                </div>

                {/* Aliases List */}
                {currentItem.aliases && currentItem.aliases.length > 0 && (
                  <div>
                    <span className="text-[11px] font-semibold text-neutral-400 block mb-1.5">Known Aliases on Labels:</span>
                    <div className="flex flex-wrap gap-1.5">
                      {currentItem.aliases.map((al, idx) => (
                        <span key={idx} className="text-xs py-0.5 px-2 rounded-md bg-white/5 border border-white/10 text-neutral-300">
                          {al}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Form Inputs */}
                <div className="space-y-3 pt-2 border-t border-white/5">
                  <div>
                    <label className="text-[11px] font-medium text-neutral-300 block mb-1">
                      Scientific / Regulatory Citation URL <span className="text-red-400">*</span>
                    </label>
                    <input
                      type="url"
                      placeholder="https://www.fda.gov/food/food-additives or EFSA link"
                      value={citationUrl}
                      onChange={(e) => setCitationUrl(e.target.value)}
                      className="w-full py-2 px-3.5 rounded-xl bg-white/5 border border-white/10 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-purple-500 transition-colors"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-medium text-neutral-300 block mb-1">
                      Curator Identifier / Clinical Notes
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        placeholder="Curator email or ID"
                        value={curatorId}
                        onChange={(e) => setCuratorId(e.target.value)}
                        className="w-full py-2 px-3 rounded-xl bg-white/5 border border-white/10 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-purple-500"
                      />
                      <input
                        type="text"
                        placeholder="Optional rationale notes"
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        className="w-full py-2 px-3 rounded-xl bg-white/5 border border-white/10 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-purple-500"
                      />
                    </div>
                  </div>
                </div>

                {/* 1-Click Action Buttons with Keyboard Shortcuts */}
                <div className="pt-3 border-t border-white/5">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11px] font-semibold text-neutral-300">Assign Severity Tier:</span>
                    <span className="text-[10px] text-neutral-500">Shortcuts: 1 (Low), 2 (Mod), 3 (High)</span>
                  </div>

                  <div className="grid grid-cols-3 gap-2.5">
                    <button
                      onClick={() => handleAssignTier('Low')}
                      disabled={submitting}
                      className="apple-button py-3 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/30 text-emerald-300 font-semibold text-xs flex flex-col items-center gap-0.5"
                    >
                      <span>Low Tier (2 pts)</span>
                      <span className="text-[10px] text-emerald-400/70 font-normal">Common / Safe [1]</span>
                    </button>

                    <button
                      onClick={() => handleAssignTier('Moderate')}
                      disabled={submitting}
                      className="apple-button py-3 rounded-xl bg-amber-600/20 hover:bg-amber-600/30 border border-amber-500/30 text-amber-300 font-semibold text-xs flex flex-col items-center gap-0.5"
                    >
                      <span>Moderate (8 pts)</span>
                      <span className="text-[10px] text-amber-400/70 font-normal">Moderate Risk [2]</span>
                    </button>

                    <button
                      onClick={() => handleAssignTier('High')}
                      disabled={submitting}
                      className="apple-button py-3 rounded-xl bg-red-600/20 hover:bg-red-600/30 border border-red-500/30 text-red-300 font-semibold text-xs flex flex-col items-center gap-0.5"
                    >
                      <span>High Tier (20 pts)</span>
                      <span className="text-[10px] text-red-400/70 font-normal">Hazard / High Concern [3]</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
