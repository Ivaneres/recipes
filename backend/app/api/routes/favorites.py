from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.database import get_db
from app.api.dependencies import get_current_user
from app.models.favorite import Favorite
from app.models.recipe import Recipe
from app.models.user import User
from app.schemas.recipe import RecipeResponse
from app.services.recipe_service import serialize_recipes

router = APIRouter(prefix="/favorites", tags=["favorites"])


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


@router.get("", response_model=List[RecipeResponse])
def get_favorites(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Return the signed-in user's saved recipes, newest saved first."""
    rows = (
        db.query(Recipe)
        .join(Favorite, Favorite.recipe_id == Recipe.id)
        .filter(Favorite.user_id == current_user.id)
        .filter(or_(Recipe.is_private == False, Recipe.created_by == current_user.id))  # noqa: E712
        .order_by(Favorite.created_at.desc(), Favorite.id.desc())
        .all()
    )
    return serialize_recipes(db, rows, current_user)


@router.post("/{recipe_id}", status_code=status.HTTP_200_OK)
def add_favorite(
    recipe_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Save a recipe (idempotent)."""
    _get_visible_recipe(db, recipe_id, current_user)
    existing = (
        db.query(Favorite)
        .filter(Favorite.user_id == current_user.id, Favorite.recipe_id == recipe_id)
        .first()
    )
    if not existing:
        db.add(Favorite(user_id=current_user.id, recipe_id=recipe_id))
        db.commit()
    return {"recipe_id": recipe_id, "favorited": True}


@router.delete("/{recipe_id}", status_code=status.HTTP_200_OK)
def remove_favorite(
    recipe_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Remove a saved recipe (idempotent)."""
    db.query(Favorite).filter(
        Favorite.user_id == current_user.id, Favorite.recipe_id == recipe_id
    ).delete()
    db.commit()
    return {"recipe_id": recipe_id, "favorited": False}
