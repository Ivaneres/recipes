"""Tests for LLM recipe auto-tagging."""
from fastapi.testclient import TestClient

from app.schemas.recipe import RecipeCreate
from app.services.recipe_tagger import (
    TAG_SYSTEM,
    TaggingError,
    TaggingInputError,
    TaggingNotConfiguredError,
    build_recipe_text,
    generate_recipe_tags,
    normalize_tags,
)


def _auth_headers(client: TestClient, username: str) -> dict:
    client.post(
        "/api/auth/register",
        json={"username": username, "email": f"{username}@example.com", "password": "secret"},
    )
    token = client.post(
        "/api/auth/login", json={"username": username, "password": "secret"}
    ).json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_tag_prompt_has_app_vocabulary_and_rules():
    prompt = TAG_SYSTEM.lower()
    for phrase in ("vegetarian", "vegan", "high protein", "under 30", "no cook", "one pot", "baking"):
        assert phrase in prompt
    assert "never invent" in prompt
    assert "3 to 6" in prompt
    assert "title case" in prompt
    assert "make ahead" in prompt
    assert "sparingly" in prompt
    assert "explicitly mentions make-ahead" in prompt


def test_normalize_tags_canonicalises_and_dedupes():
    tags = normalize_tags(
        [
            "#baking",
            "vegetarian",
            "Under 30 minutes",
            "Baking",
            "high-protein",
            "Food",
            "Make ahead",
            "make-ahead",
            "Soup",
            "Salad",
            "Curry",
            "Pasta",
        ]
    )
    assert tags == ["Baking", "Vegetarian", "Under 30", "High protein", "Make ahead", "Soup"]


def test_generate_recipe_tags_builds_context_and_limits_tags():
    seen = {}

    def fake_complete(text):
        seen["text"] = text
        return {
            "tags": [
                "#baking",
                "vegetarian",
                "Baking",
                "under 30 minutes",
                "High protein",
                "high-protein",
                "Make ahead",
                "Dessert",
                "Soup",
                "Curry",
                "Food",
            ]
        }

    tags = generate_recipe_tags(
        {
            "title": "Lemon Drizzle Loaf",
            "description": "<p>A bright loaf</p>",
            "ingredients": [
                {"name": "plain flour", "quantity": 225, "unit": "g"},
                {"name": "lemon zest", "quantity": 1, "unit": None},
            ],
            "instructions": "<p>Bake the loaf.</p>",
            "prep_time_minutes": 10,
            "cook_time_minutes": 20,
            "servings": 10,
        },
        complete=fake_complete,
    )
    assert tags == ["Baking", "Vegetarian", "Under 30", "High protein", "Make ahead", "Dessert"]
    assert "Title: Lemon Drizzle Loaf" in seen["text"]
    assert "Description: A bright loaf" in seen["text"]
    assert "225 g plain flour" in seen["text"]
    assert "Method: Bake the loaf." in seen["text"]
    assert "Total time: 30 minutes" in seen["text"]


def test_generate_recipe_tags_validation_and_errors():
    try:
        build_recipe_text({})
    except TaggingInputError:
        pass
    else:
        raise AssertionError("expected TaggingInputError")

    try:
        generate_recipe_tags({"title": "Soup"}, api_key="")
    except TaggingNotConfiguredError:
        pass
    else:
        raise AssertionError("expected TaggingNotConfiguredError")

    try:
        generate_recipe_tags({"title": "Soup"}, complete=lambda _text: {"tags": ["Food"]})
    except TaggingError:
        pass
    else:
        raise AssertionError("expected TaggingError for empty normalised tags")


def test_url_preview_auto_tags(client: TestClient, monkeypatch):
    headers = _auth_headers(client, "url-tagger")
    import app.api.routes.recipes as recipe_routes

    async def fake_preview(_url):
        return {
            "recipe": {
                "title": "Chickpea Curry",
                "description": "A quick curry",
                "ingredients": [{"name": "chickpeas", "quantity": 1, "unit": "can"}],
                "instructions": "1. Simmer everything.",
                "source_url": "https://example.com/curry",
            },
            "raw_ingredient_lines": ["1 can chickpeas"],
            "image_urls": [],
            "instructions_raw": "1. Simmer everything.",
        }

    monkeypatch.setattr(recipe_routes, "extract_recipe_preview_from_url", fake_preview)
    monkeypatch.setattr(recipe_routes, "generate_recipe_tags", lambda _payload: ["Vegan", "Under 30", "Curry"])

    response = client.get(
        "/api/recipes/import/preview",
        params={"url": "https://example.com/curry"},
        headers=headers,
    )
    assert response.status_code == 200, response.text
    assert response.json()["recipe"]["tags"] == ["Vegan", "Under 30", "Curry"]


def test_url_preview_still_works_when_auto_tagging_fails(client: TestClient, monkeypatch):
    headers = _auth_headers(client, "url-no-tags")
    import app.api.routes.recipes as recipe_routes

    async def fake_preview(_url):
        return {
            "recipe": {"title": "Toast", "ingredients": [], "instructions": "1. Toast."},
            "raw_ingredient_lines": [],
            "image_urls": [],
            "instructions_raw": "1. Toast.",
        }

    def fail(_payload):
        raise TaggingError("model down")

    monkeypatch.setattr(recipe_routes, "extract_recipe_preview_from_url", fake_preview)
    monkeypatch.setattr(recipe_routes, "generate_recipe_tags", fail)

    response = client.get(
        "/api/recipes/import/preview",
        params={"url": "https://example.com/toast"},
        headers=headers,
    )
    assert response.status_code == 200
    assert response.json()["recipe"]["tags"] == []


