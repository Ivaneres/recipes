"""Admin-managed categories, cover picks, assignments and auto-assign proposals."""
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.database import Base
from app.models.category import Category
from app.models.user import User, UserRole
from app.services.category_assigner import (
    CategoryAssignmentError,
    CategoryAssignmentNotConfiguredError,
)
from app.services.category_service import DEFAULT_CATEGORY_NAMES, seed_default_categories


def _register(client: TestClient, username: str) -> dict:
    client.post(
        "/api/auth/register",
        json={"username": username, "email": f"{username}@example.com", "password": "secret"},
    )
    token = client.post(
        "/api/auth/login", json={"username": username, "password": "secret"}
    ).json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def _admin(db_session, client: TestClient, username: str = "admin") -> dict:
    headers = _register(client, username)
    user = db_session.query(User).filter(User.username == username).first()
    user.role = UserRole.ADMIN
    db_session.commit()
    return headers


def _create_recipe(client: TestClient, headers: dict, title: str, **overrides) -> dict:
    payload = {
        "title": title,
        "description": "A test recipe",
        "ingredients": [{"name": "salt"}],
        "instructions": "1. Cook it.",
        "tags": ["Dinner"],
        "is_private": False,
    }
    payload.update(overrides)
    response = client.post("/api/recipes", json=payload, headers=headers)
    assert response.status_code == 201, response.text
    return response.json()


def _create_category(client: TestClient, headers: dict, name: str) -> dict:
    response = client.post("/api/categories", json={"name": name}, headers=headers)
    assert response.status_code == 201, response.text
    return response.json()


def test_register_payload_cannot_grant_admin(client: TestClient):
    response = client.post(
        "/api/auth/register",
        json={
            "username": "sneaky",
            "email": "sneaky@example.com",
            "password": "secret",
            "role": "admin",
        },
    )
    assert response.status_code == 201
    assert response.json()["role"] == "reader"
    headers = {"Authorization": "Bearer " + client.post(
        "/api/auth/login", json={"username": "sneaky", "password": "secret"}
    ).json()["access_token"]}
    assert client.post("/api/categories", json={"name": "Dinner"}, headers=headers).status_code == 403


def test_default_categories_are_seeded_only_once():
    engine = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False})
    Base.metadata.create_all(bind=engine)
    Session = sessionmaker(bind=engine)
    with engine.begin() as connection:
        assert seed_default_categories(connection) == len(DEFAULT_CATEGORY_NAMES)
    with engine.begin() as connection:
        assert seed_default_categories(connection) == 0
    with Session() as db:
        rows = db.query(Category).order_by(Category.position).all()
        assert [c.name for c in rows] == DEFAULT_CATEGORY_NAMES
        assert [c.slug for c in rows] == [
            "dinner",
            "breakfast-brunch",
            "baking",
            "soups-noodles",
            "salads-sides",
            "snacks-dips",
            "basics-sauces",
        ]


def test_category_crud_is_admin_only(client: TestClient, db_session):
    reader = _register(client, "reader")
    admin = _admin(db_session, client)

    assert client.post("/api/categories", json={"name": "Dinner"}).status_code == 401
    assert client.post("/api/categories", json={"name": "Dinner"}, headers=reader).status_code == 403
    assert client.get("/api/categories").json() == []

    dinner = _create_category(client, admin, "Dinner")
    assert dinner["slug"] == "dinner"
    assert dinner["cover_recipe_id"] is None
    assert dinner["recipes"] == []

    # Duplicate names get a unique slug rather than failing.
    second = _create_category(client, admin, "Dinner")
    assert second["slug"] == "dinner-2"
    assert second["position"] > dinner["position"]

    # Rename keeps the public slug stable; blank names are rejected.
    renamed = client.put(f"/api/categories/{dinner['id']}", json={"name": "  Weeknight dinners  "}, headers=admin)
    assert renamed.status_code == 200
    assert renamed.json()["name"] == "Weeknight dinners"
    assert renamed.json()["slug"] == "dinner"
    assert client.put(f"/api/categories/{dinner['id']}", json={"name": "   "}, headers=admin).status_code == 400
    assert client.put(f"/api/categories/{dinner['id']}", json={"name": "Nope"}, headers=reader).status_code == 403

    assert client.delete(f"/api/categories/{dinner['id']}", headers=reader).status_code == 403
    assert client.delete(f"/api/categories/{dinner['id']}", headers=admin).status_code == 204
    assert client.get("/api/categories/dinner").status_code == 404


