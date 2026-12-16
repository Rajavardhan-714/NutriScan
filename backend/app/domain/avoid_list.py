import re
from typing import Iterable, List, Optional

from backend.app.domain.knowledge_base import KnowledgeBase
from backend.app.domain.models import ParsedItem

MAX_AVOID_TERM_LENGTH = 60
AVOID_FLAG = "On avoid list"


def normalize_avoid_term(value: str) -> str:
    """Lowercase, collapse whitespace, and trim a single avoid-list term."""
    cleaned = re.sub(r"\s+", " ", (value or "").strip().lower())
    return cleaned[:MAX_AVOID_TERM_LENGTH].strip()


def normalize_avoid_ingredients(values: Optional[Iterable[str]]) -> List[str]:
    """Normalize and dedupe avoid-list terms while preserving user order."""
    if not values:
        return []
    result: List[str] = []
    seen = set()
    for raw in values:
        if not isinstance(raw, str):
            continue
        term = normalize_avoid_term(raw)
        if term and term not in seen:
            seen.add(term)
            result.append(term)
    return result


def _matches_phrase(term: str, text: str) -> bool:
    if not term or not text:
        return False
    if term == text:
        return True
    if len(term) < 3:
        return False
    pattern = r"(?<![a-z0-9])" + re.escape(term) + r"(?![a-z0-9])"
    return re.search(pattern, text) is not None


def find_avoid_match(
    item: ParsedItem,
    avoid_terms: List[str],
    kb: Optional[KnowledgeBase] = None,
) -> Optional[str]:
    """Return the avoid-list term matching an item, if any.

    Matches against the item's canonical and raw names, and resolves aliases
    (e.g. "E621" / "MSG" -> "monosodium glutamate") through the knowledge base.
    """
    if not avoid_terms:
        return None

    canonical = normalize_avoid_term(item.canonical_name)
    raw = normalize_avoid_term(item.raw_name)

    for term in avoid_terms:
        if _matches_phrase(term, canonical) or _matches_phrase(term, raw):
            return term
        if kb is not None:
            try:
                resolved = kb.find_ingredient(term)
            except Exception:
                resolved = None
            if resolved and normalize_avoid_term(resolved.canonical_name) == canonical:
                return term
    return None
