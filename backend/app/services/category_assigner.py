"""LLM-backed category proposals for recipes not yet placed in a category."""

from __future__ import annotations

import logging
import re
from typing import Any, Callable, Dict, Iterable, List, Optional

from pydantic import BaseModel, Field

from app.config import settings

CompleteFn = Callable[[str, str], Dict[str, Any]]

DEFAULT_TEXT_MODEL = "gpt-4o-mini"
BATCH_SIZE = 12

CATEGORY_SYSTEM = """You sort recipes into the existing categories of a home cooking recipe app.
For each recipe, choose the single category a hungry person browsing the app would most expect to find it in.

Rules:
- Only use category_id values from the provided category list. Never invent a category.
- Return exactly one assignment for every recipe_id in the batch.
- Prefer the most specific sensible category. Use Dinner for main dishes, Breakfast & Brunch for morning food, Baking for breads/pastries/sweet bakes, Soups & Noodles for broths/soups/noodle bowls, Salads & Sides for salads and vegetable sides, Snacks & Dips for dips/drinks/small bites, and Basics & Sauces for stocks, pastes and building-block recipes.
- Use the recipe title, tags, description, ingredients and method. Do not invent facts.
- If a recipe is genuinely ambiguous, pick the closest category and use a lower confidence.
- reason: one short, concrete sentence (max 25 words) explaining the choice.
- confidence: 0.0 to 1.0 reflecting how clearly the recipe fits the chosen category."""


class CategoryAssignmentError(Exception):
    """Category proposal generation failed; message is safe to show to the admin."""


class CategoryAssignmentInputError(CategoryAssignmentError):
    """Not enough data to generate proposals."""


class CategoryAssignmentNotConfiguredError(CategoryAssignmentError):
    """No OpenAI API key is configured."""


class CategoryAssignmentDecision(BaseModel):
    recipe_id: int
    category_id: int
    confidence: float = Field(ge=0.0, le=1.0)
    reason: str = Field(default="", max_length=240)


class CategoryAssignmentBatch(BaseModel):
    assignments: List[CategoryAssignmentDecision] = Field(default_factory=list)


def _strip_html(value: Any) -> str:
    text = str(value or "")
    if not text:
        return ""
    if re.search(r"<[a-z][\s\S]*>", text, re.IGNORECASE):
        text = re.sub(r"<[^>]+>", " ", text)
    text = re.sub(r"\s+", " ", text).strip()
    return re.sub(r"\s+([.,!?;:])", r"\1", text)


def _value(payload: Any, key: str, default: Any = None) -> Any:
    if isinstance(payload, dict):
        return payload.get(key, default)
    return getattr(payload, key, default)


def _compact_recipe(recipe: Any) -> str:
    title = _strip_html(_value(recipe, "title", ""))
    recipe_id = _value(recipe, "id", None)
    tags = [str(t) for t in (_value(recipe, "tags", []) or []) if str(t).strip()]
    description = _strip_html(_value(recipe, "description", ""))[:320]
    ingredients: List[str] = []
    for item in (_value(recipe, "ingredients", []) or [])[:14]:
        if isinstance(item, dict):
            name = str(item.get("name") or "").strip()
        else:
            name = str(getattr(item, "name", item) or "").strip()
        if name:
            ingredients.append(name)
    instructions = _strip_html(_value(recipe, "instructions", ""))[:260]
    prep = _value(recipe, "prep_time_minutes")
    cook = _value(recipe, "cook_time_minutes")

    lines = [f"recipe_id: {recipe_id}", f"Title: {title}"]
    if tags:
        lines.append("Tags: " + ", ".join(tags[:8]))
    if description:
        lines.append("Description: " + description)
    if ingredients:
        lines.append("Ingredients: " + "; ".join(ingredients))
    if instructions:
        lines.append("Method excerpt: " + instructions)
    if prep is not None or cook is not None:
        lines.append(f"Time: prep {prep if prep is not None else '?'} min, cook {cook if cook is not None else '?'} min")
    return "\n".join(lines)


def build_category_prompt(recipes: Iterable[Any], categories: Iterable[Dict[str, Any]]) -> str:
    cats = [f"- category_id {int(c['id'])}: {str(c['name']).strip()}" for c in categories]
    recipe_blocks = [_compact_recipe(r) for r in recipes]
    if not cats:
        raise CategoryAssignmentInputError("Create at least one category before running auto-assign.")
    if not recipe_blocks:
        raise CategoryAssignmentInputError("There are no unassigned recipes to suggest categories for.")
    return "Categories:\n" + "\n".join(cats) + "\n\nRecipes to assign:\n\n" + "\n\n---\n\n".join(recipe_blocks)