def test_assignments_cover_choice_and_visibility(client: TestClient, db_session):
    admin = _admin(db_session, client)
    reader = _register(client, "reader")
    first = _create_recipe(client, admin, "Soup", cover_image="https://example.com/soup.jpg")
    second = _create_recipe(client, admin, "Salad", cover_image="https://example.com/salad.jpg")
    private = _create_recipe(client, reader, "Secret Soup", is_private=True, cover_image="https://example.com/secret.jpg")
    category = _create_category(client, admin, "Dinner")
    cid = category["id"]

    # Assign without an image first, then an image recipe; the first usable image becomes cover.
    no_image = _create_recipe(client, admin, "No photo")
    res = client.post(f"/api/categories/{cid}/recipes", json={"recipe_id": no_image["id"]}, headers=admin)
    assert res.status_code == 200 and res.json()["cover_recipe_id"] is None
    res = client.post(f"/api/categories/{cid}/recipes", json={"recipe_id": first["id"]}, headers=admin)
    assert res.status_code == 200
    assert res.json()["cover_recipe_id"] == first["id"]
    assert res.json()["cover_image"] == "https://example.com/soup.jpg"

    # Adding again is idempotent.
    res = client.post(f"/api/categories/{cid}/recipes", json={"recipe_id": first["id"]}, headers=admin)
    assert res.json()["recipe_count"] == 2
    assert client.post(f"/api/categories/{cid}/recipes", json={"recipe_id": 99999}, headers=admin).status_code == 404
    assert client.post(f"/api/categories/{cid}/recipes", json={"recipe_id": second["id"]}, headers=reader).status_code == 403

    # Cover must be one of the recipes inside the category.
    assert client.put(f"/api/categories/{cid}", json={"cover_recipe_id": second["id"]}, headers=admin).status_code == 400
    client.post(f"/api/categories/{cid}/recipes", json={"recipe_id": second["id"]}, headers=admin)
    switched = client.put(f"/api/categories/{cid}", json={"cover_recipe_id": second["id"]}, headers=admin)
    assert switched.status_code == 200
    assert switched.json()["cover_image"] == "https://example.com/salad.jpg"
    assert client.put(f"/api/categories/{cid}", json={"cover_recipe_id": None}, headers=admin).json()["cover_image"] is None
    client.put(f"/api/categories/{cid}", json={"cover_recipe_id": second["id"]}, headers=admin)

    # Private recipes are hidden from guests/readers in public category pages.
    client.post(f"/api/categories/{cid}/recipes", json={"recipe_id": private["id"]}, headers=admin)
    guest_detail = client.get("/api/categories/dinner").json()
    assert [r["title"] for r in guest_detail["recipes"]] == ["No photo", "Salad", "Soup"]
    assert guest_detail["recipe_count"] == 3
    reader_detail = client.get("/api/categories/dinner", headers=reader).json()
    assert "Secret Soup" in [r["title"] for r in reader_detail["recipes"]]
    admin_detail = client.get("/api/categories/dinner", headers=admin).json()
    assert "Secret Soup" in [r["title"] for r in admin_detail["recipes"]]
    guest_list = client.get("/api/categories").json()
    assert guest_list[0]["recipe_count"] == 3
    admin_list = client.get("/api/categories", headers=admin).json()
    assert admin_list[0]["recipe_count"] == 4

    # Removing the cover recipe falls back to the next recipe with an image.
    removed = client.delete(f"/api/categories/{cid}/recipes/{second['id']}", headers=admin)
    assert removed.status_code == 200
    assert removed.json()["cover_recipe_id"] == first["id"]

    # Removing all remaining image recipes clears the cover.
    client.delete(f"/api/categories/{cid}/recipes/{first['id']}", headers=admin)
    after = client.delete(f"/api/categories/{cid}/recipes/{private['id']}", headers=admin).json()
    assert after["cover_recipe_id"] is None
    assert after["cover_image"] is None


def test_deleting_a_recipe_cleans_up_categories(client: TestClient, db_session):
    admin = _admin(db_session, client)
    one = _create_recipe(client, admin, "One", cover_image="https://example.com/1.jpg")
    two = _create_recipe(client, admin, "Two", cover_image="https://example.com/2.jpg")
    category = _create_category(client, admin, "Baking")
    client.post(f"/api/categories/{category['id']}/recipes", json={"recipe_id": one["id"]}, headers=admin)
    client.post(f"/api/categories/{category['id']}/recipes", json={"recipe_id": two["id"]}, headers=admin)

    assert client.delete(f"/api/recipes/{one['id']}", headers=admin).status_code == 204
    detail = client.get("/api/categories/baking", headers=admin).json()
    assert [r["id"] for r in detail["recipes"]] == [two["id"]]
    assert detail["cover_recipe_id"] == two["id"]


def test_bulk_assignments_and_admin_recipe_visibility(client: TestClient, db_session):
    admin = _admin(db_session, client)
    reader = _register(client, "reader")
    public = _create_recipe(client, admin, "Public")
    private = _create_recipe(client, reader, "Readers private", is_private=True)
    dinner = _create_category(client, admin, "Dinner")
    baking = _create_category(client, admin, "Baking")

    reader_titles = {r["title"] for r in client.get("/api/recipes", headers=reader).json()}
    assert reader_titles == {"Public", "Readers private"}
    assert [r["title"] for r in client.get("/api/recipes").json()] == ["Public"]
    assert {r["title"] for r in client.get("/api/recipes", headers=admin).json()} == {"Public", "Readers private"}
    assert client.get(f"/api/recipes/{private['id']}", headers=admin).status_code == 200
    assert client.get(f"/api/recipes/{private['id']}").status_code == 404

    payload = {"assignments": [
        {"recipe_id": public["id"], "category_id": dinner["id"]},
        {"recipe_id": private["id"], "category_id": dinner["id"]},
        {"recipe_id": public["id"], "category_id": dinner["id"]},
        {"recipe_id": private["id"], "category_id": baking["id"]},
    ]}
    assert client.post("/api/categories/assignments", json=payload, headers=reader).status_code == 403
    res = client.post("/api/categories/assignments", json=payload, headers=admin)
    assert res.status_code == 200
    assert res.json() == {"added": 3, "requested": 4}
    # Running it again is idempotent.
    assert client.post("/api/categories/assignments", json=payload, headers=admin).json()["added"] == 0
    bad = {"assignments": [{"recipe_id": 99999, "category_id": dinner["id"]}]}
    assert client.post("/api/categories/assignments", json=bad, headers=admin).status_code == 400
    assert client.post("/api/categories/assignments", json={"assignments": []}, headers=admin).json()["added"] == 0


