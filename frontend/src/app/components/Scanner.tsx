'use client';

import React, { useRef, useState } from 'react';
import { useAuth } from '../providers/AuthProvider';

interface ScannerProps {
  onScan: (file: File) => void;
  isProcessing: boolean;
}

export const Scanner: React.FC<ScannerProps> = ({ onScan, isProcessing }) => {
  const { user, setAuthSheetOpen } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const [dragActive, setDragActive] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  const ensureAuthenticated = (): boolean => {
    if (!user) {
      setAuthSheetOpen(true);
      return false;
    }
    return true;
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!ensureAuthenticated()) {
      e.target.value = '';
      return;
    }
    if (e.target.files && e.target.files[0]) {
      validateAndProcess(e.target.files[0]);
    }
  };

  const validateAndProcess = (file: File) => {
    setValidationError(null);

    if (file.size > 10 * 1024 * 1024) {
      setValidationError('File size exceeds the 10 MB limit.');
      return;
    }

    if (!['image/jpeg', 'image/png', 'image/jpg'].includes(file.type)) {
      setValidationError('Please upload a valid JPG or PNG image.');
      return;
    }

    onScan(file);
  };

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (!ensureAuthenticated()) {
      return;
    }
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      validateAndProcess(e.dataTransfer.files[0]);
    }
  };

  const handleInputClick = (e: React.MouseEvent<HTMLInputElement>) => {
    if (!ensureAuthenticated()) {
      e.preventDefault();
    }
  };

  return (
    <div className="w-full max-w-lg mx-auto">
      {/* Hidden file inputs with auth protection on direct click */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png"
        className="hidden"
        onClick={handleInputClick}
        onChange={handleFileChange}
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onClick={handleInputClick}
        onChange={handleFileChange}
      />

      {/* Main Drag-and-Drop / Action Panel */}
      <div
        onDragEnter={handleDrag}
        onDragLeave={handleDrag}
        onDragOver={handleDrag}
        onDrop={handleDrop}
        className={`glass-panel p-6 sm:p-8 flex flex-col items-center justify-center text-center transition-all ${
          dragActive ? 'border-blue-500 bg-blue-950/20' : 'hover:border-white/20'
        }`}
      >
        <div className="w-16 h-16 rounded-full bg-blue-500/10 flex items-center justify-center mb-4 text-blue-400">
          <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={1.5}
              d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z"
            />
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
          </svg>
        </div>

        <h3 className="text-xl font-semibold mb-1">Scan Ingredient Label</h3>
        <p className="text-sm text-neutral-400 mb-6 max-w-xs">
          Take a photo in the aisle or upload a saved label image (JPG, PNG up to 10 MB).
        </p>

        {validationError && (
          <div className="w-full mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs font-medium flex items-center gap-2">
            <svg className="w-4 h-4 shrink-0" fill="currentColor" viewBox="0 0 20 20">
              <path
                fillRule="evenodd"
                d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z"
                clipRule="evenodd"
              />
            </svg>
            <span>{validationError}</span>
          </div>
        )}

        {/* Dual Actions: Camera & File Picker */}
        <div className="flex flex-col sm:flex-row gap-3 w-full">
          <button
            onClick={() => {
              if (ensureAuthenticated()) {
                cameraInputRef.current?.click();
              }
            }}
            disabled={isProcessing}
            className="apple-button flex-1 py-3.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-medium text-sm flex items-center justify-center gap-2 shadow-lg shadow-blue-600/20 disabled:opacity-50 cursor-pointer"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
            </svg>
            <span>Use Camera</span>
          </button>

          <button
            onClick={() => {
              if (ensureAuthenticated()) {
                fileInputRef.current?.click();
              }
            }}
            disabled={isProcessing}
            className="apple-button flex-1 py-3.5 px-4 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-200 font-medium text-sm flex items-center justify-center gap-2 border border-white/10 disabled:opacity-50 cursor-pointer"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
            </svg>
            <span>Upload Photo</span>
          </button>
        </div>
      </div>
    </div>
  );
};
