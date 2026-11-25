'use client';

import React, { useState } from 'react';
import { ParsedItem, ScanResult, SeverityTier } from '../types';

interface ResultCardProps {
  result: ScanResult;
  explanations: Record<string, string>;
  onPatchIngredients: (ingredients: string[]) => void;
  onUndo: () => void;
  onReset: () => void;
}

export const ResultCard: React.FC<ResultCardProps> = ({
  result,
  explanations,
  onPatchIngredients,
  onUndo,
  onReset,
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [editableList, setEditableList] = useState<string[]>(
    result.items.map((i) => i.raw_name)
  );
  const [newIngredientInput, setNewIngredientInput] = useState('');
  const [showUndoBanner, setShowUndoBanner] = useState(false);

  const getScoreColor = (score: number) => {
    if (score >= 80) return { bg: 'bg-green-500/10', border: 'border-green-500/30', text: 'text-green-400', label: 'Good Safety Rating' };
    if (score >= 50) return { bg: 'bg-amber-500/10', border: 'border-amber-500/30', text: 'text-amber-400', label: 'Moderate Concerns' };
    return { bg: 'bg-red-500/10', border: 'border-red-500/30', text: 'text-red-400', label: 'High Risk' };
  };

  const scoreTheme = getScoreColor(result.score);

  const handleRemoveItem = (index: number) => {
    const updated = editableList.filter((_, i) => i !== index);
    setEditableList(updated);
    onPatchIngredients(updated);
    setShowUndoBanner(true);
  };

  const handleAddIngredient = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newIngredientInput.trim()) return;
    const updated = [...editableList, newIngredientInput.trim()];
    setEditableList(updated);
    setNewIngredientInput('');
    onPatchIngredients(updated);
    setShowUndoBanner(true);
  };

  const handleUndo = () => {
    onUndo();
    setShowUndoBanner(false);
  };

  // Group items by severity
  const severityOrder: Record<SeverityTier, number> = {
    High: 0,
    Moderate: 1,
    Low: 2,
    Unreviewed: 3,
    'Not in database': 4,
  };

  const sortedItems = [...result.items].sort(
    (a, b) => severityOrder[a.tier] - severityOrder[b.tier]
  );

  return (
    <div className="w-full max-w-lg mx-auto space-y-4 animate-spring-in">
      {/* Undo Toast */}
      {showUndoBanner && (
        <div className="p-3 bg-blue-500/20 border border-blue-500/30 rounded-xl flex items-center justify-between text-xs text-blue-200">
          <span>Ingredients updated. Score recalculated (&lt;50ms).</span>
          <button
            onClick={handleUndo}
            className="apple-button px-3 py-1 bg-blue-600 hover:bg-blue-500 rounded-lg text-white font-semibold text-xs"
          >
            Undo
          </button>
        </div>
      )}

      {/* Priority Allergen Alert Card */}
      {result.allergen_alerts.length > 0 && (
        <div className="p-4 bg-red-500/15 border border-red-500/30 rounded-2xl flex items-start gap-3 text-red-200">
          <div className="w-8 h-8 rounded-full bg-red-500/20 flex items-center justify-center shrink-0 text-red-400 mt-0.5">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
          </div>
          <div>
            <h4 className="font-semibold text-sm text-red-300">Allergen Alert</h4>
            <p className="text-xs text-red-200/90 mt-0.5">
              Contains allergens conflicting with your profile:{' '}
              <strong className="text-white underline">{result.allergen_alerts.join(', ')}</strong>.
              Score is capped at 40.
            </p>
          </div>
        </div>
      )}

      {/* Incomplete Analysis Warning Banner */}
      {result.incomplete_analysis && (
        <div className="p-3 bg-amber-500/15 border border-amber-500/30 rounded-xl flex items-center gap-2.5 text-xs text-amber-200">
          <svg className="w-4 h-4 text-amber-400 shrink-0" fill="currentColor" viewBox="0 0 20 20">
            <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
          </svg>
          <span>
            <strong>Incomplete Analysis:</strong> &ge;30% of ingredients are not in our database. High score reflects absence of data, not certified safety.
          </span>
        </div>
      )}

      {/* Primary Score Panel */}
      <div className={`glass-panel p-6 ${scoreTheme.border} ${scoreTheme.bg}`}>
        <div className="flex items-center justify-between mb-4">
          <div>
            <span className="text-xs text-neutral-400 font-medium">NutriScan Safety Score</span>
            <div className="flex items-baseline gap-2 mt-0.5">
              <span className={`text-5xl font-bold tracking-tight ${scoreTheme.text}`}>{result.score}</span>
              <span className="text-sm text-neutral-500 font-medium">/ 100</span>
            </div>
          </div>
          <div className="text-right">
            <span className={`inline-block px-3 py-1 rounded-full text-xs font-semibold ${scoreTheme.bg} ${scoreTheme.border} ${scoreTheme.text}`}>
              {scoreTheme.label}
            </span>
          </div>
        </div>

        <div className="w-full bg-neutral-800/80 rounded-full h-2 overflow-hidden mb-2">
          <div
            className={`h-full rounded-full transition-all duration-700 ${
              result.score >= 80 ? 'bg-green-500' : result.score >= 50 ? 'bg-amber-500' : 'bg-red-500'
            }`}
            style={{ width: `${Math.max(4, result.score)}%` }}
          />
        </div>
      </div>

      {/* Ingredient Breakdown & Inline Editing */}
      <div className="glass-panel p-5">
        <div className="flex items-center justify-between mb-3">
          <h4 className="text-sm font-semibold">Ingredients ({result.items.length})</h4>
          <button
            onClick={() => setIsEditing(!isEditing)}
            className="apple-button text-xs text-blue-400 hover:text-blue-300 font-medium"
          >
            {isEditing ? 'Done Editing' : 'Edit / Correct'}
          </button>
        </div>

        {isEditing && (
          <form onSubmit={handleAddIngredient} className="flex gap-2 mb-4">
            <input
              type="text"
              value={newIngredientInput}
              onChange={(e) => setNewIngredientInput(e.target.value)}
              placeholder="Add missing ingredient..."
              className="flex-1 bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-blue-500"
            />
            <button
              type="submit"
              className="apple-button px-3 py-2 bg-blue-600 rounded-xl text-xs font-semibold text-white"
            >
              Add
            </button>
          </form>
        )}

        <div className="space-y-2">
          {sortedItems.map((item, idx) => (
            <div
              key={idx}
              className="p-3 bg-black/20 border border-white/5 rounded-xl flex items-start justify-between gap-3 text-xs"
            >
              <div className="flex-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="font-semibold text-neutral-200">
                    {item.parent ? `${item.parent} → ${item.raw_name}` : item.raw_name}
                  </span>
                  {item.canonical_name !== item.raw_name && item.tier !== 'Not in database' && (
                    <span className="text-[10px] text-neutral-400">({item.canonical_name})</span>
                  )}
                  <span
                    className={`px-2 py-0.5 rounded-md text-[10px] font-semibold ${
                      item.tier === 'High'
                        ? 'bg-red-500/20 text-red-400'
                        : item.tier === 'Moderate'
                        ? 'bg-amber-500/20 text-amber-400'
                        : item.tier === 'Low'
                        ? 'bg-green-500/20 text-green-400'
                        : 'bg-neutral-800 text-neutral-400'
                    }`}
                  >
                    {item.tier}
                  </span>
                </div>

                {item.flags.length > 0 && (
                  <div className="flex gap-1 flex-wrap mt-1">
                    {item.flags.map((flag, fIdx) => (
                      <span key={fIdx} className="text-[10px] px-1.5 py-0.5 rounded bg-white/5 text-neutral-400">
                        {flag}
                      </span>
                    ))}
                  </div>
                )}

                {explanations[item.canonical_name] && (
                  <p className="mt-1.5 text-[11px] text-neutral-300 italic bg-white/5 p-2 rounded-lg">
                    "{explanations[item.canonical_name]}"
                  </p>
                )}
              </div>

              {isEditing && (
                <button
                  onClick={() => handleRemoveItem(idx)}
                  className="apple-button text-red-400 hover:text-red-300 p-1 rounded"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                  </svg>
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* New Scan CTA */}
      <button
        onClick={onReset}
        className="apple-button w-full py-3.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-white font-medium text-sm border border-white/10"
      >
        Scan Another Product
      </button>
    </div>
  );
};
