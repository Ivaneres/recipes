"""Backend coverage for recipe collections (user-owned ordered recipe groups)."""
from fastapi.testclient import TestClient


def _headers(client: TestClient, username: str) -> dict:
    client.post(
        "/api/auth/register",
        json={"username": username, "email": f"{username}@example.com", "password": "secret"},
    )
    token = client.post(
        "/api/auth/login", json={"username": username, "password": "secret"}
    ).json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def _create_recipe(client: TestClient, headers: dict, title: str = "Miso Salmon Bowls", **overrides) -> dict:
    payload = {
        "title": title,
        "description": "A quick dinner",
        "ingredients": [{"name": "salmon fillets", "quantity": 2}],
        "prep_time_minutes": 10,
        "cook_time_minutes": 15,
        "servings": 2,
        "difficulty": "Easy",
        "calories": 640,
        "tags": ["High protein"],
    }
    payload.update(overrides)
    response = client.post("/api/recipes", json=payload, headers=headers)
    assert response.status_code == 201, response.text
    return response.json()


def _create_collection(client: TestClient, headers: dict, name: str = "Christmas dinner ideas", note: str = "") -> dict:
    response = client.post("/api/collections", json={"name": name, "note": note}, headers=headers)
    assert response.status_code == 201, response.text
    return response.json()


def test_collections_require_auth(client: TestClient):
    assert client.get("/api/collections").status_code == 401
    assert client.post("/api/collections", json={"name": "Mine"}).status_code == 401


def test_collection_crud_and_duplicate_name_guard(client: TestClient):
    headers = _headers(client, "collector")

    created = _create_collection(client, headers, "  Christmas dinner ideas  ", "  The shortlist  ")
    assert created["name"] == "Christmas dinner ideas"
    assert created["note"] == "The shortlist"
    assert created["recipes"] == []

    duplicate = client.post(
        "/api/collections",
        json={"name": "christmas dinner ideas"},
        headers=headers,
    )
    assert duplicate.status_code == 409
    assert "already have a collection" in duplicate.json()["detail"]

    mini = client.post(
        "/api/collections",
        json={"name": "Challenging bakes", "note": "Weekend projects"},
        headers=headers,
    )
    assert mini.status_code == 201
    listed = client.get("/api/collections", headers=headers).json()
    assert {c["name"] for c in listed} == {"Christmas dinner ideas", "Challenging bakes"}

    updated = client.put(
        f"/api/collections/{created['id']}",
        json={"name": "Xmas dinner", "note": "Updated note"},
        headers=headers,
    )
    assert updated.status_code == 200
    assert updated.json()["name"] == "Xmas dinner"
    assert updated.json()["note"] == "Updated note"

    # Renaming to another collection's name is blocked.
    clash = client.put(
        f"/api/collections/{created['id']}",
        json={"name": "Challenging bakes"},
        headers=headers,
    )
    assert clash.status_code == 409

    # Renaming to its own name (case-insensitive) is fine.
    same = client.put(
        f"/api/collections/{created['id']}",
        json={"name": "xmas DINNER"},
        headers=headers,
    )
    assert same.status_code == 200

    empty = client.put(f"/api/collections/{created['id']}", json={"name": "   "}, headers=headers)
    assert empty.status_code in (400, 422)

    deleted = client.delete(f"/api/collections/{created['id']}", headers=headers)
    assert deleted.status_code == 200
    assert client.get(f"/api/collections/{created['id']}", headers=headers).status_code == 404


def test_collections_are_private_to_their_owner(client: TestClient):
    owner = _headers(client, "owner")
    other = _headers(client, "other")
    collection = _create_collection(client, owner, "Owner list")

    assert client.get(f"/api/collections/{collection['id']}", headers=other).status_code == 404
    assert client.put(f"/api/collections/{collection['id']}", json={"name": "Hijack"}, headers=other).status_code == 404
    assert client.delete(f"/api/collections/{collection['id']}", headers=other).status_code == 404
    assert client.get("/api/collections", headers=other).json() == []


