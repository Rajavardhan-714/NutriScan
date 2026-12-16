'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { API_BASE_URL as API_BASE } from '../config';
import { apiFetch } from '../../lib/apiFetch';
import { DrawerSheet } from './ui/DrawerSheet';
import { ConfirmDialog } from './ui/ConfirmDialog';
import { Toast } from './ui/Toast';
import { Button } from './ui/Button';
import { Skeleton } from './ui/Skeleton';
import { HistoryRow, HistoryScanItem } from './HistoryRow';

export type HistoryGroupLabel = 'Today' | 'Yesterday' | 'Earlier this week' | 'Older';

export interface HistoryGroup {
  label: HistoryGroupLabel;
  items: HistoryScanItem[];
}

export function groupHistoryScans(
  items: HistoryScanItem[],
  now: Date = new Date()
): HistoryGroup[] {
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const msPerDay = 24 * 60 * 60 * 1000;

  const buckets: Record<HistoryGroupLabel, HistoryScanItem[]> = {
    Today: [],
    Yesterday: [],
    'Earlier this week': [],
    Older: [],
  };

  for (const item of items) {
    const parsed = new Date(item.created_at);
    if (Number.isNaN(parsed.getTime())) {
      buckets.Older.push(item);
      continue;
    }
    const itemDayStart = new Date(
      parsed.getFullYear(),
      parsed.getMonth(),
      parsed.getDate()
    ).getTime();
    const diffDays = Math.round((todayStart - itemDayStart) / msPerDay);

    if (diffDays <= 0) {
      buckets.Today.push(item);
    } else if (diffDays === 1) {
      buckets.Yesterday.push(item);
    } else if (diffDays <= 6) {
      buckets['Earlier this week'].push(item);
    } else {
      buckets.Older.push(item);
    }
  }

  const order: HistoryGroupLabel[] = ['Today', 'Yesterday', 'Earlier this week', 'Older'];
  return order.filter((label) => buckets[label].length > 0).map((label) => ({
    label,
    items: buckets[label],
  }));
}

export interface HistoryDrawerContentProps {
  items: HistoryScanItem[];
  loading: boolean;
  error: string | null;
  deleteError: string | null;
  swipedScanId: string | null;
  onSwipeOpenChange: (scanId: string | null) => void;
  onRetry: () => void;
  onScanLabel: () => void;
  onSelectScan: (scanId: string) => void;
  onRequestDelete: (item: HistoryScanItem) => void;
  onSwipeDelete: (item: HistoryScanItem) => void;
  compareMode?: boolean;
  selectedCompareIds?: string[];
  canCompare?: boolean;
  onToggleCompareMode?: () => void;
  onToggleCompareSelect?: (scanId: string) => void;
  onConfirmCompare?: () => void;
}

