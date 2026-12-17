'use client';

import React, { useEffect, useRef, useState } from 'react';
import { PipelineStage } from '../types';
import { Alert } from './ui/Alert';

interface DetectedBarcode {
  rawValue: string;
}

interface BarcodeDetectorInstance {
  detect(source: ImageBitmapSource): Promise<DetectedBarcode[]>;
}

interface BarcodeDetectorConstructor {
  new (options?: { formats?: string[] }): BarcodeDetectorInstance;
}

export interface ScannerCardProps {
  onScan: (file: File) => void;
  onBarcodeSubmit?: (barcode: string) => void;
  isProcessing: boolean;
  stage: PipelineStage;
  errorMessage: string | null;
  retakeMessage: string | null;
  onCancel: () => void;
  onReset: () => void;
  hasPendingRetry?: boolean;
  onRetryScan?: () => void;
  onFileSelected?: (file: File) => void;
  isBackendWaking?: boolean;
}

export const ScannerCard: React.FC<ScannerCardProps> = ({
  onScan,
  onBarcodeSubmit,
  isProcessing,
  stage,
  errorMessage,
  retakeMessage,
  onCancel,
  onReset,
  hasPendingRetry,
  onRetryScan,
  onFileSelected,
  isBackendWaking = false,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const preparingRef = useRef(false);
  const barcodeIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [fileValidationError, setFileValidationError] = useState<string | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [scanMode, setScanMode] = useState<'photo' | 'barcode'>('photo');
  const [barcodeInput, setBarcodeInput] = useState('');
  const [barcodeValidationError, setBarcodeValidationError] = useState<string | null>(null);
  const [barcodeCameraOpen, setBarcodeCameraOpen] = useState(false);

  const stopCamera = () => {
    if (barcodeIntervalRef.current) {
      clearInterval(barcodeIntervalRef.current);
      barcodeIntervalRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraOpen(false);
    setBarcodeCameraOpen(false);
    setCameraStarting(false);
  };

  useEffect(() => {
    if ((cameraOpen || barcodeCameraOpen) && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
    }
  }, [cameraOpen, barcodeCameraOpen]);

  useEffect(() => {
    if (!barcodeCameraOpen) return;

    let active = true;

    const acceptCode = (rawValue: string): boolean => {
      const cleaned = rawValue.replace(/[\s-]+/g, '').trim();
      if (!/^\d{8,14}$/.test(cleaned)) return false;
      active = false;
      stopCamera();
      setBarcodeInput(cleaned);
      setBarcodeValidationError(null);
      onBarcodeSubmit?.(cleaned);
      return true;
    };

    const BarcodeDetectorCtor = (
      window as unknown as { BarcodeDetector?: BarcodeDetectorConstructor }
    ).BarcodeDetector;

    if (BarcodeDetectorCtor) {
      let detector: BarcodeDetectorInstance;
      try {
        detector = new BarcodeDetectorCtor({
          formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128'],
        });
      } catch {
        detector = new BarcodeDetectorCtor();
      }

      let detecting = false;

      barcodeIntervalRef.current = setInterval(async () => {
        if (!active || detecting) return;
        const video = videoRef.current;
        if (!video || video.readyState < 2 || video.videoWidth === 0) return;

        detecting = true;
        try {
          const codes = await detector.detect(video);
          if (!active) return;
          for (const code of codes) {
            if (acceptCode(code.rawValue || '')) break;
          }
        } catch {
          // Ignore single-frame detection errors while camera focuses
        } finally {
          detecting = false;
        }
      }, 220);

      return () => {
        active = false;
        if (barcodeIntervalRef.current) {
          clearInterval(barcodeIntervalRef.current);
          barcodeIntervalRef.current = null;
        }
      };
    }

    // Fallback decoder for desktop browsers without the native BarcodeDetector API.
    let scannerControls: { stop: () => void } | null = null;
    (async () => {
      try {
        const { BrowserMultiFormatReader } = await import('@zxing/browser');
        if (!active) return;
        const video = videoRef.current;
        const stream = streamRef.current;
        if (!video || !stream) return;

        const reader = new BrowserMultiFormatReader(undefined, {
          delayBetweenScanAttempts: 180,
        });
        scannerControls = await reader.decodeFromStream(stream, video, (result) => {
          if (!active || !result) return;
          if (acceptCode(result.getText())) {
            scannerControls?.stop();
          }
        });
        if (!active) scannerControls.stop();
      } catch {
        if (active) {
          setBarcodeValidationError(
            'Could not start the barcode camera. Check camera permissions and try again, or type the barcode digits below.'
          );
        }
      }
    })();

    return () => {
      active = false;
      scannerControls?.stop();
    };
  }, [barcodeCameraOpen, onBarcodeSubmit]);

  useEffect(() => {
    return () => {
      if (barcodeIntervalRef.current) {
        clearInterval(barcodeIntervalRef.current);
        barcodeIntervalRef.current = null;
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
    };
  }, []);

  const openBarcodeCamera = async () => {
    setBarcodeValidationError(null);

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setBarcodeValidationError(
        'Camera access is unavailable here. Please type the barcode digits below.'
      );
      return;
    }

    setCameraStarting(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      streamRef.current = stream;
      setBarcodeCameraOpen(true);
    } catch {
      setBarcodeValidationError(
        'Camera access was denied or no camera was found. You can type the barcode digits below.'
      );
    } finally {
      setCameraStarting(false);
    }
  };

  const handleModeSwitch = (nextMode: 'photo' | 'barcode') => {
    if (nextMode === scanMode) return;
    stopCamera();
    setFileValidationError(null);
    setBarcodeValidationError(null);
    setScanMode(nextMode);
  };

  const handleBarcodeFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = barcodeInput.replace(/[\s-]+/g, '').trim();
    if (!/^\d{8,14}$/.test(cleaned)) {
      setBarcodeValidationError('Please enter an 8 to 14 digit EAN or UPC barcode.');
      return;
    }
    setBarcodeValidationError(null);
    onBarcodeSubmit?.(cleaned);
  };

  const openCamera = async () => {
    setFileValidationError(null);

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      cameraInputRef.current?.click();
      return;
    }

    setCameraStarting(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);
    } catch {
      setFileValidationError(
        'Camera access was denied or no camera was found. You can still upload an image.'
      );
    } finally {
      setCameraStarting(false);
    }
  };

  const capturePhoto = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) {
      setFileValidationError('Camera is still warming up. Please try again.');
      return;
    }

    const MAX_DIM = 1024;
    const scale = Math.min(1, MAX_DIM / Math.max(video.videoWidth, video.videoHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      stopCamera();
      setFileValidationError('Could not capture photo from camera.');
      return;
    }

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    stopCamera();

    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setFileValidationError('Could not encode captured photo.');
          return;
        }
        const file = new File([blob], 'ingredient-label.jpg', { type: 'image/jpeg' });
        onFileSelected?.(file);
        validateAndProcess(file);
      },
      'image/jpeg',
      0.85
    );
  };

  const downscaleImageIfNeeded = (file: File): Promise<File> => {
    if (file.size <= 300 * 1024) {
      return Promise.resolve(file);
    }
    return new Promise((resolve) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        URL.revokeObjectURL(url);
        const MAX_DIM = 1024;
        const maxSide = Math.max(img.width, img.height);
        if (maxSide <= MAX_DIM && file.size <= 500 * 1024) {
          resolve(file);
          return;
        }
        const scale = Math.min(1, MAX_DIM / maxSide);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(file);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(
          (blob) => {
            if (!blob) {
              resolve(file);
              return;
            }
            resolve(new File([blob], file.name.replace(/\.[^.]+$/, '.jpg'), { type: 'image/jpeg' }));
          },
          'image/jpeg',
          0.78
        );
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        resolve(file);
      };
      img.src = url;
    });
  };

  const validateAndProcess = async (file: File) => {
    if (preparingRef.current) return;
    setFileValidationError(null);

    if (file.size > 10 * 1024 * 1024) {
      setFileValidationError('That image is too large. Choose one under 10 MB.');
      return;
    }

    if (!['image/jpeg', 'image/png', 'image/jpg'].includes(file.type)) {
      setFileValidationError("That file isn't an image.");
      return;
    }

    preparingRef.current = true;
    try {
      const optimized = await downscaleImageIfNeeded(file);
      onScan(optimized);
    } finally {
      preparingRef.current = false;
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      onFileSelected?.(file);
      validateAndProcess(file);
      e.target.value = '';
    }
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
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const file = e.dataTransfer.files[0];
      onFileSelected?.(file);
      validateAndProcess(file);
    }
  };

  // State: Unreadable label error state (retake_prompt)
  if (stage === 'retake_prompt' || retakeMessage) {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start w-full">
        <section aria-label="Could not read label" className="lg:col-span-7">
          <article className="bg-sand border border-[rgba(11,59,60,0.08)] rounded-card p-6 md:p-8 flex flex-col items-center text-center gap-6">
            <div className="w-16 h-16 rounded-inner bg-cream border border-[rgba(11,59,60,0.08)] flex items-center justify-center text-deep-teal">
              <svg aria-hidden="true" viewBox="0 0 48 48" className="w-10 h-10" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="10" y="6" width="28" height="36" rx="4" />
                <line x1="16" y1="15" x2="32" y2="15" strokeDasharray="2 3" />
                <line x1="16" y1="22" x2="30" y2="22" strokeDasharray="2 3" />
                <line x1="16" y1="29" x2="26" y2="29" strokeDasharray="3 3" />
                <path d="M8 38 40 10" className="stroke-tangerine" strokeWidth="2.5" />
              </svg>
            </div>

            <div className="flex flex-col gap-2 max-w-[38ch]">
              <h2 className="font-display text-[24px] md:text-[28px] font-bold tracking-tight text-deep-teal">
                We couldn&apos;t read this label
              </h2>
              <p className="font-body text-[15px] md:text-[17px] text-muted-teal leading-relaxed">
                {retakeMessage || 'Try a clearer, well-lit photo of the ingredient list.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={onReset}
                className="apple-button min-h-[48px] px-7 rounded-full bg-tangerine text-cream font-label text-[16px] md:text-[19px] font-semibold inline-flex items-center justify-center hover:opacity-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tangerine shadow-sm"
              >
                Try again
              </button>
              <button
                type="button"
                onClick={() => {
                  onReset();
                  fileInputRef.current?.click();
                }}
                className="apple-button min-h-[48px] px-7 rounded-full bg-cream border border-[rgba(11,59,60,0.2)] text-deep-teal font-label text-[15px] md:text-[16px] font-semibold inline-flex items-center justify-center hover:bg-sand cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tangerine"
              >
                Upload Image
              </button>
            </div>
          </article>
        </section>

        <HowScoreWorksAside />
      </div>
    );
  }

  // State: Scan in progress with Cancel
  if (isProcessing) {
    const activeStep =
      stage === 'score_computed' || stage === 'explanation_generated'
        ? 3
        : stage === 'completed'
          ? 4
          : stage === 'ocr_extracted' || stage === 'ingredients_parsed'
            ? 2
            : 1;

    const steps = [
      { num: 1, label: 'Photograph the label' },
      { num: 2, label: 'Rules score each ingredient, 0 to 100' },
      { num: 3, label: 'The AI explains flags. It never scores.' },
    ];

    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start w-full">
        <section aria-label="Scan progress" className="lg:col-span-7">
          <article className="bg-sand border border-[rgba(11,59,60,0.08)] rounded-card p-6 md:p-7 flex flex-col gap-6">
            <div className="rounded-inner bg-cream border border-[rgba(11,59,60,0.08)] p-6 flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <span className="font-display text-card-title text-deep-teal">Reading your label</span>
                <span className="font-label text-[13px] font-semibold text-muted-teal tabular-nums transition-opacity duration-200">
                  Step {Math.min(activeStep, 3)} of 3
                </span>
              </div>

              <ol className="flex flex-col gap-3 pt-1">
                {steps.map((step) => {
                  const isDone = activeStep > step.num;
                  const isCurrent = activeStep === step.num;
                  return (
                    <li key={step.num} className="flex items-center gap-3">
                      {isDone ? (
                        <span className="w-7 h-7 rounded-full bg-leaf/20 border border-leaf text-deep-teal inline-flex items-center justify-center shrink-0 transition-colors duration-200">
                          <svg aria-hidden="true" viewBox="0 0 24 24" className="w-4 h-4 text-leaf" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M20 6 9 17l-5-5" />
                          </svg>
                        </span>
                      ) : isCurrent ? (
                        <span className="w-7 h-7 rounded-full bg-sand border-2 border-tangerine text-deep-teal inline-flex items-center justify-center shrink-0 transition-colors duration-200">
                          <span className="w-2 h-2 rounded-full bg-tangerine animate-pulse" />
                        </span>
                      ) : (
                        <span className="w-7 h-7 rounded-full bg-cream border border-[rgba(11,59,60,0.2)] text-muted-teal inline-flex items-center justify-center shrink-0 font-label text-[12px] font-semibold tabular-nums transition-colors duration-200">
                          {step.num}
                        </span>
                      )}
                      <span
                        className={`font-label text-[15px] transition-colors duration-200 ${
                          isCurrent
                            ? 'font-semibold text-deep-teal'
                            : isDone
                              ? 'font-medium text-deep-teal'
                              : 'font-medium text-muted-teal'
                        }`}
                      >
                        {step.label}
                      </span>
                    </li>
                  );
                })}
              </ol>

              {activeStep === 1 && isBackendWaking && (
                <p
                  role="status"
                  className="font-body text-[13px] text-muted-teal bg-sand/70 border border-[rgba(11,59,60,0.08)] rounded-inner px-3.5 py-2.5"
                >
                  Waking up the analysis server — the first scan after idle can take up to 50 seconds.
                </p>
              )}

              {/* Cancel Button */}
              <div className="pt-2">
                <button
                  type="button"
                  onClick={onCancel}
                  className="apple-button min-h-[44px] px-6 rounded-full bg-cream border border-[rgba(11,59,60,0.2)] text-deep-teal font-label text-[15px] font-semibold inline-flex items-center justify-center hover:bg-sand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tangerine cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          </article>
        </section>

        <HowScoreWorksAside />
      </div>
    );
  }

  // State: Idle Scanner Card
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start w-full">
      {/* Hidden file inputs */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/jpg"
        className="hidden"
        onChange={handleFileChange}
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={handleFileChange}
      />

      <section aria-label="Label scanner" className="lg:col-span-7">
        <article className="bg-sand border border-[rgba(11,59,60,0.08)] rounded-card p-6 md:p-7 flex flex-col gap-6">
          {/* Mode Toggle: Label Photo vs Barcode */}
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div
              role="group"
              aria-label="Scan mode"
              className="inline-flex items-center p-1 rounded-full bg-cream border border-[rgba(11,59,60,0.1)]"
            >
              <button
                type="button"
                aria-pressed={scanMode === 'photo'}
                onClick={() => handleModeSwitch('photo')}
                className={`apple-button min-h-[38px] px-4 rounded-full font-label text-[14px] font-semibold inline-flex items-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tangerine ${
                  scanMode === 'photo'
                    ? 'bg-deep-teal text-cream shadow-sm'
                    : 'text-muted-teal hover:text-deep-teal'
                }`}
              >
                <svg aria-hidden="true" viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M4 8a2 2 0 0 1 2-2h2l1.5-2h5L16 6h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8Z" />
                  <circle cx="12" cy="13" r="3" />
                </svg>
                <span>Label Photo</span>
              </button>
              <button
                type="button"
                aria-pressed={scanMode === 'barcode'}
                onClick={() => handleModeSwitch('barcode')}
                className={`apple-button min-h-[38px] px-4 rounded-full font-label text-[14px] font-semibold inline-flex items-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tangerine ${
                  scanMode === 'barcode'
                    ? 'bg-deep-teal text-cream shadow-sm'
                    : 'text-muted-teal hover:text-deep-teal'
                }`}
              >
                <svg aria-hidden="true" viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                  <path d="M4 6v12M7.5 6v12M11 6v12M14 6v12M17.5 6v12M20 6v12" />
                </svg>
                <span>Barcode</span>
              </button>
            </div>
          </div>

          {scanMode === 'barcode' ? (
            barcodeCameraOpen ? (
              <div className="relative min-h-[260px] md:min-h-[320px] rounded-inner overflow-hidden bg-deep-teal flex items-center justify-center animate-spring-in">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full max-h-[380px] object-cover"
                />
                {/* 4 Corner Registration Brackets */}
                <span aria-hidden="true" className="pointer-events-none absolute top-4 left-4 w-6 h-6 border-t-2 border-l-2 border-cream rounded-tl-[6px]" />
                <span aria-hidden="true" className="pointer-events-none absolute top-4 right-4 w-6 h-6 border-t-2 border-r-2 border-cream rounded-tr-[6px]" />
                <span aria-hidden="true" className="pointer-events-none absolute bottom-4 left-4 w-6 h-6 border-b-2 border-l-2 border-cream rounded-bl-[6px]" />
                <span aria-hidden="true" className="pointer-events-none absolute bottom-4 right-4 w-6 h-6 border-b-2 border-r-2 border-cream rounded-br-[6px]" />
                <div className="pointer-events-none absolute bottom-4 inset-x-0 flex justify-center">
                  <span className="px-4 py-1.5 rounded-full bg-deep-teal/85 text-cream font-label text-[13px] font-medium border border-cream/20">
                    Point camera at an EAN or UPC barcode…
                  </span>
                </div>
              </div>
            ) : (
              <form
                onSubmit={handleBarcodeFormSubmit}
                className="rounded-inner bg-cream border border-[rgba(11,59,60,0.08)] p-6 flex flex-col gap-5 animate-spring-in"
              >
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 rounded-inner bg-sand border border-[rgba(11,59,60,0.08)] flex items-center justify-center text-deep-teal shrink-0">
                    <svg aria-hidden="true" viewBox="0 0 24 24" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
                      <path d="M4 6v12M7.5 6v12M11 6v12M14 6v12M17.5 6v12M20 6v12" />
                    </svg>
                  </div>
                  <div className="flex flex-col gap-1">
                    <h2 className="font-display text-[17px] font-semibold text-deep-teal">
                      Look up by barcode
                    </h2>
                    <p className="font-body text-[14px] text-muted-teal leading-relaxed">
                      Enter an 8–14 digit EAN or UPC code to fetch ingredients from Open Food Facts.
                    </p>
                  </div>
                </div>

                <div className="flex flex-col gap-2">
                  <label
                    htmlFor="nutriscan-barcode-input"
                    className="font-label text-[13px] font-semibold text-deep-teal"
                  >
                    Barcode number
                  </label>
                  <input
                    id="nutriscan-barcode-input"
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    maxLength={18}
                    value={barcodeInput}
                    onChange={(e) => {
                      setBarcodeInput(e.target.value);
                      if (barcodeValidationError) setBarcodeValidationError(null);
                    }}
                    placeholder="e.g. 3017620422003"
                    className="w-full min-h-[48px] px-4 rounded-inner bg-sand/50 border border-[rgba(11,59,60,0.18)] font-label text-[16px] text-deep-teal placeholder:text-muted-teal/60 tabular-nums focus:outline-none focus:ring-2 focus:ring-tangerine"
                  />
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
                  <button
                    type="submit"
                    className="apple-button w-full sm:w-auto min-h-[48px] px-7 rounded-full bg-tangerine text-cream font-label text-[16px] md:text-[18px] leading-6 font-semibold inline-flex items-center justify-center gap-2.5 hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tangerine focus-visible:ring-offset-2 focus-visible:ring-offset-cream cursor-pointer shadow-sm"
                  >
                    <span>Look up Barcode</span>
                  </button>

                  <button
                    type="button"
                    disabled={cameraStarting}
                    onClick={openBarcodeCamera}
                    className="apple-button w-full sm:w-auto min-h-[48px] px-7 rounded-full bg-sand border border-[rgba(11,59,60,0.2)] text-deep-teal font-label text-[15px] md:text-[16px] font-semibold inline-flex items-center justify-center gap-2.5 hover:bg-sand/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tangerine focus-visible:ring-offset-2 focus-visible:ring-offset-cream cursor-pointer disabled:opacity-60"
                  >
                    <svg aria-hidden="true" viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M4 8a2 2 0 0 1 2-2h2l1.5-2h5L16 6h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8Z" />
                      <circle cx="12" cy="13" r="3.5" />
                    </svg>
                    <span>{cameraStarting ? 'Opening camera...' : 'Scan with Camera'}</span>
                  </button>
                </div>
              </form>
            )
          ) : cameraOpen ? (
            <div className="relative min-h-[260px] md:min-h-[340px] rounded-inner overflow-hidden bg-deep-teal flex items-center justify-center">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full max-h-[420px] object-cover"
              />
              {/* 4 Corner Registration Brackets */}
              <span aria-hidden="true" className="pointer-events-none absolute top-4 left-4 w-6 h-6 border-t-2 border-l-2 border-cream rounded-tl-[6px]" />
              <span aria-hidden="true" className="pointer-events-none absolute top-4 right-4 w-6 h-6 border-t-2 border-r-2 border-cream rounded-tr-[6px]" />
              <span aria-hidden="true" className="pointer-events-none absolute bottom-4 left-4 w-6 h-6 border-b-2 border-l-2 border-cream rounded-bl-[6px]" />
              <span aria-hidden="true" className="pointer-events-none absolute bottom-4 right-4 w-6 h-6 border-b-2 border-r-2 border-cream rounded-br-[6px]" />
            </div>
          ) : (
            /* Dropzone with Registration Corner Brackets */
            <div
              onDragEnter={handleDrag}
              onDragLeave={handleDrag}
              onDragOver={handleDrag}
              onDrop={handleDrop}
              className={`relative min-h-[240px] md:min-h-[320px] transition-colors flex flex-col items-center justify-center p-6 text-center ${
                dragActive ? 'bg-cream/60' : ''
              }`}
            >
              {/* 4 Corner Registration Brackets */}
              <span aria-hidden="true" className="absolute top-4 left-4 w-6 h-6 border-t-2 border-l-2 border-deep-teal rounded-tl-[6px]" />
              <span aria-hidden="true" className="absolute top-4 right-4 w-6 h-6 border-t-2 border-r-2 border-deep-teal rounded-tr-[6px]" />
              <span aria-hidden="true" className="absolute bottom-4 left-4 w-6 h-6 border-b-2 border-l-2 border-deep-teal rounded-bl-[6px]" />
              <span aria-hidden="true" className="absolute bottom-4 right-4 w-6 h-6 border-b-2 border-r-2 border-deep-teal rounded-br-[6px]" />

              <div className="flex flex-col items-center gap-3 max-w-[30ch]">
                <div className="w-12 h-12 rounded-inner bg-sand border border-[rgba(11,59,60,0.08)] flex items-center justify-center text-deep-teal">
                  <svg aria-hidden="true" viewBox="0 0 24 24" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M4 8a2 2 0 0 1 2-2h2l1.5-2h5L16 6h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8Z" />
                    <circle cx="12" cy="13" r="3.5" />
                  </svg>
                </div>
                <p className="font-display text-[17px] font-semibold text-deep-teal">
                  Drop a label photo here
                </p>
              </div>
            </div>
          )}

          {/* Session-Expired Retry Action (Screens 20, 21) */}
          {hasPendingRetry && (
            <Alert
              variant="honey-yellow"
              action={
                <button
                  type="button"
                  onClick={onRetryScan}
                  className="apple-button font-label text-[13px] font-bold text-cream bg-tangerine px-4 py-1.5 rounded-full hover:opacity-95 cursor-pointer shadow-sm"
                >
                  Retry scan
                </button>
              }
            >
              Your photo is kept so you can retry.
            </Alert>
          )}

          {/* Inline Error Alerts if any */}
          {fileValidationError && (
            <Alert variant="tangerine">
              {fileValidationError}
            </Alert>
          )}

          {barcodeValidationError && (
            <Alert variant="tangerine">
              {barcodeValidationError}
            </Alert>
          )}

          {errorMessage && (
            <Alert
              variant="tangerine"
              action={
                <div className="flex items-center gap-2 flex-wrap">
                  {scanMode === 'barcode' && (
                    <button
                      type="button"
                      onClick={() => {
                        onReset();
                        handleModeSwitch('photo');
                      }}
                      className="apple-button min-h-[36px] px-4 rounded-full bg-tangerine font-label text-[13px] font-semibold text-cream hover:opacity-95 cursor-pointer"
                    >
                      Scan label instead
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onReset}
                    className="apple-button min-h-[36px] px-4 rounded-full bg-cream border border-[rgba(11,59,60,0.2)] font-label text-[13px] font-semibold text-deep-teal hover:bg-sand cursor-pointer"
                  >
                    Try again
                  </button>
                </div>
              }
            >
              {errorMessage}
            </Alert>
          )}

          {/* Action Buttons: Take Photo & Upload Image (or Capture & Cancel when camera is open) */}
          {scanMode === 'barcode' ? (
            barcodeCameraOpen ? (
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                <button
                  type="button"
                  onClick={stopCamera}
                  className="apple-button w-full sm:w-auto min-h-[48px] px-7 rounded-full bg-cream border border-[rgba(11,59,60,0.2)] text-deep-teal font-label text-[15px] md:text-[16px] font-semibold inline-flex items-center justify-center gap-2.5 hover:bg-sand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tangerine focus-visible:ring-offset-2 focus-visible:ring-offset-sand cursor-pointer"
                >
                  <span>Cancel</span>
                </button>
              </div>
            ) : null
          ) : cameraOpen ? (
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <button
                type="button"
                onClick={capturePhoto}
                className="apple-button w-full sm:w-auto min-h-[48px] px-7 rounded-full bg-tangerine text-cream font-label text-[16px] md:text-[19px] leading-6 font-semibold inline-flex items-center justify-center gap-2.5 hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tangerine focus-visible:ring-offset-2 focus-visible:ring-offset-sand cursor-pointer shadow-sm"
              >
                <svg aria-hidden="true" viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M4 8a2 2 0 0 1 2-2h2l1.5-2h5L16 6h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8Z" />
                  <circle cx="12" cy="13" r="3.5" />
                </svg>
                <span>Capture Photo</span>
              </button>

              <button
                type="button"
                onClick={stopCamera}
                className="apple-button w-full sm:w-auto min-h-[48px] px-7 rounded-full bg-cream border border-[rgba(11,59,60,0.2)] text-deep-teal font-label text-[15px] md:text-[16px] font-semibold inline-flex items-center justify-center gap-2.5 hover:bg-sand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tangerine focus-visible:ring-offset-2 focus-visible:ring-offset-sand cursor-pointer"
              >
                <span>Cancel</span>
              </button>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              {hasPendingRetry && (
                <button
                  type="button"
                  onClick={onRetryScan}
                  className="apple-button w-full sm:w-auto min-h-[48px] px-7 rounded-full bg-tangerine text-cream font-label text-[16px] md:text-[19px] leading-6 font-semibold inline-flex items-center justify-center gap-2.5 hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tangerine focus-visible:ring-offset-2 focus-visible:ring-offset-sand cursor-pointer shadow-sm"
                >
                  <span>Retry scan</span>
                </button>
              )}

              <button
                type="button"
                disabled={cameraStarting}
                onClick={openCamera}
                className="apple-button w-full sm:w-auto min-h-[48px] px-7 rounded-full bg-tangerine text-cream font-label text-[16px] md:text-[19px] leading-6 font-semibold inline-flex items-center justify-center gap-2.5 hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tangerine focus-visible:ring-offset-2 focus-visible:ring-offset-sand cursor-pointer shadow-sm disabled:opacity-60"
              >
                <svg aria-hidden="true" viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M4 8a2 2 0 0 1 2-2h2l1.5-2h5L16 6h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8Z" />
                  <circle cx="12" cy="13" r="3.5" />
                </svg>
                <span>{cameraStarting ? 'Opening camera...' : 'Take Photo'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  fileInputRef.current?.click();
                }}
                className="apple-button w-full sm:w-auto min-h-[48px] px-7 rounded-full bg-cream border border-[rgba(11,59,60,0.2)] text-deep-teal font-label text-[15px] md:text-[16px] font-semibold inline-flex items-center justify-center gap-2.5 hover:bg-sand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tangerine focus-visible:ring-offset-2 focus-visible:ring-offset-sand cursor-pointer"
              >
                <svg aria-hidden="true" viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 16V4m0 0-4 4m4-4 4 4" />
                  <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
                </svg>
                <span>Upload Image</span>
              </button>
            </div>
          )}
        </article>
      </section>

      {/* Aside: How your score works */}
      <HowScoreWorksAside />
    </div>
  );
};

