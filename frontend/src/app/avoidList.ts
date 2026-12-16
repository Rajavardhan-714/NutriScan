import { GuestAvoidList } from './types';

export const GUEST_AVOID_LIST_STORAGE_KEY = 'nutriscan_avoid_list_v1';
export const MAX_AVOID_TERM_LENGTH = 60;
export const AVOID_FLAG = 'On avoid list';

export interface AvoidPreset {
  id: string;
  label: string;
  terms: string[];
}

// Preset chips add the common names/additives people typically want to watch.
// Matching is handled deterministically on the backend via the knowledge base.
export const AVOID_PRESETS: AvoidPreset[] = [
  { id: 'palm-oil', label: 'Palm oil', terms: ['palm oil'] },
  {
    id: 'artificial-sweeteners',
    label: 'Artificial sweeteners',
    terms: [
      'aspartame',
      'sucralose',
      'saccharin',
      'acesulfame potassium',
      'acesulfame k',
      'cyclamate',
    ],
  },
  {
    id: 'synthetic-dyes',
    label: 'Synthetic dyes',
    terms: [
      'tartrazine',
      'e102',
      'sunset yellow',
      'e110',
      'allura red',
      'e129',
      'brilliant blue',
      'e133',
      'erythrosine',
      'e127',
    ],
  },
  {
    id: 'msg-e621',
    label: 'MSG / E621',
    terms: ['msg', 'e621', 'monosodium glutamate'],
  },
  {
    id: 'nitrite-preservatives',
    label: 'Nitrite preservatives',
    terms: ['sodium nitrite', 'e250', 'potassium nitrite', 'e249', 'nitrite'],
  },
  {
    id: 'added-sugars',
    label: 'Added sugars',
    terms: [
      'sugar',
      'sucrose',
      'high fructose corn syrup',
      'hfcs',
      'dextrose',
      'glucose',
      'corn syrup',
      'cane sugar',
    ],
  },
];

export function normalizeAvoidTerm(value: unknown): string {
  if (typeof value !== 'string') return '';
  const cleaned = value.trim().toLowerCase().replace(/\s+/g, ' ');
  return cleaned.slice(0, MAX_AVOID_TERM_LENGTH).trim();
}

export function normalizeAvoidIngredients(values: unknown): string[] {
  if (!Array.isArray(values)) return [];
  const result: string[] = [];
  const seen = new Set<string>();
  for (const value of values) {
    const term = normalizeAvoidTerm(value);
    if (term && !seen.has(term)) {
      seen.add(term);
      result.push(term);
    }
  }
  return result;
}

export function getEmptyGuestAvoidList(): GuestAvoidList {
  return { ingredients: [], strict: false };
}

export function loadGuestAvoidList(): GuestAvoidList {
  if (typeof window === 'undefined') return getEmptyGuestAvoidList();
  try {
    const raw = window.localStorage.getItem(GUEST_AVOID_LIST_STORAGE_KEY);
    if (!raw) return getEmptyGuestAvoidList();
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return { ingredients: normalizeAvoidIngredients(parsed), strict: false };
    }
    if (parsed && typeof parsed === 'object') {
      const record = parsed as { ingredients?: unknown; strict?: unknown };
      return {
        ingredients: normalizeAvoidIngredients(record.ingredients),
        strict: Boolean(record.strict),
      };
    }
    return getEmptyGuestAvoidList();
  } catch {
    return getEmptyGuestAvoidList();
  }
}

export function saveGuestAvoidList(data: GuestAvoidList): void {
  if (typeof window === 'undefined') return;
  try {
    const payload: GuestAvoidList = {
      ingredients: normalizeAvoidIngredients(data.ingredients),
      strict: Boolean(data.strict),
    };
    window.localStorage.setItem(GUEST_AVOID_LIST_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Storage can be unavailable (private mode / quota). The in-memory list still works.
  }
}
