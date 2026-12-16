'use client';

import { useState, useCallback, useEffect, useRef } from 'react';
import { ParsedItem, PipelineStage, ScanResult } from './types';
import { API_BASE_URL as API_BASE } from './config';
import { apiFetch } from '@/lib/apiFetch';
import { normalizeAllergyToChipId } from './components/ProfileDrawer';

export interface UseScanStreamOptions {
  onScan401?: () => void;
  onScanNon401Error?: () => void;
}

export interface ScanProfileFlags {
  is_diabetic?: boolean;
  is_vegan?: boolean;
  avoid_ingredients?: string[];
  avoid_strict?: boolean;
}

export function useScanStream(options?: UseScanStreamOptions) {
  const optionsRef = useRef(options);
  useEffect(() => {
    optionsRef.current = options;
  });

  const [stage, setStage] = useState<PipelineStage>('idle');
  const [scanId, setScanId] = useState<string | null>(null);
  const [rawText, setRawText] = useState<string>('');
  const [parsedItems, setParsedItems] = useState<ParsedItem[]>([]);
  const [scanResult, setScanResult] = useState<ScanResult | null>(null);
  const [explanations, setExplanations] = useState<Record<string, string>>({});
  const [retakeMessage, setRetakeMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [createdAt, setCreatedAt] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);

  const abortControllerRef = useRef<AbortController | null>(null);
  const uncappedScoreRef = useRef<number | null>(null);
  const rescoreSeqRef = useRef(0);

  const reset = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    uncappedScoreRef.current = null;
    rescoreSeqRef.current += 1;
    setStage('idle');
    setScanId(null);
    setRawText('');
    setParsedItems([]);
    setScanResult(null);
    setExplanations({});
    setRetakeMessage(null);
    setErrorMessage(null);
    setCreatedAt(null);
    setIsProcessing(false);
  }, []);

  const consumeScanStream = useCallback(
    async (
      targetScanId: string,
      report401Error: () => void,
      reportNon401Error: () => void,
      allergies?: string[],
      profileFlags?: ScanProfileFlags
    ) => {
      const controller = new AbortController();
      abortControllerRef.current = controller;

      const params = new URLSearchParams();
      if (allergies !== undefined) {
        params.set('allergies', allergies.join(','));
      }
      if (profileFlags?.is_diabetic !== undefined) {
        params.set('is_diabetic', String(profileFlags.is_diabetic));
      }
      if (profileFlags?.is_vegan !== undefined) {
        params.set('is_vegan', String(profileFlags.is_vegan));
      }
      if (profileFlags?.avoid_ingredients !== undefined) {
        params.set('avoid_ingredients', profileFlags.avoid_ingredients.join(','));
      }
      if (profileFlags?.avoid_strict !== undefined) {
        params.set('avoid_strict', String(profileFlags.avoid_strict));
      }
      const qs = params.toString();
      const response = await apiFetch(
        `${API_BASE}/api/scans/${targetScanId}/stream${qs ? `?${qs}` : ''}`,
        {
          signal: controller.signal,
        }
      );

      if (!response.ok || !response.body) {
        if (response.status === 401) {
          report401Error();
          throw new Error('Please sign in to view streaming analysis.');
        }
        throw new Error(`Streaming failed with status: ${response.status}`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split('\n\n');
        buffer = events.pop() || '';

        for (const rawEvent of events) {
          if (!rawEvent.trim()) continue;

          let eventName = '';
          let dataStr = '';

          for (const line of rawEvent.split('\n')) {
            if (line.startsWith('event: ')) {
              eventName = line.slice(7).trim();
            } else if (line.startsWith('data: ')) {
              dataStr = line.slice(6).trim();
            }
          }

          if (!eventName || !dataStr) continue;

          try {
            const data = JSON.parse(dataStr);

            if (eventName === 'ocr_extracted') {
              setRawText(data.raw_text || '');
              setStage('ocr_extracted');
            } else if (eventName === 'retake_prompt') {
              setRetakeMessage(data.message);
              setStage('retake_prompt');
              setIsProcessing(false);
              reportNon401Error();
              return;
            } else if (eventName === 'ingredients_parsed') {
              setParsedItems(data.items || []);
              setStage('ingredients_parsed');
            } else if (eventName === 'score_computed') {
              if (!data.cap_applied) {
                uncappedScoreRef.current = data.score;
              }
              setScanResult(data);
              setStage('score_computed');
            } else if (eventName === 'explanation_generated') {
              setExplanations((prev) => ({
                ...prev,
                [data.ingredient]: data.explanation,
              }));
              setStage('explanation_generated');
            } else if (eventName === 'completed') {
              setStage('completed');
              setIsProcessing(false);
            } else if (eventName === 'error') {
              setErrorMessage(data.detail || 'An error occurred during scanning');
              setStage('error');
              setIsProcessing(false);
              reportNon401Error();
            }
          } catch {
            // Ignore malformed JSON chunks
          }
        }
      }
    },
    []
  );

  const startScan = useCallback(
    async (
      file: File,
      allergies?: string[],
      profileFlags?: ScanProfileFlags
    ) => {
    reset();
    setIsProcessing(true);
    setStage('uploading');

    let errorReported = false;
    const reportNon401Error = () => {
      if (!errorReported) {
        errorReported = true;
        optionsRef.current?.onScanNon401Error?.();
      }
    };
    const report401Error = () => {
      if (!errorReported) {
        errorReported = true;
        optionsRef.current?.onScan401?.();
      }
    };

    // 1. Client-side validation: 10MB limit and image format
    if (file.size > 10 * 1024 * 1024) {
      setErrorMessage('File size exceeds 10 MB limit.');
      setStage('error');
      setIsProcessing(false);
      reportNon401Error();
      return;
    }
    if (!['image/jpeg', 'image/png', 'image/jpg'].includes(file.type)) {
      setErrorMessage('Unsupported file format. Please upload a JPG or PNG image.');
      setStage('error');
      setIsProcessing(false);
      reportNon401Error();
      return;
    }

    try {
      const formData = new FormData();
      formData.append('file', file);

      // Upload to API with authorization
      const uploadRes = await apiFetch(`${API_BASE}/api/scans`, {
        method: 'POST',
        body: formData,
      });

      if (!uploadRes.ok) {
        if (uploadRes.status === 401) {
          report401Error();
          throw new Error('Please sign in to analyze food labels.');
        }
        const errorData = await uploadRes.json().catch(() => ({}));
        throw new Error(errorData.detail || `Upload failed: ${uploadRes.status}`);
      }

      const { scan_id } = await uploadRes.json();
      setScanId(scan_id);

      // 2. Consume SSE Stream with authorization
      await consumeScanStream(scan_id, report401Error, reportNon401Error, allergies, profileFlags);
    } catch (err: unknown) {
      if ((err as Error).name !== 'AbortError') {
        setErrorMessage((err as Error).message || 'Failed to analyze label.');
        setStage('error');
        setIsProcessing(false);
        reportNon401Error();
      }
    }
  }, [reset, consumeScanStream]);

  const startBarcodeScan = useCallback(
    async (
      barcode: string,
      allergies?: string[],
      profileFlags?: ScanProfileFlags
    ) => {
    reset();
    setIsProcessing(true);
    setStage('uploading');

    let errorReported = false;
    const reportNon401Error = () => {
      if (!errorReported) {
        errorReported = true;
        optionsRef.current?.onScanNon401Error?.();
      }
    };
    const report401Error = () => {
      if (!errorReported) {
        errorReported = true;
        optionsRef.current?.onScan401?.();
      }
    };

    const cleanedBarcode = barcode.replace(/[\s-]+/g, '').trim();
    if (!/^\d{8,14}$/.test(cleanedBarcode)) {
      setErrorMessage('Please enter a valid 8–14 digit EAN or UPC barcode.');
      setStage('error');
      setIsProcessing(false);
      reportNon401Error();
      return;
    }

    try {
      const res = await apiFetch(`${API_BASE}/api/scans/barcode`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ barcode: cleanedBarcode }),
      });

      if (!res.ok) {
        if (res.status === 401) {
          report401Error();
          throw new Error('Please sign in to analyze food labels.');
        }
        const errorData = await res.json().catch(() => ({}));
        if (res.status === 404) {
          throw new Error(
            errorData.detail
              ? `${errorData.detail} You can scan the ingredient label photo instead.`
              : 'No ingredients were found in Open Food Facts for this barcode. You can scan the ingredient label photo instead.'
          );
        }
        if (res.status === 400) {
          throw new Error(
            errorData.detail || 'Invalid barcode format. Please enter an 8–14 digit EAN or UPC code.'
          );
        }
        throw new Error(errorData.detail || `Barcode lookup failed: ${res.status}`);
      }

      const { scan_id } = await res.json();
      setScanId(scan_id);

      await consumeScanStream(scan_id, report401Error, reportNon401Error, allergies, profileFlags);
    } catch (err: unknown) {
      if ((err as Error).name !== 'AbortError') {
        setErrorMessage((err as Error).message || 'Failed to look up barcode.');
        setStage('error');
        setIsProcessing(false);
        reportNon401Error();
      }
    }
  }, [reset, consumeScanStream]);

  const patchIngredients = useCallback(async (newIngredients: string[]): Promise<boolean> => {
    if (!scanId) return false;
    try {
      const res = await apiFetch(`${API_BASE}/api/scans/${scanId}/ingredients`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ingredients: newIngredients }),
      });
      if (res.ok) {
        const data = await res.json();
        setScanResult(data.result);
        setExplanations(data.explanations || {});
        return true;
      }
      return false;
    } catch (err) {
      console.error('Patch failed:', err);
      return false;
    }
  }, [scanId]);

  const undoPatch = useCallback(async (): Promise<boolean> => {
    if (!scanId) return false;
    try {
      const res = await apiFetch(`${API_BASE}/api/scans/${scanId}/undo`, {
        method: 'POST',
      });
      if (res.ok) {
        const data = await res.json();
        setScanResult(data.result);
        setExplanations(data.explanations || {});
        return true;
      }
      return false;
    } catch (err) {
      console.error('Undo failed:', err);
      return false;
    }
  }, [scanId]);

  const rescoreAllergies = useCallback(
    async (
      allergies: string[],
      profileFlags?: ScanProfileFlags
    ): Promise<boolean> => {
      if (!scanId) return false;
      const seq = ++rescoreSeqRef.current;

      // Instant optimistic update so toggling allergies recalculates immediately (<1ms)
      const normalizedSelected = new Set(allergies.map(normalizeAllergyToChipId).filter(Boolean));
      const hasAnyAllergy = normalizedSelected.size > 0;
      setScanResult((prev) => {
        if (!prev) return prev;
        if (!prev.cap_applied && uncappedScoreRef.current === null) {
          uncappedScoreRef.current = prev.score;
        }
        const alertsSet = new Set<string>();
        const updatedItems = prev.items.map((item) => {
          const cleanFlags = item.flags.filter((f) => !f.startsWith('Allergen conflict: '));
          const itemChip = item.allergen_tag ? normalizeAllergyToChipId(item.allergen_tag) : '';
          const matched = Boolean(itemChip && normalizedSelected.has(itemChip));
          if (matched && item.allergen_tag) {
            alertsSet.add(item.allergen_tag);
            cleanFlags.push(`Allergen conflict: ${item.allergen_tag}`);
          }
          const appliedTier = item.tier_applied || item.tier;
          const mayContain = Boolean(
            hasAnyAllergy && (appliedTier === 'Unreviewed' || appliedTier === 'Not in database')
          );
          return { ...item, flags: cleanFlags, may_contain_allergens: mayContain };
        });

        const baseScore = uncappedScoreRef.current ?? prev.score;
        const capApplied = alertsSet.size > 0 && baseScore > 40;
        const nextScore = capApplied ? 40 : uncappedScoreRef.current !== null ? baseScore : prev.score;
        return {
          ...prev,
          score: nextScore,
          cap_applied: capApplied,
          allergen_alerts: Array.from(alertsSet).sort(),
          items: updatedItems,
        };
      });

      try {
        const res = await apiFetch(`${API_BASE}/api/scans/${scanId}/rescore`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            allergies,
            is_diabetic: profileFlags?.is_diabetic ?? false,
            is_vegan: profileFlags?.is_vegan ?? false,
            avoid_ingredients: profileFlags?.avoid_ingredients,
            avoid_strict: profileFlags?.avoid_strict,
          }),
        });
        if (res.ok && seq === rescoreSeqRef.current) {
          const data = await res.json();
          if (data.result && !data.result.cap_applied) {
            uncappedScoreRef.current = data.result.score;
          }
          setScanResult(data.result);
          setExplanations(data.explanations || {});
          return true;
        }
        return res.ok;
      } catch (err) {
        console.error('Rescore allergies failed:', err);
        return false;
      }
    },
    [scanId]
  );

  const loadScanDetails = useCallback(async (id: string) => {
    reset();
    setIsProcessing(true);
    try {
      const res = await apiFetch(`${API_BASE}/api/scans/${id}/details`);
      if (res.ok) {
        const data = await res.json();
        setScanId(data.scan_id);
        setRawText(data.raw_text || '');
        if (data.result && !data.result.cap_applied) {
          uncappedScoreRef.current = data.result.score;
        }
        setScanResult(data.result);
        setExplanations(data.explanations || {});
        setCreatedAt(data.created_at || null);
        setStage('completed');
      }
    } catch (err) {
      console.error('Failed to load scan details:', err);
    } finally {
      setIsProcessing(false);
    }
  }, [reset]);

  return {
    stage,
    scanId,
    rawText,
    parsedItems,
    scanResult,
    explanations,
    retakeMessage,
    errorMessage,
    createdAt,
    isProcessing,
    startScan,
    startBarcodeScan,
    patchIngredients,
    undoPatch,
    rescoreAllergies,
    loadScanDetails,
    reset,
  };
}