def test_auto_assign_suggestions_review_and_apply(client: TestClient, db_session, monkeypatch):
    import app.api.routes.categories as category_routes

    admin = _admin(db_session, client)
    reader = _register(client, "reader")
    assert client.post("/api/categories/auto-assign", headers=reader).status_code == 403
    assert client.post("/api/categories/auto-assign").status_code == 401
    assert client.post("/api/categories/auto-assign", headers=admin).status_code == 400  # no categories yet

    dinner = _create_category(client, admin, "Dinner")
    baking = _create_category(client, admin, "Baking")
    assigned = _create_recipe(client, admin, "Already placed", cover_image="https://example.com/a.jpg")
    client.post(f"/api/categories/{dinner['id']}/recipes", json={"recipe_id": assigned["id"]}, headers=admin)
    soup = _create_recipe(client, admin, "Lentil Soup", cover_image="https://example.com/soup.jpg")
    cake = _create_recipe(client, admin, "Lemon Cake")

    seen = {}

    def fake_suggestions(recipes, categories):
        seen["recipe_ids"] = [r["id"] for r in recipes]
        seen["category_ids"] = [c["id"] for c in categories]
        return [
            {"recipe_id": soup["id"], "category_id": dinner["id"], "confidence": 0.91, "reason": "A hearty main."},
            {"recipe_id": cake["id"], "category_id": baking["id"], "confidence": 0.88, "reason": "A baked sweet."},
        ]

    monkeypatch.setattr(category_routes, "generate_category_suggestions", fake_suggestions)
    res = client.post("/api/categories/auto-assign", headers=admin)
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["unassigned_count"] == 2
    assert seen["recipe_ids"] == [soup["id"], cake["id"]]
    assert seen["category_ids"] == [dinner["id"], baking["id"]]
    assert [(s["recipe_title"], s["category_name"], s["recipe_image"]) for s in body["suggestions"]] == [
        ("Lentil Soup", "Dinner", "https://example.com/soup.jpg"),
        ("Lemon Cake", "Baking", None),
    ]
    assert body["suggestions"][0]["confidence"] == 0.91
    assert body["suggestions"][0]["reason"] == "A hearty main."

    # Admin changes one suggestion in review, then applies the selection.
    apply = client.post(
        "/api/categories/assignments",
        json={"assignments": [
            {"recipe_id": soup["id"], "category_id": baking["id"]},
            {"recipe_id": cake["id"], "category_id": baking["id"]},
        ]},
        headers=admin,
    )
    assert apply.status_code == 200 and apply.json()["added"] == 2
    baking_detail = client.get("/api/categories/baking", headers=admin).json()
    assert [r["title"] for r in baking_detail["recipes"]] == ["Lemon Cake", "Lentil Soup"]

    # Once everyone is assigned, auto-assign does not call the LLM.
    called = {"count": 0}

    def should_not_run(_recipes, _categories):
        called["count"] += 1
        return []

    monkeypatch.setattr(category_routes, "generate_category_suggestions", should_not_run)
    res = client.post("/api/categories/auto-assign", headers=admin)
    assert res.status_code == 200
    assert res.json()["suggestions"] == []
    assert res.json()["unassigned_count"] == 0
    assert "already" in res.json()["message"].lower()
    assert called["count"] == 0


def test_auto_assign_reports_not_configured_and_model_errors(client: TestClient, db_session, monkeypatch):
    import app.api.routes.categories as category_routes

    admin = _admin(db_session, client)
    _create_category(client, admin, "Dinner")
    _create_recipe(client, admin, "Soup")

    def unavailable(_recipes, _categories):
        raise CategoryAssignmentNotConfiguredError("Set OPENAI_API_KEY")

    monkeypatch.setattr(category_routes, "generate_category_suggestions", unavailable)
    res = client.post("/api/categories/auto-assign", headers=admin)
    assert res.status_code == 503
    assert "OPENAI_API_KEY" in res.json()["detail"]

    def broken(_recipes, _categories):
        raise CategoryAssignmentError("model down")

    monkeypatch.setattr(category_routes, "generate_category_suggestions", broken)
    res = client.post("/api/categories/auto-assign", headers=admin)
    assert res.status_code == 502
    assert "model down" in res.json()["detail"]