def test_retag_replaces_tags_for_owner(client: TestClient, monkeypatch):
    headers = _auth_headers(client, "retag-owner")
    created = client.post(
        "/api/recipes",
        json={"title": "Lentil Soup", "ingredients": [{"name": "lentils"}], "tags": ["Old tag"]},
        headers=headers,
    )
    recipe_id = created.json()["id"]
    import app.api.routes.recipes as recipe_routes

    monkeypatch.setattr(recipe_routes, "generate_recipe_tags", lambda _payload: ["Vegetarian", "Soup", "Under 30"])
    response = client.post(f"/api/recipes/{recipe_id}/retag", headers=headers)
    assert response.status_code == 200, response.text
    assert response.json()["tags"] == ["Vegetarian", "Soup", "Under 30"]

    detail = client.get(f"/api/recipes/{recipe_id}").json()
    assert detail["tags"] == ["Vegetarian", "Soup", "Under 30"]


def test_retag_permissions_and_failure_keeps_existing_tags(client: TestClient, monkeypatch):
    owner = _auth_headers(client, "retag-a")
    other = _auth_headers(client, "retag-b")
    created = client.post(
        "/api/recipes",
        json={"title": "Soup", "tags": ["Keep me"]},
        headers=owner,
    )
    recipe_id = created.json()["id"]
    import app.api.routes.recipes as recipe_routes

    assert client.post(f"/api/recipes/{recipe_id}/retag").status_code == 401
    assert client.post(f"/api/recipes/{recipe_id}/retag", headers=other).status_code == 403

    def fail(_payload):
        raise TaggingError("Couldn’t suggest tags. Try again in a moment.")

    monkeypatch.setattr(recipe_routes, "generate_recipe_tags", fail)
    response = client.post(f"/api/recipes/{recipe_id}/retag", headers=owner)
    assert response.status_code == 502
    assert client.get(f"/api/recipes/{recipe_id}").json()["tags"] == ["Keep me"]


def test_retag_reports_not_configured(client: TestClient, monkeypatch):
    headers = _auth_headers(client, "retag-no-key")
    created = client.post("/api/recipes", json={"title": "Soup"}, headers=headers)
    recipe_id = created.json()["id"]
    import app.api.routes.recipes as recipe_routes

    def unavailable(_payload):
        raise TaggingNotConfiguredError("Set OPENAI_API_KEY")

    monkeypatch.setattr(recipe_routes, "generate_recipe_tags", unavailable)
    response = client.post(f"/api/recipes/{recipe_id}/retag", headers=headers)
    assert response.status_code == 503
    assert "OPENAI_API_KEY" in response.json()["detail"]


def test_suggest_tags_for_form_content(client: TestClient, monkeypatch):
    headers = _auth_headers(client, "tag-form")
    import app.api.routes.recipes as recipe_routes

    monkeypatch.setattr(recipe_routes, "generate_recipe_tags", lambda _payload: ["Brunch", "Vegetarian"])
    response = client.post(
        "/api/recipes/suggest-tags",
        json={
            "title": "Avocado Toast",
            "ingredients": [{"name": "sourdough"}, {"name": "avocado"}],
            "instructions": "Mash and toast.",
            "prep_time_minutes": 5,
        },
        headers=headers,
    )
    assert response.status_code == 200, response.text
    assert response.json() == {"tags": ["Brunch", "Vegetarian"]}
    assert client.post("/api/recipes/suggest-tags", json={"title": "Toast"}).status_code == 401


def test_direct_url_import_saves_auto_tags(client: TestClient, monkeypatch):
    headers = _auth_headers(client, "direct-import")
    import app.api.routes.recipes as recipe_routes

    async def fake_extract(_url):
        return RecipeCreate(
            title="Tomato Pasta",
            description="Quick pasta",
            ingredients=[{"name": "pasta"}],
            instructions="1. Cook.",
            source_url="https://example.com/pasta",
        )

    monkeypatch.setattr(recipe_routes, "extract_recipe_from_url", fake_extract)
    monkeypatch.setattr(recipe_routes, "generate_recipe_tags", lambda _payload: ["Italian", "Pasta", "Under 30"])
    response = client.post(
        "/api/recipes/import",
        params={"url": "https://example.com/pasta"},
        headers=headers,
    )
    assert response.status_code == 201, response.text
    assert response.json()["tags"] == ["Italian", "Pasta", "Under 30"]


def test_import_confirm_auto_tags_when_tags_omitted(client: TestClient, monkeypatch):
    headers = _auth_headers(client, "confirm-tagger")
    import app.api.routes.recipes as recipe_routes

    monkeypatch.setattr(recipe_routes, "generate_recipe_tags", lambda _payload: ["Dinner", "One pot"])
    response = client.post(
        "/api/recipes/import/confirm",
        json={
            "recipe": {
                "title": "Stew",
                "ingredients": [{"name": "beans"}],
                "instructions": "Simmer.",
                "source_url": None,
            },
            "is_private": False,
        },
        headers=headers,
    )
    assert response.status_code == 201, response.text
    assert response.json()["tags"] == ["Dinner", "One pot"]