def _openai_assign(system: str, prompt: str, api_key: str, model: str) -> Dict[str, Any]:
    try:
        from openai import OpenAI

        client = OpenAI(api_key=api_key, timeout=60.0)
        completion = client.chat.completions.parse(
            model=model or DEFAULT_TEXT_MODEL,
            messages=[
                {"role": "system", "content": system},
                {"role": "user", "content": prompt},
            ],
            response_format=CategoryAssignmentBatch,
        )
    except Exception as exc:
        logging.getLogger(__name__).exception("category auto-assignment failed")
        raise CategoryAssignmentError("Couldn’t suggest categories. Try again in a moment.") from exc

    parsed = completion.choices[0].message.parsed
    if parsed is None:
        raise CategoryAssignmentError("Couldn’t suggest categories for these recipes. Try again.")
    return parsed.model_dump()


def _normalize_decision(
    raw: Any,
    batch_ids: List[int],
    valid_category_ids: set[int],
) -> Optional[Dict[str, Any]]:
    if isinstance(raw, BaseModel):
        raw = raw.model_dump()
    if not isinstance(raw, dict):
        return None
    try:
        recipe_id = int(raw.get("recipe_id"))
        category_id = int(raw.get("category_id"))
    except (TypeError, ValueError):
        return None
    if recipe_id not in batch_ids or category_id not in valid_category_ids:
        return None
    try:
        confidence = float(raw.get("confidence", 0.5))
    except (TypeError, ValueError):
        confidence = 0.5
    confidence = max(0.0, min(1.0, confidence))
    reason = re.sub(r"\s+", " ", str(raw.get("reason") or "").strip())[:240]
    return {
        "recipe_id": recipe_id,
        "category_id": category_id,
        "confidence": round(confidence, 3),
        "reason": reason,
    }


def generate_category_suggestions(
    recipes: List[Any],
    categories: List[Dict[str, Any]],
    *,
    complete: Optional[CompleteFn] = None,
    api_key: Optional[str] = None,
    model: Optional[str] = None,
    batch_size: int = BATCH_SIZE,
) -> List[Dict[str, Any]]:
    """Return one best-category proposal per recipe, in batches, validating ids."""
    if not categories:
        raise CategoryAssignmentInputError("Create at least one category before running auto-assign.")
    if not recipes:
        raise CategoryAssignmentInputError("There are no unassigned recipes to suggest categories for.")

    key = (api_key if api_key is not None else settings.openai_api_key or "").strip()
    model_name = (model or settings.openai_model or DEFAULT_TEXT_MODEL).strip()
    if complete is None and not key:
        raise CategoryAssignmentNotConfiguredError(
            "Auto-assign is not configured. Add OPENAI_API_KEY to the backend .env file and restart the server."
        )

    valid_category_ids = {int(c["id"]) for c in categories}
    suggestions_by_recipe: Dict[int, Dict[str, Any]] = {}
    size = max(1, int(batch_size or BATCH_SIZE))

    for start in range(0, len(recipes), size):
        batch = recipes[start:start + size]
        batch_ids = [int(_value(r, "id")) for r in batch if _value(r, "id") is not None]
        if not batch_ids:
            continue
        prompt = build_category_prompt(batch, categories)
        try:
            payload = complete(CATEGORY_SYSTEM, prompt) if complete is not None else _openai_assign(CATEGORY_SYSTEM, prompt, key, model_name)
        except CategoryAssignmentError:
            raise
        except Exception as exc:
            logging.getLogger(__name__).exception("category auto-assignment complete function failed")
            raise CategoryAssignmentError("Couldn’t suggest categories. Try again in a moment.") from exc
        if isinstance(payload, BaseModel):
            payload = payload.model_dump()
        raw_items = payload.get("assignments", []) if isinstance(payload, dict) else []
        for raw in raw_items:
            decision = _normalize_decision(raw, batch_ids, valid_category_ids)
            if decision and decision["recipe_id"] not in suggestions_by_recipe:
                suggestions_by_recipe[decision["recipe_id"]] = decision

    suggestions = [suggestions_by_recipe[int(_value(r, "id"))] for r in recipes if int(_value(r, "id")) in suggestions_by_recipe]
    if not suggestions:
        raise CategoryAssignmentError("Couldn’t match the model’s suggestions to your categories. Try again.")
    return suggestions
