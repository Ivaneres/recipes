"""Suggest concise recipe tags with an OpenAI text model."""

from __future__ import annotations

import logging
import re
from typing import Any, Callable, Dict, Iterable, List, Optional

from pydantic import BaseModel, Field

from app.config import settings

CompleteFn = Callable[[str], Dict[str, Any]]

DEFAULT_TEXT_MODEL = "gpt-4o-mini"
MAX_TAGS = 6

TAG_RULES = """Tagging rules:
- Return 3 to 6 concise tags in Title Case, no duplicates, and no leading '#'.
- Prefer this app vocabulary when it genuinely applies: Vegetarian, Vegan, High protein, Under 30, No cook, One pot, Make ahead, Baking, Breakfast, Brunch, Lunch, Dinner, Snack, Dessert, Weeknight, Weekend, Comfort food, Healthy, Spicy, Kid friendly.
- Use "Make ahead" sparingly. Only include it when the recipe is explicitly described as make-ahead or freezer-friendly, or genuinely needs components prepared or chilled well in advance. Do not add it merely because leftovers keep for a day or prep is quick.
- You may add up to two short, obvious cuisine or dish tags from the recipe text (for example Italian, Thai, Soup, Pasta, Salad, Curry).
- Only tag what is supported by the recipe title, ingredients, method, times, servings, difficulty or calories. Never invent dietary, cuisine or timing claims.
- Vegetarian: no meat, fish or seafood. Vegan: also no dairy, eggs or honey.
- High protein: only when protein-rich ingredients (meat, fish, seafood, eggs, legumes, tofu or dairy) are prominent.
- Under 30: only when prep plus cook time is stated and totals 30 minutes or less.
- No cook: only when the method uses no cooking or baking (mixing, blending, chilling or assembling is fine).
- One pot: only when the recipe is made in one pot, pan, tray or appliance.
- Baking: only for baked goods, cakes, breads, pastries or oven-baked dishes where baking is central.
- Avoid generic tags like Food, Recipe, Meal, Easy or Tasty."""

TAG_SYSTEM = (
    "You tag recipes for a home cooking recipe app. Tags help people filter and browse recipes.\n\n"
    + TAG_RULES
)

_CANONICAL_TAGS = {
    "under 30": "Under 30",
    "under 30 min": "Under 30",
    "under 30 mins": "Under 30",
    "under 30 minutes": "Under 30",
    "vegetarian": "Vegetarian",
    "vegan": "Vegan",
    "high protein": "High protein",
    "high-protein": "High protein",
    "no cook": "No cook",
    "no-cook": "No cook",
    "nocook": "No cook",
    "one pot": "One pot",
    "one-pot": "One pot",
    "make ahead": "Make ahead",
    "make-ahead": "Make ahead",
    "baking": "Baking",
    "breakfast": "Breakfast",
    "brunch": "Brunch",
    "lunch": "Lunch",
    "dinner": "Dinner",
    "snack": "Snack",
    "dessert": "Dessert",
    "weeknight": "Weeknight",
    "weekend": "Weekend",
    "comfort food": "Comfort food",
    "healthy": "Healthy",
    "spicy": "Spicy",
    "kid friendly": "Kid friendly",
    "kid-friendly": "Kid friendly",
    "desserts": "Dessert",
    "dinners": "Dinner",
    "lunches": "Lunch",
    "breakfasts": "Breakfast",
}

_GENERIC_TAGS = frozenset({"food", "recipe", "meal", "easy", "tasty", "dishes", "dish"})


class TaggingError(Exception):
    """Tag generation failed; the message is safe to show to the user."""


class TaggingInputError(TaggingError):
    """There is not enough recipe content to tag."""


class TaggingNotConfiguredError(TaggingError):
    """No OpenAI API key is configured for tagging."""


class TagSuggestion(BaseModel):
    tags: list[str] = Field(
        default_factory=list,
        description="3-6 concise Title Case recipe tags using the preferred app vocabulary where accurate",
    )


def normalize_tags(raw_tags: Iterable[Any], max_tags: int = MAX_TAGS) -> List[str]:
    """Trim, canonicalise known app tags, dedupe case-insensitively, and cap length."""
    cleaned: List[str] = []
    seen: set[str] = set()
    for raw in raw_tags or []:
        tag = re.sub(r"\s+", " ", str(raw or "").strip().lstrip("#").strip())
        if not tag or len(tag) > 40:
            continue
        key = tag.lower()
        tag = _CANONICAL_TAGS.get(key, tag)
        key = tag.lower()
        if key in seen or key in _GENERIC_TAGS:
            continue
        seen.add(key)
        cleaned.append(tag)
        if len(cleaned) >= max_tags:
            break
    return cleaned


