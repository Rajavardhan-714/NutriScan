"""
Tests for Curation Schema, Audit Trail, and In-Memory Curation Mutation (Ticket 01)
"""
import pytest
from backend.app.domain.knowledge_base import KnowledgeBase
from backend.app.domain.models import CanonicalIngredient, CurationAuditRecord, SeverityTier


def test_canonical_ingredient_has_scan_frequency():
    ing = CanonicalIngredient(
        id="ing-test",
        canonical_name="test additive",
        tier=SeverityTier.UNCURATED,
        scan_frequency=12,
    )
    assert ing.scan_frequency == 12


def test_curation_audit_record_validation():
    audit = CurationAuditRecord(
        ingredient_id="ing-msg",
        curator_id="dr_nutritionist@example.com",
        old_tier=SeverityTier.UNCURATED,
        new_tier=SeverityTier.MODERATE,
        citation_url="https://www.fda.gov/food/food-additives",
        notes="Classified as Moderate due to glutamate sensitivity concerns.",
    )
    assert audit.new_tier == SeverityTier.MODERATE
    assert audit.old_tier == SeverityTier.UNCURATED
    assert "fda.gov" in audit.citation_url


def test_knowledge_base_curate_ingredient_in_memory():
    kb = KnowledgeBase()
    # Sugar starts at Moderate
    sugar = kb.find_ingredient("sugar")
    assert sugar is not None
    assert sugar.tier == SeverityTier.MODERATE

    # Curate sugar in-memory
    updated = kb.curate_ingredient(
        ingredient_id=sugar.id,
        new_tier=SeverityTier.HIGH,
        curator_id="curator-1",
        citation_url="https://who.int/sugar-guidelines",
        notes="Elevated per updated WHO dietary sugar intake guidelines.",
    )
    assert updated is True
    relooked = kb.find_ingredient("sugar")
    assert relooked.tier == SeverityTier.HIGH
