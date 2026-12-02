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
      const id = requestAnimationFrame(() => {
        setAdminKey(saved);
        setIsAuthenticated(true);
      });
      return () => cancelAnimationFrame(id);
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
      const id = requestAnimationFrame(() => {
        void fetchQueue(adminKey);
      });
      return () => cancelAnimationFrame(id);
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

  const handleAssignTier = async (tier: 'Harmless' | 'Low' | 'Moderate' | 'High') => {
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

  // Keyboard shortcut listener (0 for Harmless, 1 for Low, 2 for Moderate, 3 for High)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't trigger shortcuts if user is typing in inputs
      if (['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement)?.tagName)) {
        return;
      }
      if (e.key === '0') {
        e.preventDefault();
        handleAssignTier('Harmless');
      } else if (e.key === '1') {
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
    <div className="flex-1 flex flex-col min-h-screen bg-cream text-deep-teal font-body">
      {/* Top Header */}
      <header className="sticky top-0 z-30 bg-cream border-b border-[rgba(11,59,60,0.08)] px-4 sm:px-8 h-[72px] flex items-center justify-between max-w-[1120px] mx-auto w-full">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="w-10 h-10 rounded-inner bg-sand border border-[rgba(11,59,60,0.12)] flex items-center justify-center text-deep-teal font-display font-bold text-[16px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tangerine"
          >
            C
          </Link>
          <div>
            <h1 className="font-display text-[18px] font-bold tracking-[-0.03em] text-deep-teal leading-none">
              NutriScan Curator
            </h1>
            <span className="font-body text-[12px] text-muted-teal font-medium">
              Nutritionist Verification &amp; Curation Portal
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <Link
            href="/"
            className="apple-button min-h-[44px] px-4 rounded-full bg-cream border border-[rgba(11,59,60,0.2)] text-deep-teal font-label text-[13px] font-semibold inline-flex items-center justify-center hover:bg-sand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tangerine"
          >
            Back to Scanner
          </Link>
          {isAuthenticated && (
            <button
              onClick={handleLogout}
              className="apple-button min-h-[44px] px-4 rounded-full bg-tangerine/10 border border-tangerine/30 text-tangerine font-label text-[13px] font-semibold inline-flex items-center justify-center hover:bg-tangerine/15 cursor-pointer"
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
          <div className="my-auto bg-sand border border-[rgba(11,59,60,0.08)] rounded-card p-8 text-center animate-spring-in max-w-md mx-auto w-full">
            <h2 className="font-display text-[22px] font-bold tracking-[-0.03em] text-deep-teal mb-2 inline-flex items-center justify-center gap-2.5">
              <svg aria-hidden="true" className="w-5 h-5 text-deep-teal shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
              </svg>
              <span>Curator Access</span>
            </h2>
            <p className="font-body text-[14px] text-muted-teal mb-6 leading-relaxed">
              Enter your Curator Secret Token to review uncurated ingredient tiers and publish clinical citations.
            </p>

            {error && (
              <div role="alert" className="mb-4 p-3.5 rounded-inner bg-cream border border-tangerine/40 text-deep-teal text-[13px] text-left">
                {error}
              </div>
            )}

            <form onSubmit={handleLogin} className="flex flex-col gap-3">
              <input
                type="password"
                placeholder="Enter Curator Token (e.g. dev-curator-secret)"
                value={adminKey}
                onChange={(e) => setAdminKey(e.target.value)}
                className="w-full h-[48px] px-4 rounded-inner bg-cream border border-deep-teal text-[15px] text-deep-teal placeholder:text-muted-teal focus:outline-none focus:border-tangerine focus:ring-2 focus:ring-tangerine transition-colors"
                autoFocus
              />
              <button
                type="submit"
                className="apple-button w-full h-[48px] px-4 rounded-full bg-tangerine hover:opacity-95 text-cream font-label font-semibold text-[16px] shadow-sm cursor-pointer"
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
              <div role="status" className="p-3.5 rounded-inner bg-cream border border-leaf/50 text-deep-teal text-[13px] font-medium flex items-center gap-2.5 animate-spring-in">
                <svg aria-hidden="true" className="w-4 h-4 text-leaf shrink-0" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M20 6 9 17l-5-5" />
                </svg>
                <span>{successMsg}</span>
              </div>
            )}

            {error && (
              <div role="alert" className="p-3.5 rounded-inner bg-cream border border-tangerine/40 text-deep-teal text-[13px] flex items-center justify-between gap-2 animate-spring-in">
                <span>{error}</span>
                <button
                  type="button"
                  onClick={() => setError(null)}
                  aria-label="Dismiss error"
                  className="w-8 h-8 rounded-full text-muted-teal hover:text-deep-teal inline-flex items-center justify-center cursor-pointer"
                >
                  ×
                </button>
              </div>
            )}

            {/* Queue Counter Bar */}
            <div className="flex items-center justify-between px-1">
              <span className="font-label text-[13px] font-semibold text-deep-teal">
                Prioritized Queue: <span className="text-tangerine tabular-nums">{total} unreviewed items</span>
              </span>
              <button
                type="button"
                onClick={() => fetchQueue(adminKey)}
                className="min-h-[36px] px-3 rounded-full bg-sand border border-[rgba(11,59,60,0.12)] text-[12px] font-label font-semibold text-deep-teal hover:bg-sand/70 flex items-center gap-1.5 cursor-pointer"
                disabled={loading}
              >
                <svg aria-hidden="true" className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                </svg>
                <span>Refresh</span>
              </button>
            </div>

            {loading && queue.length === 0 ? (
              <div className="bg-sand border border-[rgba(11,59,60,0.08)] rounded-card p-12 text-center text-muted-teal text-[14px]">
                Loading priority curation items...
              </div>
            ) : queue.length === 0 ? (
              <div className="bg-sand border border-[rgba(11,59,60,0.08)] rounded-card p-12 text-center">
                <div className="w-12 h-12 rounded-full bg-leaf/20 border border-leaf text-deep-teal flex items-center justify-center mx-auto mb-3">
                  <svg aria-hidden="true" className="w-6 h-6 text-leaf" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M20 6 9 17l-5-5" />
                  </svg>
                </div>
                <h3 className="font-display text-[18px] font-bold text-deep-teal mb-1">Queue Empty</h3>
                <p className="font-body text-[14px] text-muted-teal">
                  All high-priority additives in database have been curated.
                </p>
              </div>
            ) : (
              /* Active Item Triage Card */
              <div className="bg-sand border border-[rgba(11,59,60,0.08)] rounded-card p-6 flex flex-col gap-5">
                {/* Ingredient Header */}
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="font-label text-[11px] uppercase font-bold tracking-wider text-deep-teal bg-cream border border-[rgba(11,59,60,0.12)] px-2.5 py-1 rounded-full inline-block tabular-nums">
                      Frequency Rank: {currentItem.scan_frequency} Scans
                    </span>
                    <h2 className="font-display text-[26px] font-bold tracking-[-0.03em] text-deep-teal mt-2 capitalize">
                      {currentItem.canonical_name}
                    </h2>
                    <p className="font-body text-[12px] text-muted-teal mt-0.5">ID: {currentItem.id}</p>
                  </div>

                  <span className="font-label text-[12px] py-1 px-3 rounded-full bg-honey-yellow/25 text-deep-teal border border-honey-yellow font-semibold shrink-0">
                    Unreviewed
                  </span>
                </div>

                {/* Aliases List */}
                {currentItem.aliases && currentItem.aliases.length > 0 && (
                  <div>
                    <span className="font-label text-[12px] font-semibold text-muted-teal block mb-1.5">
                      Known Aliases on Labels:
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {currentItem.aliases.map((al, idx) => (
                        <span key={idx} className="text-[12px] py-0.5 px-2.5 rounded-full bg-cream border border-[rgba(11,59,60,0.12)] text-deep-teal">
                          {al}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Form Inputs */}
                <div className="space-y-3 pt-3 border-t border-[rgba(11,59,60,0.08)]">
                  <div>
                    <label className="font-label text-[13px] font-semibold text-deep-teal block mb-1.5">
                      Scientific / Regulatory Citation URL <span className="text-deep-teal">*</span>
                    </label>
                    <input
                      type="url"
                      placeholder="https://www.fda.gov/food/food-additives or EFSA link"
                      value={citationUrl}
                      onChange={(e) => setCitationUrl(e.target.value)}
                      className="w-full h-[44px] px-3.5 rounded-inner bg-cream border border-deep-teal text-[14px] text-deep-teal placeholder:text-muted-teal focus:outline-none focus:border-tangerine focus:ring-2 focus:ring-tangerine transition-colors"
                    />
                  </div>

                  <div>
                    <label className="font-label text-[13px] font-semibold text-deep-teal block mb-1.5">
                      Curator Identifier / Clinical Notes
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <input
                        type="text"
                        placeholder="Curator email or ID"
                        value={curatorId}
                        onChange={(e) => setCuratorId(e.target.value)}
                        className="w-full h-[44px] px-3.5 rounded-inner bg-cream border border-deep-teal text-[14px] text-deep-teal placeholder:text-muted-teal focus:outline-none focus:border-tangerine focus:ring-2 focus:ring-tangerine"
                      />
                      <input
                        type="text"
                        placeholder="Optional rationale notes"
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        className="w-full h-[44px] px-3.5 rounded-inner bg-cream border border-deep-teal text-[14px] text-deep-teal placeholder:text-muted-teal focus:outline-none focus:border-tangerine focus:ring-2 focus:ring-tangerine"
                      />
                    </div>
                  </div>
                </div>

                {/* 1-Click Action Buttons with Keyboard Shortcuts */}
                <div className="pt-3 border-t border-[rgba(11,59,60,0.08)]">
                  <div className="flex items-center justify-between mb-2.5">
                    <span className="font-label text-[13px] font-semibold text-deep-teal">Assign Severity Tier:</span>
                    <span className="font-body text-[12px] text-muted-teal">Shortcuts: 0 (Harmless), 1 (Low), 2 (Mod), 3 (High)</span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <button
                      type="button"
                      onClick={() => handleAssignTier('Harmless')}
                      disabled={submitting}
                      className="apple-button py-3 px-2 rounded-inner bg-leaf/10 hover:bg-leaf/20 border border-leaf/60 text-deep-teal font-label font-semibold text-[13px] flex flex-col items-center gap-0.5 cursor-pointer"
                    >
                      <span>Harmless (0 pts)</span>
                      <span className="text-[11px] text-muted-teal font-normal">0-Penalty [0]</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAssignTier('Low')}
                      disabled={submitting}
                      className="apple-button py-3 px-2 rounded-inner bg-leaf/20 hover:bg-leaf/30 border border-leaf text-deep-teal font-label font-semibold text-[13px] flex flex-col items-center gap-0.5 cursor-pointer"
                    >
                      <span>Low Tier (2 pts)</span>
                      <span className="text-[11px] text-muted-teal font-normal">Common / Safe [1]</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleAssignTier('Moderate')}
                      disabled={submitting}
                      className="apple-button py-3 px-2 rounded-inner bg-honey-yellow/25 hover:bg-honey-yellow/35 border border-honey-yellow text-deep-teal font-label font-semibold text-[13px] flex flex-col items-center gap-0.5 cursor-pointer"
                    >
                      <span>Moderate (8 pts)</span>
                      <span className="text-[11px] text-muted-teal font-normal">Moderate Risk [2]</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleAssignTier('High')}
                      disabled={submitting}
                      className="apple-button py-3 px-2 rounded-inner bg-tangerine/15 hover:bg-tangerine/25 border border-tangerine text-deep-teal font-label font-semibold text-[13px] flex flex-col items-center gap-0.5 cursor-pointer"
                    >
                      <span>High Tier (20 pts)</span>
                      <span className="text-[11px] text-muted-teal font-normal">High Concern [3]</span>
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