def test_add_remove_and_order_recipes(client: TestClient):
    headers = _headers(client, "cook")
    first = _create_recipe(client, headers, "Miso Salmon")
    second = _create_recipe(client, headers, "Harissa Beans")
    third = _create_recipe(client, headers, "Brownies")
    collection = _create_collection(client, headers, "Easy workweek dinners")

    clone = client.post(
        f"/api/collections/{collection['id']}/recipes/{first['id']}", headers=headers
    )
    assert clone.status_code == 200
    assert [r["id"] for r in clone.json()["recipes"]] == [first["id"]]

    # Adding the same recipe again is idempotent and does not duplicate it.
    again = client.post(
        f"/api/collections/{collection['id']}/recipes/{first['id']}", headers=headers
    )
    assert again.status_code == 200
    assert [r["id"] for r in again.json()["recipes"]] == [first["id"]]

    client.post(f"/api/collections/{collection['id']}/recipes/{second['id']}", headers=headers)
    client.post(f"/api/collections/{collection['id']}/recipes/{third['id']}", headers=headers)
    detail = client.get(f"/api/collections/{collection['id']}", headers=headers).json()
    assert [r["id"] for r in detail["recipes"]] == [first["id"], second["id"], third["id"]]

    reordered = client.put(
        f"/api/collections/{collection['id']}/recipes",
        json={"recipe_ids": [third["id"], first["id"], second["id"]]},
        headers=headers,
    )
    assert reordered.status_code == 200, reordered.text
    assert [r["id"] for r in reordered.json()["recipes"]] == [third["id"], first["id"], second["id"]]

    # Reorder requires the exact current set, without duplicates or missing ids.
    bad = client.put(
        f"/api/collections/{collection['id']}/recipes",
        json={"recipe_ids": [first["id"], second["id"]]},
        headers=headers,
    )
    assert bad.status_code == 400
    dup = client.put(
        f"/api/collections/{collection['id']}/recipes",
        json={"recipe_ids": [first["id"], first["id"], second["id"], third["id"]]},
        headers=headers,
    )
    assert dup.status_code == 400

    # A recipe can live in several collections.
    bakes = _create_collection(client, headers, "Challenging bakes")
    client.post(f"/api/collections/{bakes['id']}/recipes/{third['id']}", headers=headers)
    client.post(f"/api/collections/{bakes['id']}/recipes/{first['id']}", headers=headers)
    assert [
        r["id"]
        for r in client.get(f"/api/collections/{bakes['id']}", headers=headers).json()["recipes"]
    ] == [third["id"], first["id"]]

    removed = client.delete(
        f"/api/collections/{collection['id']}/recipes/{first['id']}", headers=headers
    )
    assert removed.status_code == 200
    assert [r["id"] for r in removed.json()["recipes"]] == [third["id"], second["id"]]

    # Removing again is harmless and the recipe itself still exists.
    assert (
        client.delete(
            f"/api/collections/{collection['id']}/recipes/{first['id']}", headers=headers
        ).status_code
        == 200
    )
    assert client.get(f"/api/recipes/{first['id']}", headers=headers).status_code == 200

    # New additions append after existing recipes.
    client.post(f"/api/collections/{collection['id']}/recipes/{first['id']}", headers=headers)
    assert [
        r["id"]
        for r in client.get(f"/api/collections/{collection['id']}", headers=headers).json()["recipes"]
    ] == [third["id"], second["id"], first["id"]]


def test_deleting_collection_or_recipe_keeps_the_other_side(client: TestClient):
    headers = _headers(client, "owner")
    soup = _create_recipe(client, headers, "Soup")
    stew = _create_recipe(client, headers, "Stew")
    collection = _create_collection(client, headers, "Comfort")
    for recipe in (soup, stew):
        client.post(f"/api/collections/{collection['id']}/recipes/{recipe['id']}", headers=headers)

    # Deleting a collection leaves its recipes alone.
    assert client.delete(f"/api/collections/{collection['id']}", headers=headers).status_code == 200
    assert client.get(f"/api/recipes/{soup['id']}", headers=headers).status_code == 200
    assert client.get(f"/api/recipes/{stew['id']}", headers=headers).status_code == 200

    # Deleting a recipe removes it from collections without deleting the collection.
    second = _create_collection(client, headers, "Dinners")
    client.post(f"/api/collections/{second['id']}/recipes/{soup['id']}", headers=headers)
    client.post(f"/api/collections/{second['id']}/recipes/{stew['id']}", headers=headers)
    assert client.delete(f"/api/recipes/{soup['id']}", headers=headers).status_code == 204
    remaining = client.get(f"/api/collections/{second['id']}", headers=headers).json()
    assert remaining["name"] == "Dinners"
    assert [r["id"] for r in remaining["recipes"]] == [stew["id"]]


def test_private_recipes_cannot_be_added_by_others(client: TestClient):
    owner = _headers(client, "recipe_owner")
    other = _headers(client, "collection_owner")
    secret = _create_recipe(client, owner, "Secret cake", is_private=True)
    mine = _create_collection(client, other, "Mine")

    response = client.post(
        f"/api/collections/{mine['id']}/recipes/{secret['id']}", headers=other
    )
    assert response.status_code == 404
