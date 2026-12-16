'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Chip } from './ui/Chip';

export interface HistoryScanItem {
  scan_id: string;
  created_at: string;
  status: string;
  score: number | null;
  ingredient_count: number;
  allergen_alerts: string[];
}

export interface HistoryRowProps {
  item: HistoryScanItem;
  onSelect: (scanId: string) => void;
  onRequestDelete: (item: HistoryScanItem) => void;
  onSwipeDelete: (item: HistoryScanItem) => void;
  isSwipedOpen: boolean;
  onSwipeOpenChange: (scanId: string | null) => void;
  disabled?: boolean;
  selectionMode?: boolean;
  isSelected?: boolean;
  selectionDisabled?: boolean;
  onToggleSelect?: (scanId: string) => void;
}

const SWIPE_ACTIVATE_PX = 10;
const SWIPE_OPEN_THRESHOLD_PX = 48;
const SWIPE_ACTION_WIDTH_PX = 92;

export function getScoreRingBorderClass(score: number | null): string {
  if (score === null) return 'border-deep-teal/30';
  if (score >= 70) return 'border-leaf';
  if (score >= 40) return 'border-honey-yellow';
  return 'border-tangerine';
}

export function formatHistoryTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

export function HistoryRow({
  item,
  onSelect,
  onRequestDelete,
  onSwipeDelete,
  isSwipedOpen,
  onSwipeOpenChange,
  disabled = false,
  selectionMode = false,
  isSelected = false,
  selectionDisabled = false,
  onToggleSelect,
}: HistoryRowProps) {
  const [dragOffset, setDragOffset] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [timeLabel, setTimeLabel] = useState('');

  const pointerStartRef = useRef<{ x: number; y: number; pointerId: number } | null>(null);
  const horizontalLockedRef = useRef(false);
  const didSwipeRef = useRef(false);

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      setTimeLabel(formatHistoryTime(item.created_at));
    });
    return () => cancelAnimationFrame(id);
  }, [item.created_at]);
  const ingredientLabel =
    item.ingredient_count === 1 ? '1 ingredient' : `${item.ingredient_count} ingredients`;
  const hasAllergenAlert = item.allergen_alerts && item.allergen_alerts.length > 0;

  const currentTranslate = selectionMode
    ? 0
    : isDragging
      ? dragOffset
      : isSwipedOpen
        ? -SWIPE_ACTION_WIDTH_PX
        : 0;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || selectionMode) return;
    // Support touch and pen swipes without interfering with desktop mouse clicks
    if (e.pointerType === 'mouse') return;

    // Close any other open row when touching this row
    if (!isSwipedOpen) {
      onSwipeOpenChange(null);
    }

    pointerStartRef.current = { x: e.clientX, y: e.clientY, pointerId: e.pointerId };
    horizontalLockedRef.current = false;
    didSwipeRef.current = false;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = pointerStartRef.current;
    if (!start || start.pointerId !== e.pointerId) return;

    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;

    if (!horizontalLockedRef.current) {
      if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > SWIPE_ACTIVATE_PX) {
        // Vertical scroll intent: release horizontal tracking
        pointerStartRef.current = null;
        setIsDragging(false);
        setDragOffset(0);
        return;
      }
      if (Math.abs(dx) > SWIPE_ACTIVATE_PX && Math.abs(dx) > Math.abs(dy)) {
        horizontalLockedRef.current = true;
        didSwipeRef.current = true;
        setIsDragging(true);
      } else {
        return;
      }
    }

    const baseOffset = isSwipedOpen ? -SWIPE_ACTION_WIDTH_PX : 0;
    const nextOffset = Math.max(-SWIPE_ACTION_WIDTH_PX, Math.min(0, baseOffset + dx));
    setDragOffset(nextOffset);
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = pointerStartRef.current;
    if (!start || start.pointerId !== e.pointerId) return;

    if (horizontalLockedRef.current) {
      const shouldOpen = dragOffset <= -SWIPE_OPEN_THRESHOLD_PX;
      onSwipeOpenChange(shouldOpen ? item.scan_id : null);
    }

    pointerStartRef.current = null;
    horizontalLockedRef.current = false;
    setIsDragging(false);
    setDragOffset(0);
  };

  const handleOpenClick = () => {
    if (disabled) return;
    if (selectionMode) {
      if (!selectionDisabled) {
        onToggleSelect?.(item.scan_id);
      }
      return;
    }
    if (didSwipeRef.current) {
      didSwipeRef.current = false;
      return;
    }
    if (isSwipedOpen) {
      onSwipeOpenChange(null);
      return;
    }
    onSelect(item.scan_id);
  };

  const isRowDisabled = disabled || (selectionMode && selectionDisabled);

  return (
    <div
      className={`relative overflow-hidden rounded-[18px] bg-cream border transition-colors ${
        selectionMode && isSelected
          ? 'border-tangerine ring-2 ring-tangerine/30'
          : 'border-[rgba(11,59,60,0.08)]'
      }`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
    >
      {/* Mobile swipe-revealed Tangerine Delete action */}
      <div className="absolute inset-y-0 right-0 w-[92px] bg-tangerine flex items-center justify-center">
        <button
          type="button"
          onClick={() => onSwipeDelete(item)}
          disabled={disabled}
          tabIndex={isSwipedOpen ? 0 : -1}
          aria-hidden={!isSwipedOpen}
          aria-label={`Confirm delete scan from ${timeLabel || 'history'}`}
          className="w-full h-full min-h-[44px] px-3 text-cream font-label text-[15px] font-semibold inline-flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cream"
        >
          Delete
        </button>
      </div>

      {/* Sliding foreground row */}
      <div
        style={{ transform: `translateX(${currentTranslate}px)` }}
        className={`relative bg-cream min-h-[72px] p-3 pl-3.5 flex items-center gap-2 touch-pan-y ${
          isDragging ? '' : 'transition-transform duration-200 ease-out motion-reduce:transition-none'
        }`}
      >
        {/* Primary open / select button (not nested with delete button) */}
        <button
          type="button"
          onClick={handleOpenClick}
          disabled={isRowDisabled}
          role={selectionMode ? 'checkbox' : undefined}
          aria-checked={selectionMode ? isSelected : undefined}
          className={`flex-1 min-w-0 min-h-[44px] flex items-center gap-3 text-left rounded-[12px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tangerine ${
            isRowDisabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
          }`}
        >
          {selectionMode && (
            <span
              aria-hidden="true"
              className={`w-[22px] h-[22px] rounded-[7px] border-2 flex items-center justify-center shrink-0 transition-colors ${
                isSelected
                  ? 'bg-deep-teal border-deep-teal text-cream'
                  : 'bg-cream border-deep-teal/30 text-transparent'
              }`}
            >
              {isSelected && (
                <svg
                  viewBox="0 0 24 24"
                  className="w-3.5 h-3.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M20 6 9 17l-5-5" />
                </svg>
              )}
            </span>
          )}

          {/* Score-tier colored ring matching Stitch (Leaf >=70, Honey Yellow 40-69, Tangerine <40) */}
          <div
            aria-label={item.score !== null ? `Score ${item.score}` : 'Score unavailable'}
            className={`w-12 h-12 rounded-full border-[3px] ${getScoreRingBorderClass(item.score)} bg-cream flex items-center justify-center shrink-0`}
          >
            <span className="font-display text-[17px] font-bold text-deep-teal tabular-nums">
              {item.score !== null ? item.score : '--'}
            </span>
          </div>

          <div className="min-w-0 flex-1 flex flex-col gap-0.5">
            <span className="font-body text-[15px] font-semibold text-deep-teal truncate">
              {ingredientLabel}
            </span>
            {timeLabel && (
              <span
                suppressHydrationWarning
                className="font-body text-[13px] text-muted-teal tabular-nums"
              >
                {timeLabel}
              </span>
            )}
            {hasAllergenAlert && (
              <div className="pt-0.5">
                <Chip
                  label="Allergen alert"
                  variant="severity"
                  severity="high"
                  className="text-[11px] px-2 py-0.5"
                />
              </div>
            )}
          </div>

          {!selectionMode && (
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="w-4 h-4 text-muted-teal shrink-0"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M9 18l6-6-6-6" />
            </svg>
          )}
        </button>

        {/* Sibling keyboard-accessible 44x44 delete button */}
        {!selectionMode && (
          <button
            type="button"
            onClick={() => onRequestDelete(item)}
            disabled={disabled}
            aria-label={`Delete scan from ${timeLabel || 'history'}`}
            className="w-[44px] h-[44px] shrink-0 rounded-full text-muted-teal hover:bg-sand hover:text-deep-teal inline-flex items-center justify-center cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tangerine"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="w-[18px] h-[18px]"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
            </svg>
          </button>
        )}
      </div>
    </div>
  );
}
