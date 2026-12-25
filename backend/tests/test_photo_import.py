"""Tests for OCR / photo recipe import."""
import io

import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app.services import recipe_photo_import as photo_import
from app.services.recipe_photo_import import (
    BULK_PHOTO_RECIPE_SYSTEM,
    MAX_BULK_PHOTO_FILES,
    MAX_PHOTO_IMPORT_FILES,
    PHOTO_RECIPE_SYSTEM,
    PhotoImportError,
    PhotoImportInputError,
    PhotoImportNotConfiguredError,
    extract_recipe_from_photos,
    extract_recipes_from_photos,
    prepare_vision_jpegs,
)


def _jpeg(size=(64, 48), color=(180, 140, 90)) -> bytes:
    image = Image.new("RGB", size, color)
    buf = io.BytesIO()
    image.save(buf, format="JPEG")
    return buf.getvalue()


def _auth_headers(client: TestClient, username: str = "photo-chef") -> dict:
    client.post(
        "/api/auth/register",
        json={"username": username, "email": f"{username}@example.com", "password": "secret"},
    )
    token = client.post(
        "/api/auth/login", json={"username": username, "password": "secret"}
    ).json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


PHOTO_GUESS = {
    "title": "Lemon Drizzle Loaf",
    "description": "A bright loaf from the back of the recipe card.",
    "ingredients": [
        {"name": "plain flour", "quantity": 225, "unit": "g"},
        {"name": "unsalted butter, softened", "quantity": 225, "unit": "g"},
        {"name": "caster sugar", "quantity": 1.5, "unit": "cup"},
        {"name": "salt to taste", "quantity": None, "unit": None},
    ],
    "instructions": [
        "Heat the oven to 180C and line a loaf tin.",
        "Beat the butter and sugar until pale, then mix in the eggs and flour.",
        "Bake for 45 minutes and drizzle with lemon syrup.",
    ],
    "prep_time_minutes": 15,
    "cook_time_minutes": 45,
    "servings": 10,
    "difficulty": "Easy",
    "calories": 310,
    "tags": ["#baking", "vegetarian", "under 30 minutes", "Baking", "Food"],
}


def test_photo_prompt_is_ocr_and_does_not_invent_recipes():
    prompt = PHOTO_RECIPE_SYSTEM.lower()
    assert "ocr" in prompt
    assert "do not invent" in prompt
    assert "one complete recipe" in prompt
    assert "never make up a recipe" in prompt
    assert "fractions" in prompt
    assert "photo_boxes" in prompt
    assert "0-1000" in prompt
    assert "hero food photo" in prompt
    assert "no food photo" in prompt
    assert "tagging rules" in prompt
    assert "vegetarian" in prompt


def test_prepare_vision_jpegs_respects_exif_orientation():
    image = Image.new("RGB", (40, 20), (180, 140, 90))
    exif = image.getexif()
    exif[274] = 6  # stored landscape, shown portrait
    buf = io.BytesIO()
    image.save(buf, format="JPEG", exif=exif)

    prepared = prepare_vision_jpegs([buf.getvalue()])
    assert len(prepared) == 1
    assert Image.open(io.BytesIO(prepared[0])).size == (20, 40)


def test_prepare_vision_jpegs_validates_uploads():
    with pytest.raises(PhotoImportInputError):
        prepare_vision_jpegs([])
    with pytest.raises(PhotoImportInputError):
        prepare_vision_jpegs([_jpeg()] * (MAX_PHOTO_IMPORT_FILES + 1))
    with pytest.raises(PhotoImportInputError):
        prepare_vision_jpegs([b""])
    with pytest.raises(PhotoImportInputError):
        prepare_vision_jpegs([b"not an image"])


