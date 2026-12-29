"""Unit tests for LLM category auto-assignment prompt + validation."""
import pytest

from app.services.category_assigner import (
    CATEGORY_SYSTEM,
    CategoryAssignmentError,
    CategoryAssignmentInputError,
    CategoryAssignmentNotConfiguredError,
    build_category_prompt,
    generate_category_suggestions,
)

CATEGORIES = [
    {"id": 1, "name": "Dinner"},
    {"id": 2, "name": "Baking"},
]
RECIPES = [
    {
        "id": 10,
        "title": "Lemon Drizzle Loaf",
        "tags": ["Baking", "Vegetarian"],
        "description": "<p>A zesty <strong>loaf</strong>.</p>",
        "ingredients": [{"name": "plain flour", "quantity": 225, "unit": "g"}, {"name": "lemon zest"}],
        "instructions": "<p>Bake until golden.</p>",
        "prep_time_minutes": 15,
        "cook_time_minutes": 40,
    },
    {
        "id": 11,
        "title": "Chicken Curry",
        "tags": ["Dinner"],
        "ingredients": [{"name": "chicken thighs"}],
        "instructions": "Simmer the curry.",
    },
]


def test_category_prompt_lists_every_category_and_compact_recipe_context():
    prompt = build_category_prompt(RECIPES, CATEGORIES)
    assert "- category_id 1: Dinner" in prompt
    assert "- category_id 2: Baking" in prompt
    assert "recipe_id: 10" in prompt
    assert "Title: Lemon Drizzle Loaf" in prompt
    assert "Tags: Baking, Vegetarian" in prompt
    assert "Description: A zesty loaf." in prompt
    assert "plain flour" in prompt
    assert "Bake until golden." in prompt
    assert "Time: prep 15 min, cook 40 min" in prompt
    assert "recipe_id: 11" in prompt
    assert "Only use category_id" in CATEGORY_SYSTEM and "Never invent a category" in CATEGORY_SYSTEM


def test_generate_category_suggestions_validates_model_output_and_keeps_order():
    calls = []

    def fake_complete(system, prompt):
        calls.append(prompt)
        return {
            "assignments": [
                {"recipe_id": 10, "category_id": 2, "confidence": 0.93, "reason": "  A   baked sweet. "},
                {"recipe_id": 11, "category_id": 1, "confidence": -0.2, "reason": "Main dish."},
                {"recipe_id": 11, "category_id": 2, "confidence": 1.7, "reason": "duplicate ignored"},
                {"recipe_id": 999, "category_id": 1, "confidence": 0.5, "reason": "not in batch"},
                {"recipe_id": 10, "category_id": 999, "confidence": 0.5, "reason": "unknown category"},
            ]
        }

    suggestions = generate_category_suggestions(RECIPES, CATEGORIES, complete=fake_complete)
    assert len(calls) == 1
    assert suggestions == [
        {"recipe_id": 10, "category_id": 2, "confidence": 0.93, "reason": "A baked sweet."},
        {"recipe_id": 11, "category_id": 1, "confidence": 0.0, "reason": "Main dish."},
    ]
    assert "category_id 1: Dinner" in calls[0]


def test_generate_category_suggestions_batches_and_requires_matches():
    prompts = []

    def fake_complete(_system, prompt):
        prompts.append(prompt)
        if "recipe_id: 10" in prompt:
            return {"assignments": [{"recipe_id": 10, "category_id": 2, "confidence": 0.9, "reason": "Bake."}]}
        return {"assignments": [{"recipe_id": 11, "category_id": 1, "confidence": 0.8, "reason": "Dinner."}]}

    suggestions = generate_category_suggestions(RECIPES, CATEGORIES, complete=fake_complete, batch_size=1)
    assert [s["recipe_id"] for s in suggestions] == [10, 11]
    assert len(prompts) == 2
    assert "recipe_id: 11" not in prompts[0]

    def junk(_system, _prompt):
        return {"assignments": [{"recipe_id": 10, "category_id": 999, "confidence": 0.5, "reason": "bad"}]}

    with pytest.raises(CategoryAssignmentError):
        generate_category_suggestions(RECIPES, CATEGORIES, complete=junk)


def test_category_assigner_errors_when_unconfigured_or_empty():
    with pytest.raises(CategoryAssignmentInputError):
        generate_category_suggestions(RECIPES, [], complete=lambda _s, _p: {})
    with pytest.raises(CategoryAssignmentInputError):
        generate_category_suggestions([], CATEGORIES, complete=lambda _s, _p: {})
    with pytest.raises(CategoryAssignmentNotConfiguredError):
        generate_category_suggestions(RECIPES, CATEGORIES, api_key="")

    def raises(_system, _prompt):
        raise RuntimeError("network down")

    with pytest.raises(CategoryAssignmentError):
        generate_category_suggestions(RECIPES, CATEGORIES, complete=raises)