// Reusable "How your score works" 3-step component matching Stitch exactly
const HowScoreWorksAside: React.FC = () => {
  return (
    <aside aria-label="How your score works" className="lg:col-span-5 w-full">
      <article className="bg-sand border border-[rgba(11,59,60,0.08)] rounded-card p-6 md:p-7 flex flex-col gap-5">
        <h2 className="font-display text-card-title text-deep-teal">How your score works</h2>

        <ul className="flex flex-col gap-4">
          <li className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-inner bg-cream border border-[rgba(11,59,60,0.08)] flex items-center justify-center text-deep-teal shrink-0">
              <svg aria-hidden="true" viewBox="0 0 24 24" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 8a2 2 0 0 1 2-2h2l1.5-2h5L16 6h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8Z" />
                <circle cx="12" cy="13" r="3.5" />
              </svg>
            </div>
            <p className="font-body text-body-landing text-deep-teal">Photograph the label</p>
          </li>

          <li className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-inner bg-cream border border-[rgba(11,59,60,0.08)] flex items-center justify-center text-deep-teal shrink-0">
              <svg aria-hidden="true" viewBox="0 0 24 24" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 16a8 8 0 0 1 16 0" />
                <path d="M12 16l3.5-4.5" />
                <circle cx="12" cy="16" r="1.2" />
              </svg>
            </div>
            <p className="font-body text-body-landing text-deep-teal">Rules score each ingredient, 0 to 100</p>
          </li>

          <li className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-inner bg-cream border border-[rgba(11,59,60,0.08)] flex items-center justify-center text-deep-teal shrink-0">
              <svg aria-hidden="true" viewBox="0 0 24 24" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                <path d="M20 12a7 7 0 0 1-7 7H7l-3 2v-4.5A7 7 0 0 1 11 5h2a7 7 0 0 1 7 7Z" />
                <path d="M9 11h6" />
                <path d="M9 14h4" />
              </svg>
            </div>
            <p className="font-body text-body-landing text-deep-teal">The AI explains flags. It never scores.</p>
          </li>
        </ul>
      </article>
    </aside>
  );
};
