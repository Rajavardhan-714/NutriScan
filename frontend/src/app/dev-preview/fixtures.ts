import { ParsedItem, ScanResult } from '../types';

export type PreviewState =
  | 'all'
  | 'header_signed_in_desktop'
  | 'header_signed_in_mobile'
  | 'scan_progress_desktop'
  | 'scan_progress_mobile'
  | 'unreadable'
  | 'file_size'
  | 'file_type'
  | 'camera_fallback'
  | 'connection_lost'
  | 'server_busy'
  | 'rate_limited'
  | 'session_expired_file'
  | 'session_expired_no_file'
  | 'signin_error'
  | 'confirmation_sent'
  | 'resend_countdown'
  | 'weak_password'
  | 'too_many_attempts'
  | 'results_skeleton'
  | 'results_default_desktop'
  | 'results_default_mobile'
  | 'results_row_expanded'
  | 'results_row_editing'
  | 'results_edit_toast'
  | 'results_row_recheck_unknown'
  | 'results_allergen_capped'
  | 'results_allergen_uncapped'
  | 'results_may_contain_true'
  | 'results_incomplete'
  | 'results_score_floor'
  | 'results_diabetic'
  | 'results_empty_list'
  | 'results_reopened_header'
  | 'results_profile_changed'
  | 'results_sticky_mobile_chip'
  | 'results_scoring_v2'
  | 'history_default'
  | 'history_loading'
  | 'history_empty'
  | 'history_error'
  | 'history_delete_swipe'
  | 'history_deleted_empty_undo'
  | 'profile_default'
  | 'profile_edited'
  | 'profile_saving'
  | 'profile_saved_toast'
  | 'profile_error'
  | 'profile_loading'
  | 'profile_load_failed'
  | 'profile_discard_changes';

export const SAMPLE_ITEMS: ParsedItem[] = [
  { raw_name: 'Rolled oats', canonical_name: 'rolled oats', tier: 'Low', tier_applied: 'Low', penalty: 2, animal_derived: false, sugar_related: false, flags: [] },
  { raw_name: 'Cane sugar', canonical_name: 'cane sugar', tier: 'Low', tier_applied: 'Low', penalty: 2, animal_derived: false, sugar_related: true, flags: [] },
  { raw_name: 'Almonds', canonical_name: 'almonds', tier: 'Moderate', tier_applied: 'Moderate', penalty: 8, allergen_tag: 'Tree Nuts', animal_derived: false, sugar_related: false, flags: [] },
  { raw_name: 'Honey', canonical_name: 'honey', tier: 'Moderate', tier_applied: 'Moderate', penalty: 8, animal_derived: true, sugar_related: true, flags: [] },
  { raw_name: 'Soy lecithin', canonical_name: 'soy lecithin', tier: 'Low', tier_applied: 'Low', penalty: 2, allergen_tag: 'Soybeans', animal_derived: false, sugar_related: false, flags: [] },
  { raw_name: 'Dried milk', canonical_name: 'dried milk', tier: 'Moderate', tier_applied: 'Moderate', penalty: 8, allergen_tag: 'Milk', animal_derived: true, sugar_related: false, flags: [] },
  { raw_name: 'Wheat flour', canonical_name: 'wheat flour', tier: 'Low', tier_applied: 'Low', penalty: 2, allergen_tag: 'Wheat', animal_derived: false, sugar_related: false, flags: [] },
  { raw_name: 'Hydrogenated oil', canonical_name: 'hydrogenated oil', tier: 'High', tier_applied: 'High', penalty: 20, animal_derived: false, sugar_related: false, flags: [] },
  { raw_name: 'Natural flavor', canonical_name: 'natural flavor', tier: 'Unreviewed', tier_applied: 'Unreviewed', penalty: 0, animal_derived: false, sugar_related: false, flags: ['Unreviewed'] },
  { raw_name: 'Spice extract', canonical_name: 'spice extract', tier: 'Not in database', tier_applied: 'Not in database', penalty: 0, animal_derived: false, sugar_related: false, flags: ['Not in database'] },
];

export const SAMPLE_RESULT: ScanResult = {
  score: 48,
  penalty_total: 52,
  cap_applied: false,
  allergen_alerts: [],
  incomplete_analysis: false,
  items: SAMPLE_ITEMS,
};

export const SAMPLE_EXPLANATIONS: Record<string, string> = {
  'hydrogenated oil': 'Partially or fully hydrogenated oils are industrially hardened fats linked to trans fatty acids.',
};

export const NOOP_ASYNC = async () => false;
export const NOOP = () => {};

export interface SectionProps {
  show: (id: PreviewState) => boolean;
}

