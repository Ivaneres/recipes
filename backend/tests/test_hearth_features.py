"""Backend coverage for the metadata, search/filter and favorites features."""
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, inspect, text

from app.migrations import run_startup_migrations


def _headers(client: TestClient, username: str) -> dict:
    client.post(
        "/api/auth/register",
        json={"username": username, "email": f"{username}@example.com", "password": "secret"},
    )
    token = client.post(
        "/api/auth/login", json={"username": username, "password": "secret"}
    ).json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def _create_recipe(client: TestClient, headers: dict, **overrides) -> dict:
    payload = {
        "title": "Miso Salmon Bowls",
        "description": "A quick dinner",
        "ingredients": [{"name": "salmon fillets", "quantity": 2}, {"name": "white miso", "quantity": 2, "unit": "tbsp"}],
        "prep_time_minutes": 10,
        "cook_time_minutes": 15,
        "servings": 2,
        "difficulty": "Easy",
        "calories": 640,
        "tags": ["High protein", "Under 30"],
    }
    payload.update(overrides)
    response = client.post("/api/recipes", json=payload, headers=headers)
    assert response.status_code == 201, response.text
    return response.json()


def test_metadata_and_rating_summary_are_returned(client: TestClient):
    headers = _headers(client, "cook")
    recipe = _create_recipe(client, headers)
    assert recipe["difficulty"] == "Easy"
    assert recipe["calories"] == 640
    assert recipe["rating_average"] is None
    assert recipe["rating_count"] == 0

    rater = _headers(client, "rater")
    rate = client.post("/api/ratings", json={"recipe_id": recipe["id"], "rating": 4}, headers=rater)
    assert rate.status_code == 201, rate.text

    guest_list = client.get("/api/recipes").json()
    assert guest_list[0]["rating_average"] == 4.0
    assert guest_list[0]["rating_count"] == 1
    assert guest_list[0]["is_favorited"] is False

    authed = client.get("/api/recipes", headers=rater).json()
    assert authed[0]["is_favorited"] is False

    detail = client.get(f"/api/recipes/{recipe['id']}", headers=rater).json()
    assert detail["rating_average"] == 4.0
    assert detail["rating_count"] == 1


def test_extended_search_and_filters(client: TestClient):
    headers = _headers(client, "chef")
    _create_recipe(client, headers)
    _create_recipe(
        client,
        headers,
        title="Slow Roast",
        description="Weekend project",
        ingredients=[{"name": "beef shin", "quantity": 1, "unit": "kg"}],
        prep_time_minutes=30,
        cook_time_minutes=120,
        tags=["Baking"],
    )

    by_ingredient = client.get("/api/recipes", params={"search": "miso"}).json()
    assert [r["title"] for r in by_ingredient] == ["Miso Salmon Bowls"]

    by_tag = client.get("/api/recipes", params={"tag": "high protein"}).json()
    assert [r["title"] for r in by_tag] == ["Miso Salmon Bowls"]

    by_time = client.get("/api/recipes", params={"max_total_time": 30}).json()
    assert [r["title"] for r in by_time] == ["Miso Salmon Bowls"]


def test_favorites_require_auth_and_are_idempotent(client: TestClient):
    headers = _headers(client, "saver")
    recipe = _create_recipe(client, headers)
    rid = recipe["id"]

    assert client.get("/api/favorites").status_code == 401
    assert client.post(f"/api/favorites/{rid}").status_code == 401

    first = client.post(f"/api/favorites/{rid}", headers=headers)
    second = client.post(f"/api/favorites/{rid}", headers=headers)
    assert first.status_code == 200 and first.json()["favorited"] is True
    assert second.status_code == 200

    saved = client.get("/api/favorites", headers=headers).json()
    assert [r["id"] for r in saved] == [rid]
    assert saved[0]["is_favorited"] is True

    listed = client.get("/api/recipes", headers=headers, params={"favorites_only": True}).json()
    assert [r["id"] for r in listed] == [rid]

    removed = client.delete(f"/api/favorites/{rid}", headers=headers)
    assert removed.status_code == 200 and removed.json()["favorited"] is False
    assert client.get("/api/favorites", headers=headers).json() == []


def test_private_recipes_cannot_be_favorited_by_others(client: TestClient):
    owner = _headers(client, "owner")
    recipe = _create_recipe(client, owner, title="Private soup", is_private=True)
    other = _headers(client, "other")
    assert client.post(f"/api/favorites/{recipe['id']}", headers=other).status_code == 404


def test_additive_migration_preserves_rows_and_makes_backup(tmp_path):
    db_path = tmp_path / "legacy.db"
    engine = create_engine(f"sqlite:///{db_path}")
    with engine.begin() as conn:
        conn.execute(
            text(
                "CREATE TABLE recipes (id INTEGER PRIMARY KEY, title VARCHAR NOT NULL, "
                "cover_image VARCHAR, description TEXT, ingredients JSON, instructions TEXT, "
                "prep_time_minutes INTEGER, cook_time_minutes INTEGER, servings INTEGER, "
                "source_url VARCHAR, is_private BOOLEAN DEFAULT 0, created_by INTEGER NOT NULL, "
                "created_at DATETIME, updated_at DATETIME)"
            )
        )
        conn.execute(text("INSERT INTO recipes (id, title, created_by) VALUES (1, 'Keep me', 1)"))

    run_startup_migrations(engine)
    run_startup_migrations(engine)  # idempotent

    assert {"difficulty", "calories"}.issubset({c["name"] for c in inspect(engine).get_columns("recipes")})
    with engine.connect() as conn:
        row = conn.execute(text("SELECT title, difficulty, calories FROM recipes WHERE id = 1")).one()
    assert row == ("Keep me", None, None)
    assert list(tmp_path.glob("legacy.backup-*.db")), "expected a pre-migration SQLite snapshot"
