'use client';

import React, { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/apiFetch';

interface HistoryItem {
  scan_id: string;
  created_at: string;
  status: string;
  score: number | null;
  ingredient_count: number;
  allergen_alerts: string[];
}

interface HistoryDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectScan: (scanId: string) => void;
}

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

export const HistoryDrawer: React.FC<HistoryDrawerProps> = ({ isOpen, onClose, onSelectScan }) => {
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [loading, setLoading] = useState(false);

  // Clear in-memory history when signing out
  useEffect(() => {
    const handleSignedOut = () => {
      setHistory([]);
    };
    window.addEventListener('auth:signed-out', handleSignedOut);
    return () => window.removeEventListener('auth:signed-out', handleSignedOut);
  }, []);

  useEffect(() => {
    if (isOpen) {
      setLoading(true);
      apiFetch(`${API_BASE}/api/scans`)
        .then(async (res) => {
          if (!res.ok) {
            if (res.status === 401) {
              onClose();
              return [];
            }
            throw new Error(`Failed to load history: ${res.status}`);
          }
          return res.json();
        })
        .then((data) => {
          if (Array.isArray(data)) {
            setHistory(data);
          }
        })
        .catch((err) => console.error('Failed to load history:', err))
        .finally(() => setLoading(false));
    }
  }, [isOpen, onClose]);

  const handleDelete = async (e: React.MouseEvent, scanId: string) => {
    e.stopPropagation();
    try {
      const res = await apiFetch(`${API_BASE}/api/scans/${scanId}`, { method: 'DELETE' });
      if (res.ok) {
        setHistory((prev) => prev.filter((item) => item.scan_id !== scanId));
      }
    } catch (err) {
      console.error('Failed to delete scan:', err);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-md animate-spring-in">
      <div className="w-full max-w-md glass-panel p-6 bg-neutral-900/90 border border-white/10 shadow-2xl max-h-[85vh] flex flex-col">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-white">Scan History</h3>
          <button onClick={onClose} className="apple-button text-neutral-400 hover:text-white p-1 cursor-pointer">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
          {loading ? (
            <p className="text-center text-xs text-neutral-400 py-8">Loading past scans...</p>
          ) : history.length === 0 ? (
            <p className="text-center text-xs text-neutral-500 py-8">No past scans recorded yet.</p>
          ) : (
            history.map((item) => {
              const dateStr = new Date(item.created_at).toLocaleDateString(undefined, {
                month: 'short',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              });

              return (
                <div
                  key={item.scan_id}
                  onClick={() => {
                    onSelectScan(item.scan_id);
                    onClose();
                  }}
                  className="apple-button p-3.5 bg-black/30 hover:bg-white/5 border border-white/5 hover:border-white/10 rounded-xl flex items-center justify-between gap-3 cursor-pointer transition-all"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-neutral-200">
                        {item.ingredient_count} ingredients
                      </span>
                      {item.score !== null && (
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                            item.score >= 80
                              ? 'bg-green-500/20 text-green-400'
                              : item.score >= 50
                              ? 'bg-amber-500/20 text-amber-400'
                              : 'bg-red-500/20 text-red-400'
                          }`}
                        >
                          {item.score} / 100
                        </span>
                      )}
                    </div>

                    <p className="text-[10px] text-neutral-400 mt-0.5">{dateStr}</p>

                    {item.allergen_alerts.length > 0 && (
                      <p className="text-[10px] text-red-400 mt-1 font-medium">
                        Alert: {item.allergen_alerts.join(', ')}
                      </p>
                    )}
                  </div>

                  <button
                    onClick={(e) => handleDelete(e, item.scan_id)}
                    className="apple-button p-2 text-neutral-500 hover:text-red-400 rounded-lg hover:bg-red-500/10 transition-colors cursor-pointer"
                    title="Delete scan"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
