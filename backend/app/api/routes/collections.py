from typing import Dict, List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, or_
from sqlalchemy.orm import Session, joinedload

from app.api.dependencies import get_current_user
from app.database import get_db
from app.models.collection import Collection, CollectionRecipe
from app.models.recipe import Recipe
from app.models.user import User
from app.schemas.collection import (
    CollectionCreate,
    CollectionRecipeOrder,
    CollectionResponse,
    CollectionUpdate,
)
from app.services.recipe_service import serialize_recipes

router = APIRouter(prefix="/collections", tags=["collections"])


def _get_visible_recipe(db: Session, recipe_id: int, user: User) -> Recipe:
    recipe = (
        db.query(Recipe)
        .filter(Recipe.id == recipe_id)
        .filter(or_(Recipe.is_private == False, Recipe.created_by == user.id))  # noqa: E712
        .first()
    )
    if not recipe:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Recipe not found")
    return recipe


def _get_collection(db: Session, collection_id: int, user: User) -> Collection:
    collection = (
        db.query(Collection)
        .options(joinedload(Collection.recipes).joinedload(CollectionRecipe.recipe))
        .filter(Collection.id == collection_id, Collection.user_id == user.id)
        .first()
    )
    if not collection:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Collection not found")
    return collection


def _clean_name(db: Session, name: str, user: User, exclude_id: int | None = None) -> str:
    cleaned = (name or "").strip()
    if not cleaned:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="Give your collection a name."
        )
    if len(cleaned) > 60:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Collection names can be up to 60 characters.",
        )
    query = db.query(Collection).filter(
        Collection.user_id == user.id,
        func.lower(Collection.name) == cleaned.lower(),
    )
    if exclude_id is not None:
        query = query.filter(Collection.id != exclude_id)
    if query.first():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="You already have a collection with that name.",
        )
    return cleaned


def _clean_note(note: str | None) -> str:
    cleaned = (note or "").strip()
    if len(cleaned) > 140:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Notes can be up to 140 characters.",
        )
    return cleaned


def _serialize_collection(db: Session, collection: Collection, user: User) -> Dict:
    links = sorted(collection.recipes, key=lambda link: (link.position, link.id))
    recipes = [
        link.recipe
        for link in links
        if link.recipe is not None
        and (not link.recipe.is_private or link.recipe.created_by == user.id)
    ]
    return {
        "id": collection.id,
        "name": collection.name,
        "note": collection.note or "",
        "user_id": collection.user_id,
        "created_at": collection.created_at,
        "updated_at": collection.updated_at,
        "recipes": serialize_recipes(db, recipes, user),
    }


@router.get("", response_model=List[CollectionResponse])
def list_collections(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Return the signed-in user's collections, newest first."""
    collections = (
        db.query(Collection)
        .options(joinedload(Collection.recipes).joinedload(CollectionRecipe.recipe))
        .filter(Collection.user_id == current_user.id)
        .order_by(Collection.created_at.desc(), Collection.id.desc())
        .all()
    )
    return [_serialize_collection(db, collection, current_user) for collection in collections]


@router.post("", response_model=CollectionResponse, status_code=status.HTTP_201_CREATED)
def create_collection(
    payload: CollectionCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    collection = Collection(
        name=_clean_name(db, payload.name, current_user),
        note=_clean_note(payload.note),
        user_id=current_user.id,
    )
    db.add(collection)
    db.commit()
    db.refresh(collection)
    return _serialize_collection(db, collection, current_user)


@router.get("/{collection_id}", response_model=CollectionResponse)
def get_collection(
    collection_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    collection = _get_collection(db, collection_id, current_user)
    return _serialize_collection(db, collection, current_user)


@router.put("/{collection_id}", response_model=CollectionResponse)
def update_collection(
    collection_id: int,
    payload: CollectionUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    collection = _get_collection(db, collection_id, current_user)
    data = payload.model_dump(exclude_unset=True)
    if "name" in data and data["name"] is not None:
        collection.name = _clean_name(db, data["name"], current_user, exclude_id=collection_id)
    if "note" in data and data["note"] is not None:
        collection.note = _clean_note(data["note"])
    db.commit()
    db.refresh(collection)
    return _serialize_collection(db, collection, current_user)


@router.delete("/{collection_id}", status_code=status.HTTP_200_OK)
def delete_collection(
    collection_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Delete a collection. The recipes themselves stay in the library."""
    collection = _get_collection(db, collection_id, current_user)
    db.delete(collection)
    db.commit()
    return {"id": collection_id, "deleted": True}


@router.post("/{collection_id}/recipes/{recipe_id}", response_model=CollectionResponse)
def add_recipe_to_collection(
    collection_id: int,
    recipe_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Add a recipe to a collection (idempotent). Appends to the end."""
    collection = _get_collection(db, collection_id, current_user)
    _get_visible_recipe(db, recipe_id, current_user)
    existing = next((link for link in collection.recipes if link.recipe_id == recipe_id), None)
    if existing is None:
        max_position = max((link.position for link in collection.recipes), default=-1)
        db.add(
            CollectionRecipe(
                collection_id=collection.id,
                recipe_id=recipe_id,
                position=max_position + 1,
            )
        )
        db.commit()
        collection = _get_collection(db, collection_id, current_user)
    return _serialize_collection(db, collection, current_user)


@router.delete("/{collection_id}/recipes/{recipe_id}", response_model=CollectionResponse)
def remove_recipe_from_collection(
    collection_id: int,
    recipe_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Remove a recipe from a collection (idempotent). The recipe itself stays."""
    collection = _get_collection(db, collection_id, current_user)
    link = next((link for link in collection.recipes if link.recipe_id == recipe_id), None)
    if link is not None:
        db.delete(link)
        db.commit()
        collection = _get_collection(db, collection_id, current_user)
    return _serialize_collection(db, collection, current_user)


@router.put("/{collection_id}/recipes", response_model=CollectionResponse)
def reorder_collection_recipes(
    collection_id: int,
    payload: CollectionRecipeOrder,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Persist the full ordered recipe list for a collection."""
    collection = _get_collection(db, collection_id, current_user)
    requested = payload.recipe_ids
    if len(requested) != len(set(requested)):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="Recipe list contains duplicates."
        )
    existing_ids = {link.recipe_id for link in collection.recipes}
    if set(requested) != existing_ids:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Recipe list must match the collection's recipes.",
        )
    positions = {recipe_id: index for index, recipe_id in enumerate(requested)}
    for link in collection.recipes:
        link.position = positions[link.recipe_id]
    db.commit()
    collection = _get_collection(db, collection_id, current_user)
    return _serialize_collection(db, collection, current_user)
