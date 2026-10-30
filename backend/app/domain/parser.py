import re
from typing import List, Optional
from backend.app.domain.models import ParsedItem, SeverityTier
from backend.app.domain.knowledge_base import KnowledgeBase


class IngredientParser:
    def __init__(self, knowledge_base: KnowledgeBase):
        self.kb = knowledge_base

    def parse_item(self, raw_name: str, parent: Optional[str] = None) -> ParsedItem:
        cleaned = raw_name.strip()
        
        # Check for precautionary allergen statements (longest prefix first)
        precautionary_match = re.search(
            r"(?:may contain traces of|contains traces of|traces of|may contain|manufactured (?:in|on)|processed in|shared equipment)\s+(.+)",
            cleaned,
            re.IGNORECASE,
        )
        is_precautionary = bool(precautionary_match)
        lookup_target = precautionary_match.group(1).strip() if is_precautionary else cleaned

        matched = self.kb.lookup(lookup_target)

        if matched:
            flags = []
            if is_precautionary:
                flags.append("Precautionary / Traces")
            if matched.animal_derived:
                flags.append("Animal derived")
            if matched.sugar_related:
                flags.append("Sugar related")
            if matched.allergen_tag:
                flags.append(f"Contains {matched.allergen_tag}")

            return ParsedItem(
                raw_name=cleaned,
                canonical_name=matched.canonical_name,
                tier=SeverityTier.UNKNOWN if is_precautionary else matched.tier,
                parent=parent,
                allergen_tag=matched.allergen_tag,
                animal_derived=matched.animal_derived,
                sugar_related=matched.sugar_related,
                flags=flags,
            )
        else:
            flags = ["Precautionary / Traces"] if is_precautionary else ["Not in database"]
            return ParsedItem(
                raw_name=cleaned,
                canonical_name=cleaned,
                tier=SeverityTier.UNKNOWN,
                parent=parent,
                flags=flags,
            )

    def parse_label(self, label_text: str) -> List[ParsedItem]:
        """Parses a full ingredients string, respecting parentheses and nested sub-ingredients."""
        items: List[ParsedItem] = []
        # Pattern to find top-level tokens, respecting nested parentheses
        tokens = self._split_top_level(label_text)

        for token in tokens:
            token = token.strip()
            if not token:
                continue

            # Check if token has parenthetical sub-ingredients: "Parent (child1, child2)"
            match = re.match(r"^([^(]+)\((.+)\)$", token)
            if match:
                parent_name = match.group(1).strip()
                sub_text = match.group(2).strip()
                sub_tokens = self._split_top_level(sub_text)
                for sub_token in sub_tokens:
                    if sub_token.strip():
                        items.append(self.parse_item(sub_token.strip(), parent=parent_name))
            else:
                items.append(self.parse_item(token))

        return items

    def _split_top_level(self, text: str) -> List[str]:
        """Splits text by commas/semicolons, but ignores commas inside parentheses."""
        tokens = []
        current = []
        depth = 0

        for char in text:
            if char in "([":
                depth += 1
                current.append(char)
            elif char in ")]":
                depth = max(0, depth - 1)
                current.append(char)
            elif char in ",;" and depth == 0:
                token_str = "".join(current).strip()
                if token_str:
                    tokens.append(token_str)
                current = []
            else:
                current.append(char)

        last_token = "".join(current).strip()
        if last_token:
            tokens.append(last_token)

        return tokens


from backend.app.domain.knowledge_base import KnowledgeBase, default_knowledge_base


def parse_ingredient_hierarchy(label_text: str, kb: Optional[KnowledgeBase] = None) -> List[dict]:
    """Parses a raw ingredient label string into a structured list of parent and sub-ingredients."""
    parser = IngredientParser(kb or default_knowledge_base)
    tokens = parser._split_top_level(label_text)
    hierarchy = []
    for token in tokens:
        token = token.strip()
        if not token:
            continue
        match = re.match(r"^([^(]+)\((.+)\)$", token)
        if match:
            parent_name = match.group(1).strip()
            sub_text = match.group(2).strip()
            sub_tokens = parser._split_top_level(sub_text)
            sub_items = [{"raw_name": s.strip()} for s in sub_tokens if s.strip()]
            hierarchy.append({
                "raw_name": parent_name,
                "sub_ingredients": sub_items,
            })
        else:
            hierarchy.append({
                "raw_name": token,
                "sub_ingredients": [],
            })
    return hierarchy
