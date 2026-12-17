export type SeverityTier = 'Harmless' | 'Low' | 'Moderate' | 'High' | 'Unreviewed' | 'Not in database';

export interface ParsedItem {
  raw_name: string;
  canonical_name: string;
  tier: SeverityTier;
  parent?: string | null;
  allergen_tag?: string | null;
  animal_derived: boolean;
  sugar_related: boolean;
  flags: string[];
  tier_applied?: SeverityTier | null;
  penalty: number;
  may_contain_allergens?: boolean | null;
}

export interface ScanResult {
  score: number;
  penalty_total?: number;
  cap_applied?: boolean;
  items: ParsedItem[];
  allergen_alerts: string[];
  avoid_matches?: string[];
  incomplete_analysis: boolean;
  scoring_version?: string;
  score_min?: number | null;
  score_max?: number | null;
  provisional?: boolean;
}

export type PipelineStage = 
  | 'idle' 
  | 'uploading' 
  | 'ocr_extracted' 
  | 'ingredients_parsed' 
  | 'score_computed' 
  | 'explanation_generated' 
  | 'completed' 
  | 'retake_prompt'
  | 'error';

export interface ExplanationItem {
  ingredient: string;
  tier: string;
  explanation: string;
}

export interface DietaryProfile {
  allergies: string[];
  is_diabetic: boolean;
  is_vegan: boolean;
  avoid_ingredients?: string[];
  avoid_strict?: boolean;
}

export interface GuestAvoidList {
  ingredients: string[];
  strict: boolean;
}

export interface CompareScanSide {
  scan_id: string;
  created_at: string;
  score: number;
  allergen_alerts: string[];
  items: ParsedItem[];
  explanations: Record<string, string>;
}

export interface CompareDiff {
  score_delta: number;
  winner: 'left' | 'right' | 'tie';
  shared_ingredients: string[];
  left_only_flagged: string[];
  right_only_flagged: string[];
  left_only_allergens: string[];
  right_only_allergens: string[];
}

export interface CompareResponse {
  left: CompareScanSide;
  right: CompareScanSide;
  diff: CompareDiff;
}