def _strip_html(value: Any) -> str:
    text = str(value or "")
    if not text:
        return ""
    if re.search(r"<[a-z][\s\S]*>", text, re.IGNORECASE):
        text = re.sub(r"<[^>]+>", " ", text)
    return re.sub(r"\s+", " ", text).strip()


def _value(payload: Any, key: str, default: Any = None) -> Any:
    if isinstance(payload, dict):
        return payload.get(key, default)
    return getattr(payload, key, default)


def _format_ingredients(raw: Any) -> List[str]:
    lines: List[str] = []
    for item in raw or []:
        if isinstance(item, dict):
            name = str(item.get("name") or "").strip()
            quantity = item.get("quantity")
            unit = str(item.get("unit") or "").strip()
        else:
            name = str(getattr(item, "name", item) or "").strip()
            quantity = getattr(item, "quantity", None)
            unit = str(getattr(item, "unit", "") or "").strip()
        if not name:
            continue
        prefix = " ".join(
            str(part) for part in (quantity if quantity is not None else "", unit) if str(part).strip()
        )
        lines.append(f"{prefix} {name}".strip())
    return lines


def build_recipe_text(payload: Any) -> str:
    """Build a compact recipe summary for the tagger prompt."""
    title = _strip_html(_value(payload, "title", ""))
    description = _strip_html(_value(payload, "description", ""))[:600]
    ingredients = _format_ingredients(_value(payload, "ingredients", []))
    instructions = _strip_html(_value(payload, "instructions", ""))[:2500]
    prep = _value(payload, "prep_time_minutes")
    cook = _value(payload, "cook_time_minutes")
    servings = _value(payload, "servings")
    difficulty = _strip_html(_value(payload, "difficulty", ""))
    calories = _value(payload, "calories")

    if not title and not ingredients and not instructions:
        raise TaggingInputError("Add a title or some recipe detail before suggesting tags.")

    lines: List[str] = []
    if title:
        lines.append(f"Title: {title}")
    if description:
        lines.append(f"Description: {description}")
    if ingredients:
        lines.append("Ingredients: " + "; ".join(ingredients[:40])[:1800])
    if instructions:
        lines.append("Method: " + instructions)
    if prep is not None:
        lines.append(f"Prep time: {prep} minutes")
    if cook is not None:
        lines.append(f"Cook time: {cook} minutes")
    if prep is not None and cook is not None:
        lines.append(f"Total time: {float(prep) + float(cook):g} minutes")
    if servings is not None:
        lines.append(f"Servings: {servings}")
    if difficulty:
        lines.append(f"Difficulty: {difficulty}")
    if calories is not None:
        lines.append(f"Calories per serving: {calories}")
    return "\n".join(lines)


def _openai_tags(recipe_text: str, api_key: str, model: str) -> Dict[str, Any]:
    try:
        from openai import OpenAI

        client = OpenAI(api_key=api_key, timeout=30.0)
        completion = client.chat.completions.parse(
            model=model or DEFAULT_TEXT_MODEL,
            messages=[
                {"role": "system", "content": TAG_SYSTEM},
                {"role": "user", "content": recipe_text},
            ],
            response_format=TagSuggestion,
        )
    except Exception as exc:
        logging.getLogger(__name__).exception("recipe tag generation failed")
        raise TaggingError("Couldn’t suggest tags. Try again in a moment.") from exc

    parsed = completion.choices[0].message.parsed
    if parsed is None:
        raise TaggingError("Couldn’t suggest tags for this recipe. Try again.")
    return parsed.model_dump()


def generate_recipe_tags(
    recipe_payload: Any,
    *,
    complete: Optional[CompleteFn] = None,
    api_key: Optional[str] = None,
    model: Optional[str] = None,
) -> List[str]:
    """Return 3-6 normalised tags for a recipe payload (dict or ORM object)."""
    recipe_text = build_recipe_text(recipe_payload)
    key = (api_key if api_key is not None else settings.openai_api_key or "").strip()
    model_name = (model or settings.openai_model or DEFAULT_TEXT_MODEL).strip()
    if complete is None and not key:
        raise TaggingNotConfiguredError(
            "Auto-tagging is not configured. Add OPENAI_API_KEY to the backend .env file and restart the server."
        )
    payload = complete(recipe_text) if complete is not None else _openai_tags(recipe_text, key, model_name)
    raw_tags = payload.get("tags", []) if isinstance(payload, dict) else getattr(payload, "tags", [])
    tags = normalize_tags(raw_tags)
    if not tags:
        raise TaggingError("Couldn’t suggest tags for this recipe. Try again.")
    return tags
