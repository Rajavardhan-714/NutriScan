'use client';

import React from 'react';
import { PipelineStage } from '../types';

interface ProgressivePipelineProps {
  stage: PipelineStage;
  rawText: string;
  extractedCount: number;
}

export const ProgressivePipeline: React.FC<ProgressivePipelineProps> = ({
  stage,
  rawText,
  extractedCount,
}) => {
  if (stage === 'idle') return null;

  const stages = [
    { key: 'uploading', label: 'Uploading & Preprocessing' },
    { key: 'ocr_extracted', label: 'Extracting Text (Gemini Vision)' },
    { key: 'ingredients_parsed', label: 'Resolving Canonical Aliases' },
    { key: 'score_computed', label: 'Computing Deterministic Score' },
    { key: 'explanation_generated', label: 'Loading Plain-Language Details' },
  ];

  const getStageIndex = (s: PipelineStage): number => {
    switch (s) {
      case 'uploading': return 0;
      case 'ocr_extracted': return 1;
      case 'ingredients_parsed': return 2;
      case 'score_computed': return 3;
      case 'explanation_generated':
      case 'completed': return 4;
      default: return 0;
    }
  };

  const currentIndex = getStageIndex(stage);

  return (
    <div className="w-full max-w-lg mx-auto mb-6 glass-panel p-5 animate-spring-in">
      <div className="flex items-center justify-between mb-3">
        <span className="text-xs font-semibold uppercase tracking-wider text-blue-400">
          Live Analysis Pipeline
        </span>
        <div className="flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-blue-500 animate-pulse" />
          <span className="text-xs text-neutral-400">Processing</span>
        </div>
      </div>

      <div className="space-y-2.5">
        {stages.map((st, idx) => {
          const isDone = idx < currentIndex || stage === 'completed';
          const isCurrent = idx === currentIndex && stage !== 'completed';

          return (
            <div key={st.key} className="flex items-center gap-3 text-xs">
              <div
                className={`w-5 h-5 rounded-full flex items-center justify-center transition-all ${
                  isDone
                    ? 'bg-green-500/20 text-green-400'
                    : isCurrent
                    ? 'bg-blue-500/20 text-blue-400 animate-pulse'
                    : 'bg-neutral-800 text-neutral-500'
                }`}
              >
                {isDone ? (
                  <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                  </svg>
                ) : (
                  <span>{idx + 1}</span>
                )}
              </div>
              <span className={`font-medium ${isCurrent ? 'text-white' : isDone ? 'text-neutral-300' : 'text-neutral-500'}`}>
                {st.label}
              </span>
            </div>
          );
        })}
      </div>

      {rawText && (
        <div className="mt-4 pt-3 border-t border-white/5">
          <p className="text-[11px] text-neutral-400 font-mono line-clamp-2 bg-black/30 p-2 rounded-lg">
            "{rawText}"
          </p>
        </div>
      )}
    </div>
  );
};
