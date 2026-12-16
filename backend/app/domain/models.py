from enum import Enum
from typing import List, Optional
from pydantic import BaseModel, Field


class SeverityTier(str, Enum):
    HARMLESS = "Harmless"
    LOW = "Low"
    MODERATE = "Moderate"
    HIGH = "High"
    UNCURATED = "Unreviewed"
    UNKNOWN = "Not in database"


TIER_PENALTIES = {
    SeverityTier.HARMLESS: 0,
    SeverityTier.LOW: 2,
    SeverityTier.MODERATE: 8,
    SeverityTier.HIGH: 20,
    SeverityTier.UNCURATED: 0,
    SeverityTier.UNKNOWN: 0,
}


class DietaryProfile(BaseModel):
    allergies: List[str] = Field(default_factory=list)
    is_diabetic: bool = False
    is_vegan: bool = False
    avoid_ingredients: List[str] = Field(default_factory=list)
    avoid_strict: bool = False


class CanonicalIngredient(BaseModel):
    id: str
    canonical_name: str
    tier: Optional[SeverityTier] = SeverityTier.UNCURATED
    allergen_tag: Optional[str] = None
    animal_derived: bool = False
    sugar_related: bool = False
    scan_frequency: int = 0
    aliases: List[str] = Field(default_factory=list)


class CurationAuditRecord(BaseModel):
    id: Optional[str] = None
    ingredient_id: str
    curator_id: str
    old_tier: Optional[SeverityTier] = None
    new_tier: SeverityTier
    citation_url: str
    notes: Optional[str] = None
    created_at: Optional[str] = None


class ParsedItem(BaseModel):
    raw_name: str
    canonical_name: str
    tier: SeverityTier
    parent: Optional[str] = None
    allergen_tag: Optional[str] = None
    animal_derived: bool = False
    sugar_related: bool = False
    flags: List[str] = Field(default_factory=list)
    tier_applied: Optional[SeverityTier] = None
    penalty: int = 0
    may_contain_allergens: Optional[bool] = None


class ScanResult(BaseModel):
    score: int
    penalty_total: int = 0
    cap_applied: bool = False
    items: List[ParsedItem]
    allergen_alerts: List[str] = Field(default_factory=list)
    avoid_matches: List[str] = Field(default_factory=list)
    incomplete_analysis: bool = False
    scoring_version: str = "v1"
    score_min: Optional[int] = None
    score_max: Optional[int] = None