def test_extract_recipe_from_photos_returns_preview_payload():
    seen = {}

    def fake_complete(images):
        seen["count"] = len(images)
        return PHOTO_GUESS

    preview = extract_recipe_from_photos(
        [_jpeg((100, 80)), _jpeg((90, 120))],
        complete=fake_complete,
    )
    assert seen["count"] == 2
    recipe = preview["recipe"]
    assert recipe["title"] == "Lemon Drizzle Loaf"
    assert recipe["description"] == "A bright loaf from the back of the recipe card."
    assert recipe["prep_time_minutes"] == 15
    assert recipe["cook_time_minutes"] == 45
    assert recipe["servings"] == 10
    assert recipe["difficulty"] == "Easy"
    assert recipe["calories"] == 310
    assert recipe["tags"] == ["Baking", "Vegetarian", "Under 30"]
    assert recipe["ingredients"] == [
        {"name": "plain flour", "quantity": 225.0, "unit": "g"},
        {"name": "unsalted butter, softened", "quantity": 225.0, "unit": "g"},
        {"name": "caster sugar", "quantity": 1.5, "unit": "cup"},
        {"name": "salt to taste", "quantity": None, "unit": None},
    ]
    assert preview["raw_ingredient_lines"] == [
        "225 g plain flour",
        "225 g unsalted butter, softened",
        "1.5 cup caster sugar",
        "salt to taste",
    ]
    assert preview["instructions_raw"].startswith("1. Heat the oven")
    assert "\n2. Beat the butter" in preview["instructions_raw"]
    assert preview["image_urls"] == []
    assert preview["cover_crops"] == []


def test_extract_recipe_from_photos_returns_normalized_cover_crops():
    guess = {
        **PHOTO_GUESS,
        "photo_boxes": [
            {"image_index": 1, "left": 100, "top": 200, "right": 900, "bottom": 800},
            {"image_index": 1, "left": 0, "top": 0, "right": 500, "bottom": 500},
            {"image_index": 2, "left": 100, "top": 100, "right": 120, "bottom": 120},
            {"image_index": 4, "left": 0, "top": 0, "right": 1000, "bottom": 1000},
            {"image_index": 2, "left": -50, "top": 50, "right": 1200, "bottom": 1050},
        ],
    }
    preview = extract_recipe_from_photos(
        [_jpeg((100, 80)), _jpeg((90, 120))],
        complete=lambda _images: guess,
    )
    assert preview["cover_crops"] == [
        {"image_index": 0, "left": 0.1, "top": 0.2, "right": 0.9, "bottom": 0.8},
        {"image_index": 1, "left": 0.0, "top": 0.05, "right": 1.0, "bottom": 1.0},
    ]


def test_extract_recipe_from_photos_accepts_legacy_payload_without_photo_boxes():
    legacy = {key: value for key, value in PHOTO_GUESS.items()}
    preview = extract_recipe_from_photos([_jpeg()], complete=lambda _images: legacy)
    assert preview["cover_crops"] == []


def test_extract_recipe_from_photos_cleans_step_numbering_and_invalid_metadata():
    preview = extract_recipe_from_photos(
        [_jpeg()],
        complete=lambda _images: {
            "title": "",
            "ingredients": [{"name": "Eggs", "quantity": 2, "unit": None}],
            "instructions": ["1. Whisk the eggs.", "  ", "2) Cook gently."],
            "difficulty": "Impossible",
            "prep_time_minutes": 0,
        },
    )
    assert preview["recipe"]["title"] == "Imported Recipe"
    assert preview["instructions_raw"] == "1. Whisk the eggs.\n2. Cook gently."
    assert preview["recipe"]["difficulty"] is None
    assert preview["recipe"]["prep_time_minutes"] is None


def test_extract_recipe_from_photos_rejects_empty_result():
    with pytest.raises(PhotoImportError):
        extract_recipe_from_photos(
            [_jpeg()],
            complete=lambda _images: {"title": "", "ingredients": [], "instructions": []},
        )


def test_extract_recipe_from_photos_requires_api_key():
    with pytest.raises(PhotoImportNotConfiguredError):
        extract_recipe_from_photos([_jpeg()], api_key="")


def test_bulk_photo_prompt_explains_splitting_and_grouping():
    prompt = BULK_PHOTO_RECIPE_SYSTEM.lower()
    assert "many different recipes" in prompt
    assert "one entry in `recipes` per distinct recipe" in prompt
    assert "group images/pages that belong to the same recipe" in prompt
    assert "image_indices" in prompt
    assert "same image_index" in prompt
    assert "never invent" in prompt
    assert "tagging rules" in prompt