export function HistoryDrawerContent({
  items,
  loading,
  error,
  deleteError,
  swipedScanId,
  onSwipeOpenChange,
  onRetry,
  onScanLabel,
  onSelectScan,
  onRequestDelete,
  onSwipeDelete,
  compareMode = false,
  selectedCompareIds = [],
  canCompare = false,
  onToggleCompareMode,
  onToggleCompareSelect,
  onConfirmCompare,
}: HistoryDrawerContentProps) {
  const countLabel = `${items.length} ${items.length === 1 ? 'scan' : 'scans'}`;
  const groups = groupHistoryScans(items);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <span className="font-label text-[13px] font-medium text-muted-teal tabular-nums">
          {loading ? 'Loading...' : compareMode ? 'Select 2 completed scans' : countLabel}
        </span>
        {!loading && !error && (canCompare || compareMode) && onToggleCompareMode && (
          <Button
            variant={compareMode ? 'ghost' : 'outline'}
            size="sm"
            onClick={onToggleCompareMode}
          >
            {compareMode ? 'Cancel' : 'Compare'}
          </Button>
        )}
      </div>

      {deleteError && (
        <div
          role="alert"
          className="bg-cream border border-[rgba(11,59,60,0.08)] border-l-4 border-l-tangerine rounded-[18px] p-4"
        >
          <p className="font-body text-[14px] text-deep-teal">{deleteError}</p>
        </div>
      )}

      {loading ? (
        <div aria-busy="true" aria-label="Loading scan history" className="flex flex-col gap-3">
          <Skeleton className="h-4 w-20 rounded-md bg-cream" />
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="bg-cream border border-[rgba(11,59,60,0.08)] rounded-[18px] min-h-[72px] p-3 pl-3.5 flex items-center gap-3"
            >
              <Skeleton className="w-12 h-12 rounded-full shrink-0" />
              <div className="flex-1 flex flex-col gap-2">
                <Skeleton className="h-4 w-3/4 rounded-md" />
                <Skeleton className="h-3 w-1/3 rounded-md" />
              </div>
            </div>
          ))}
        </div>
      ) : error ? (
        <div
          role="alert"
          className="bg-cream border border-[rgba(11,59,60,0.08)] border-l-4 border-l-tangerine rounded-[18px] p-5 flex flex-col items-start gap-4"
        >
          <p className="font-body text-[15px] font-medium text-deep-teal">{error}</p>
          <Button variant="outline" onClick={onRetry}>
            Try again
          </Button>
        </div>
      ) : items.length === 0 ? (
        <div className="py-10 px-4 flex flex-col items-center text-center gap-5">
          {/* Line illustration in Deep Teal stroke + Cream fill */}
          <svg
            aria-hidden="true"
            viewBox="0 0 120 96"
            className="w-28 h-24 text-deep-teal"
            fill="none"
          >
            <rect
              x="22"
              y="14"
              width="58"
              height="68"
              rx="10"
              fill="var(--color-cream)"
              stroke="currentColor"
              strokeWidth="2.5"
            />
            <path
              d="M34 32h34M34 44h26M34 56h18"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            <circle
              cx="80"
              cy="62"
              r="16"
              fill="var(--color-cream)"
              stroke="currentColor"
              strokeWidth="2.5"
            />
            <path
              d="M92 74l10 10"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
          </svg>
          <p className="font-body text-[15px] text-muted-teal max-w-[240px]">
            No scans yet. Your first scan will appear here.
          </p>
          <Button variant="primary" onClick={onScanLabel}>
            Scan a label
          </Button>
        </div>
      ) : (
        <div
          className="flex flex-col gap-5"
          onScroll={() => {
            if (swipedScanId) onSwipeOpenChange(null);
          }}
        >
          {groups.map((group) => (
            <section key={group.label} className="flex flex-col gap-2.5">
              <h3 className="font-label text-[12px] font-semibold uppercase tracking-[0.14em] text-muted-teal px-1">
                {group.label}
              </h3>
              <div className="flex flex-col gap-2.5">
                {group.items.map((item) => {
                  const isSelected = selectedCompareIds.includes(item.scan_id);
                  const isEligible = item.status === 'completed' && item.score !== null;
                  const selectionDisabled =
                    compareMode &&
                    (!isEligible || (selectedCompareIds.length >= 2 && !isSelected));

                  return (
                    <HistoryRow
                      key={item.scan_id}
                      item={item}
                      onSelect={onSelectScan}
                      onRequestDelete={onRequestDelete}
                      onSwipeDelete={onSwipeDelete}
                      isSwipedOpen={swipedScanId === item.scan_id}
                      onSwipeOpenChange={onSwipeOpenChange}
                      selectionMode={compareMode}
                      isSelected={isSelected}
                      selectionDisabled={selectionDisabled}
                      onToggleSelect={onToggleCompareSelect}
                    />
                  );
                })}
              </div>
            </section>
          ))}

          {compareMode && (
            <div className="sticky bottom-0 pt-3 pb-1 bg-gradient-to-t from-sand via-sand to-transparent">
              <Button
                variant="primary"
                size="md"
                className="w-full"
                disabled={selectedCompareIds.length !== 2}
                onClick={onConfirmCompare}
              >
                {`Compare Selected (${selectedCompareIds.length}/2)`}
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

interface PendingDeleteState {
  item: HistoryScanItem;
  index: number;
  wasActiveScan: boolean;
}

export interface HistoryDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectScan: (scanId: string) => void;
  activeScanId?: string | null;
  onActiveScanDeleted?: () => void;
  onCompareScans?: (leftId: string, rightId: string) => void;
}

export function HistoryDrawer({
  isOpen,
  onClose,
  onSelectScan,
  activeScanId = null,
  onActiveScanDeleted,
  onCompareScans,
}: HistoryDrawerProps) {
  const [items, setItems] = useState<HistoryScanItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<HistoryScanItem | null>(null);
  const [swipedScanId, setSwipedScanId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [compareMode, setCompareMode] = useState(false);
  const [selectedCompareIds, setSelectedCompareIds] = useState<string[]>([]);

  const pendingDeleteRef = useRef<PendingDeleteState | null>(null);
  const needsRefetchRef = useRef(false);
  const isMountedRef = useRef(true);
  const isOpenRef = useRef(isOpen);
  const listWrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    isOpenRef.current = isOpen;
  }, [isOpen]);

  // Close any revealed mobile swipe action when the DrawerSheet scroll container scrolls
  useEffect(() => {
    if (!isOpen) return;
    const scrollEl = listWrapperRef.current?.parentElement;
    if (!scrollEl) return;
    const handleScroll = () => setSwipedScanId(null);
    scrollEl.addEventListener('scroll', handleScroll, { passive: true });
    return () => scrollEl.removeEventListener('scroll', handleScroll);
  }, [isOpen]);

  const fetchHistory = useCallback(async () => {
    setLoading(true);
    setError(null);
    setDeleteError(null);
    try {
      const res = await apiFetch(`${API_BASE}/api/scans`);
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data: HistoryScanItem[] = await res.json();
      if (isMountedRef.current) {
        setItems(data);
        needsRefetchRef.current = false;
      }
    } catch {
      if (isMountedRef.current) {
        setError("Couldn't load your history.");
      }
    } finally {
      if (isMountedRef.current) {
        setLoading(false);
      }
    }
  }, []);

  const flushPendingDelete = useCallback(async () => {
    const pending = pendingDeleteRef.current;
    if (!pending) return;
    pendingDeleteRef.current = null;
    if (isMountedRef.current) {
      setToastMessage(null);
    }

    try {
      const res = await apiFetch(
        `${API_BASE}/api/scans/${pending.item.scan_id}`,
        { method: 'DELETE' }
      );
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
    } catch {
      if (isMountedRef.current && isOpenRef.current) {
        setItems((prev) => {
          if (prev.some((x) => x.scan_id === pending.item.scan_id)) return prev;
          const copy = [...prev];
          const insertAt = Math.min(pending.index, copy.length);
          copy.splice(insertAt, 0, pending.item);
          return copy;
        });
        setDeleteError("Couldn't delete scan. Please try again.");
      } else {
        // Drawer closed or unmounted: mark stale so next open refetches from server
        needsRefetchRef.current = true;
      }
    }
  }, []);

  // Fetch fresh history when drawer opens (including after a failed background flush)
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      setSwipedScanId(null);
      setConfirmTarget(null);
      setCompareMode(false);
      setSelectedCompareIds([]);
    });
    if (isOpen) {
      if (needsRefetchRef.current || true) {
        fetchHistory();
      }
    } else {
      flushPendingDelete();
    }
    return () => cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  // Flush any pending delete on unmount
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      flushPendingDelete();
    };
  }, [flushPendingDelete]);

  const queueOptimisticDelete = useCallback(
    async (target: HistoryScanItem) => {
      // Commit any prior pending delete first
      if (pendingDeleteRef.current) {
        await flushPendingDelete();
      }

      setDeleteError(null);
      setSwipedScanId(null);

      let removedIndex = 0;
      setItems((prev) => {
        const idx = prev.findIndex((x) => x.scan_id === target.scan_id);
        removedIndex = idx >= 0 ? idx : 0;
        return prev.filter((x) => x.scan_id !== target.scan_id);
      });

      const wasActiveScan = Boolean(activeScanId && activeScanId === target.scan_id);
      pendingDeleteRef.current = {
        item: target,
        index: removedIndex,
        wasActiveScan,
      };

      // Requirement 1: Return to idle home immediately if deleting the currently open scan
      if (wasActiveScan) {
        onActiveScanDeleted?.();
      }

      setToastMessage('Scan deleted.');
    },
    [activeScanId, flushPendingDelete, onActiveScanDeleted]
  );

  const handleConfirmDelete = async () => {
    if (!confirmTarget) return;
    const target = confirmTarget;
    setConfirmTarget(null);
    await queueOptimisticDelete(target);
  };

  const handleUndoDelete = () => {
    const pending = pendingDeleteRef.current;
    if (!pending) return;

    pendingDeleteRef.current = null;
    setToastMessage(null);

    setItems((prev) => {
      if (prev.some((x) => x.scan_id === pending.item.scan_id)) return prev;
      const copy = [...prev];
      const insertAt = Math.min(pending.index, copy.length);
      copy.splice(insertAt, 0, pending.item);
      return copy;
    });

    if (pending.wasActiveScan) {
      onSelectScan(pending.item.scan_id);
    }
  };

  const handleSelectScan = (scanId: string) => {
    onSelectScan(scanId);
    onClose();
  };

  const completedCount = items.filter(
    (item) => item.status === 'completed' && item.score !== null
  ).length;
  const canCompare = Boolean(onCompareScans) && completedCount >= 2;

  const handleToggleCompareMode = () => {
    setCompareMode((prev) => !prev);
    setSelectedCompareIds([]);
    setSwipedScanId(null);
  };

  const handleToggleCompareSelect = (scanId: string) => {
    setSelectedCompareIds((prev) => {
      if (prev.includes(scanId)) {
        return prev.filter((id) => id !== scanId);
      }
      if (prev.length >= 2) {
        return prev;
      }
      return [...prev, scanId];
    });
  };

  const handleConfirmCompare = () => {
    if (selectedCompareIds.length !== 2 || !onCompareScans) return;
    const [leftId, rightId] = selectedCompareIds;
    setCompareMode(false);
    setSelectedCompareIds([]);
    onCompareScans(leftId, rightId);
    onClose();
  };

  return (
    <>
      <DrawerSheet isOpen={isOpen} onClose={onClose} title="History" variant="drawer">
        <div ref={listWrapperRef}>
          <HistoryDrawerContent
            items={items}
            loading={loading}
            error={error}
            deleteError={deleteError}
            swipedScanId={swipedScanId}
            onSwipeOpenChange={setSwipedScanId}
            onRetry={fetchHistory}
            onScanLabel={onClose}
            onSelectScan={handleSelectScan}
            onRequestDelete={(item) => setConfirmTarget(item)}
            onSwipeDelete={(item) => {
              void queueOptimisticDelete(item);
            }}
            compareMode={compareMode}
            selectedCompareIds={selectedCompareIds}
            canCompare={canCompare}
            onToggleCompareMode={handleToggleCompareMode}
            onToggleCompareSelect={handleToggleCompareSelect}
            onConfirmCompare={handleConfirmCompare}
          />
        </div>
      </DrawerSheet>

      <ConfirmDialog
        isOpen={Boolean(confirmTarget)}
        title="Delete this scan?"
        description="This will remove the scan from your history."
        confirmText="Delete"
        cancelText="Cancel"
        isDestructive={true}
        onConfirm={() => {
          void handleConfirmDelete();
        }}
        onCancel={() => setConfirmTarget(null)}
      />

      <Toast
        message={toastMessage}
        actionText="Undo"
        onAction={handleUndoDelete}
        onClose={() => {
          void flushPendingDelete();
        }}
        durationMs={7000}
        variant="deep-teal"
      />
    </>
  );
}