export const PREVIEW_STATES: { id: PreviewState; label: string; group: 'Header & Progress' | 'Scanner' | 'Auth' | 'Results (4a)' | 'Results (4b)' | 'History' | 'Profile' }[] = [
    { id: 'all', label: 'All States', group: 'Header & Progress' },
    { id: 'header_signed_in_desktop', label: 'Screen 3: Signed-In Header (Desktop)', group: 'Header & Progress' },
    { id: 'header_signed_in_mobile', label: 'Screen 4: Signed-In Header (Mobile)', group: 'Header & Progress' },
    { id: 'scan_progress_desktop', label: 'Screen 5: Scan Progress + Cancel (Desktop)', group: 'Header & Progress' },
    { id: 'scan_progress_mobile', label: 'Screen 6: Scan Progress + Cancel (Mobile)', group: 'Header & Progress' },
    { id: 'unreadable', label: 'Screen 7/8: Unreadable Label', group: 'Scanner' },
    { id: 'file_size', label: 'Screen 9/10: File Too Large', group: 'Scanner' },
    { id: 'file_type', label: 'Screen 9/10: Invalid File Format', group: 'Scanner' },
    { id: 'camera_fallback', label: 'Screen 9/10: Camera Fallback Notice', group: 'Scanner' },
    { id: 'connection_lost', label: 'Screen 11/12: Connection Lost', group: 'Scanner' },
    { id: 'server_busy', label: 'Screen 11/12: Server Busy', group: 'Scanner' },
    { id: 'rate_limited', label: 'Screen 11/12: Rate Limited Scans', group: 'Scanner' },
    { id: 'session_expired_file', label: 'Screen 20/21: Session Expired (With File)', group: 'Auth' },
    { id: 'session_expired_no_file', label: 'Screen 20/21: Session Expired (No File)', group: 'Auth' },
    { id: 'signin_error', label: 'Screen 16: Sign-In Error', group: 'Auth' },
    { id: 'confirmation_sent', label: 'Screen 17: Confirmation Sent', group: 'Auth' },
    { id: 'resend_countdown', label: 'Screen 18/19: Resend Countdown', group: 'Auth' },
    { id: 'weak_password', label: 'Screen 22/23: Weak Password Error', group: 'Auth' },
    { id: 'too_many_attempts', label: 'Screen 22/23: Too Many Attempts', group: 'Auth' },
    { id: 'results_skeleton', label: 'Screen 24: Results Loading Skeleton', group: 'Results (4a)' },
    { id: 'results_default_desktop', label: 'Screen 25: Results Default (Desktop)', group: 'Results (4a)' },
    { id: 'results_default_mobile', label: 'Screen 26: Results Default (Mobile)', group: 'Results (4a)' },
    { id: 'results_row_expanded', label: 'Screen 25: Expanded Row', group: 'Results (4a)' },
    { id: 'results_row_editing', label: 'Screen 36: Editing Row', group: 'Results (4a)' },
    { id: 'results_edit_toast', label: 'Screen 36: Edit & Undo Toast', group: 'Results (4a)' },
    { id: 'results_row_recheck_unknown', label: 'Screen 37/38: Row Recheck & Unknown', group: 'Results (4a)' },
    { id: 'results_allergen_capped', label: 'Screen 27: Allergen Capped (40)', group: 'Results (4b)' },
    { id: 'results_allergen_uncapped', label: 'Screen 28/29: Allergen Uncapped (31)', group: 'Results (4b)' },
    { id: 'results_may_contain_true', label: 'Screen 28/29: May Contain Allergens', group: 'Results (4b)' },
    { id: 'results_incomplete', label: 'Screen 31: Incomplete Analysis', group: 'Results (4b)' },
    { id: 'results_score_floor', label: 'Screen 32/33: Score Floor (0)', group: 'Results (4b)' },
    { id: 'results_diabetic', label: 'Screen 30: Diabetic Profile', group: 'Results (4b)' },
    { id: 'results_empty_list', label: 'Screen 34/35: Empty List', group: 'Results (4b)' },
    { id: 'results_reopened_header', label: 'Screen 39/40: Reopened Header', group: 'Results (4b)' },
    { id: 'results_profile_changed', label: 'Screen 39/40: Profile Changed Banner', group: 'Results (4b)' },
    { id: 'results_sticky_mobile_chip', label: 'Screen 26: Sticky Mobile Score Chip', group: 'Results (4b)' },
    { id: 'results_scoring_v2', label: 'Scoring v2 (Range, Allergen Gate, Not Vegan, v1 Baseline)', group: 'Results (4b)' },
  ];