def test_extract_recipes_from_photos_splits_and_maps_indices():
    recipe_one = {
        **PHOTO_GUESS,
        "title": "Recipe One",
        "image_indices": [1, 2],
        "photo_boxes": [
            {"image_index": 2, "left": 100, "top": 100, "right": 900, "bottom": 900},
            {"image_index": 3, "left": 0, "top": 0, "right": 1000, "bottom": 1000},
        ],
    }
    recipe_two = {
        **PHOTO_GUESS,
        "title": "Recipe Two",
        "image_indices": [2, 3, 99],
        "photo_boxes": [
            {"image_index": 3, "left": 100, "top": 200, "right": 800, "bottom": 800},
            {"image_index": 1, "left": 0, "top": 0, "right": 500, "bottom": 500},
        ],
    }
    duplicate_page_recipe = {
        **PHOTO_GUESS,
        "title": "Recipe One",
        "image_indices": [1, 2],
    }
    empty_recipe = {
        "title": "",
        "ingredients": [],
        "instructions": [],
        "image_indices": [3],
    }

    result = extract_recipes_from_photos(
        [_jpeg((100, 80)), _jpeg((90, 120)), _jpeg((120, 160))],
        complete=lambda _images: {
            "recipes": [recipe_one, recipe_two, duplicate_page_recipe, empty_recipe]
        },
    )
    assert result["image_count"] == 3
    recipes = result["recipes"]
    assert [r["recipe"]["title"] for r in recipes] == ["Recipe One", "Recipe Two", "Recipe One"]
    assert recipes[0]["image_indices"] == [0, 1]
    assert recipes[0]["cover_crops"] == [
        {"image_index": 1, "left": 0.1, "top": 0.1, "right": 0.9, "bottom": 0.9}
    ]
    assert recipes[1]["image_indices"] == [1, 2]
    assert recipes[1]["cover_crops"] == [
        {"image_index": 2, "left": 0.1, "top": 0.2, "right": 0.8, "bottom": 0.8}
    ]
    assert recipes[2]["image_indices"] == [0, 1]


def test_extract_recipes_from_photos_rejects_empty_batch_result():
    with pytest.raises(PhotoImportError):
        extract_recipes_from_photos(
            [_jpeg()],
            complete=lambda _images: {"recipes": []},
        )


def test_bulk_photo_import_route_authenticates_and_returns_recipes(client: TestClient, monkeypatch):
    response = client.post(
        "/api/recipes/import/photos/bulk",
        files=[("files", ("page.jpg", _jpeg(), "image/jpeg"))],
    )
    assert response.status_code == 401

    headers = _auth_headers(client, "bulk-photo-chef")
    import app.api.routes.recipes as recipe_routes

    def fake_extract(images):
        assert len(images) == 2
        return {
            "image_count": 2,
            "recipes": [
                {
                    "recipe": {
                        "title": "Soup",
                        "ingredients": [{"name": "water", "quantity": 1, "unit": "l"}],
                        "instructions": "1. Simmer.",
                        "source_url": None,
                        "tags": ["Soup"],
                    },
                    "raw_ingredient_lines": ["1 l water"],
                    "image_urls": [],
                    "instructions_raw": "1. Simmer.",
                    "cover_crops": [],
                    "image_indices": [0],
                },
                {
                    "recipe": {
                        "title": "Toast",
                        "ingredients": [{"name": "bread", "quantity": 2, "unit": "slices"}],
                        "instructions": "1. Toast.",
                        "source_url": None,
                        "tags": ["Breakfast"],
                    },
                    "raw_ingredient_lines": ["2 slices bread"],
                    "image_urls": [],
                    "instructions_raw": "1. Toast.",
                    "cover_crops": [],
                    "image_indices": [1],
                },
            ],
        }

    monkeypatch.setattr(recipe_routes, "extract_recipes_from_photos", fake_extract)
    response = client.post(
        "/api/recipes/import/photos/bulk",
        files=[
            ("files", ("one.jpg", _jpeg(), "image/jpeg")),
            ("files", ("two.jpg", _jpeg(), "image/jpeg")),
        ],
        headers=headers,
    )
    assert response.status_code == 200, response.text
    data = response.json()
    assert data["image_count"] == 2
    assert [r["recipe"]["title"] for r in data["recipes"]] == ["Soup", "Toast"]
    assert [r["image_indices"] for r in data["recipes"]] == [[0], [1]]


def test_bulk_photo_import_route_rejects_too_many_files(client: TestClient):
    headers = _auth_headers(client, "bulk-too-many")
    files = [
        ("files", (f"page-{i}.jpg", _jpeg((8, 8)), "image/jpeg"))
        for i in range(MAX_BULK_PHOTO_FILES + 1)
    ]
    response = client.post("/api/recipes/import/photos/bulk", files=files, headers=headers)
    assert response.status_code == 400
    assert str(MAX_BULK_PHOTO_FILES) in response.json()["detail"]


def test_photo_import_route_authenticates_and_returns_preview(client: TestClient, monkeypatch):
    response = client.post(
        "/api/recipes/import/photo",
        files=[("files", ("page.jpg", _jpeg(), "image/jpeg"))],
    )
    assert response.status_code == 401

    headers = _auth_headers(client)
    captured = {}

    def fake_extract(images):
        captured["count"] = len(images)
        return {
            "recipe": {
                "title": "Toast",
                "ingredients": [{"name": "bread", "quantity": 2, "unit": "slices"}],
                "instructions": "1. Toast the bread.",
                "source_url": None,
            },
            "raw_ingredient_lines": ["2 slices bread"],
            "image_urls": [],
            "instructions_raw": "1. Toast the bread.",
        }

    import app.api.routes.recipes as recipe_routes

    monkeypatch.setattr(recipe_routes, "extract_recipe_from_photos", fake_extract)
    response = client.post(
        "/api/recipes/import/photo",
        files=[
            ("files", ("front.jpg", _jpeg(), "image/jpeg")),
            ("files", ("back.jpg", _jpeg(), "image/jpeg")),
        ],
        headers=headers,
    )
    assert response.status_code == 200, response.text
    assert captured["count"] == 2
    assert response.json()["recipe"]["title"] == "Toast"
    assert response.json()["raw_ingredient_lines"] == ["2 slices bread"]


def test_photo_import_route_reports_invalid_image(client: TestClient, monkeypatch):
    headers = _auth_headers(client, "bad-photo")
    import app.api.routes.recipes as recipe_routes

    monkeypatch.setattr(recipe_routes, "extract_recipe_from_photos", extract_recipe_from_photos)
    response = client.post(
        "/api/recipes/import/photo",
        files=[("files", ("notes.txt", b"not an image", "text/plain"))],
        headers=headers,
    )
    assert response.status_code == 400
    assert "supported image" in response.json()["detail"]


def test_photo_import_route_reports_missing_api_key(client: TestClient, monkeypatch):
    headers = _auth_headers(client, "no-key")
    import app.api.routes.recipes as recipe_routes

    monkeypatch.setattr(recipe_routes, "extract_recipe_from_photos", extract_recipe_from_photos)
    monkeypatch.setattr(photo_import.settings, "openai_api_key", "")
    response = client.post(
        "/api/recipes/import/photo",
        files=[("files", ("page.jpg", _jpeg(), "image/jpeg"))],
        headers=headers,
    )
    assert response.status_code == 503
    assert "OPENAI_API_KEY" in response.json()["detail"]


def test_import_confirm_accepts_uploaded_photo_cover(client: TestClient, tmp_path, monkeypatch):
    headers = _auth_headers(client, "photo-cover")
    import app.api.routes.recipes as recipe_routes

    monkeypatch.setattr(recipe_routes.settings, "upload_dir", str(tmp_path))

    upload = client.post(
        "/api/recipes/upload-image",
        files={"file": ("scan.jpg", _jpeg(), "image/jpeg")},
        headers=headers,
    )
    assert upload.status_code == 200, upload.text
    cover_path = upload.json()["image_url"]
    assert (tmp_path / cover_path.rsplit("/", 1)[-1]).is_file()

    confirm = client.post(
        "/api/recipes/import/confirm",
        json={
            "recipe": {
                "title": "Toast",
                "ingredients": [{"name": "bread", "quantity": 2, "unit": "slices"}],
                "instructions": "1. Toast the bread.",
                "source_url": None,
            },
            "is_private": False,
            "cover_image_url": cover_path,
        },
        headers=headers,
    )
    assert confirm.status_code == 201, confirm.text
    assert confirm.json()["cover_image"] == cover_path


def test_import_confirm_rejects_traversal_cover_path(client: TestClient):
    headers = _auth_headers(client, "bad-cover")
    response = client.post(
        "/api/recipes/import/confirm",
        json={
            "recipe": {"title": "Toast", "source_url": None},
            "is_private": False,
            "cover_image_url": "/uploads/../recipes.db",
        },
        headers=headers,
    )
    assert response.status_code == 400
