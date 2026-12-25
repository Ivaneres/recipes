"""Shared recipe serialization + aggregate helpers."""
from typing import Dict, Iterable, List, Optional, Set, Tuple

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models.favorite import Favorite
from app.models.rating import Rating
from app.models.recipe import Recipe


def get_rating_stats(db: Session, recipe_ids: Iterable[int]) -> Dict[int, Tuple[float, int]]:
    ids = list(recipe_ids)
    if not ids:
        return {}
    rows = (
        db.query(Rating.recipe_id, func.avg(Rating.rating), func.count(Rating.id))
        .filter(Rating.recipe_id.in_(ids))
        .group_by(Rating.recipe_id)
        .all()
    )
    return {
        recipe_id: (round(float(avg), 2) if avg is not None else None, int(count))
        for recipe_id, avg, count in rows
    }


def get_favorite_ids(
    db: Session, user, recipe_ids: Optional[Iterable[int]] = None
) -> Set[int]:
    if not user:
        return set()
    query = db.query(Favorite.recipe_id).filter(Favorite.user_id == user.id)
    if recipe_ids is not None:
        ids = list(recipe_ids)
        if not ids:
            return set()
        query = query.filter(Favorite.recipe_id.in_(ids))
    return {row[0] for row in query.all()}


def serialize_recipe(
    recipe: Recipe,
    rating_stats: Optional[Tuple[Optional[float], int]] = None,
    is_favorited: bool = False,
) -> dict:
    avg, count = rating_stats or (None, 0)
    return {
        "id": recipe.id,
        "title": recipe.title,
        "cover_image": recipe.cover_image,
        "description": recipe.description,
        "ingredients": recipe.ingredients,
        "instructions": recipe.instructions,
        "prep_time_minutes": recipe.prep_time_minutes,
        "cook_time_minutes": recipe.cook_time_minutes,
        "servings": recipe.servings,
        "difficulty": recipe.difficulty,
        "calories": recipe.calories,
        "source_url": recipe.source_url,
        "is_private": recipe.is_private,
        "created_by": recipe.created_by,
        "author_username": recipe.creator.username if recipe.creator else None,
        "created_at": recipe.created_at,
        "updated_at": recipe.updated_at,
        "tags": [tag.tag for tag in recipe.tags],
        "rating_average": avg,
        "rating_count": count,
        "is_favorited": is_favorited,
    }


def serialize_recipes(db: Session, recipes: List[Recipe], user=None) -> List[dict]:
    ids = [recipe.id for recipe in recipes]
    stats = get_rating_stats(db, ids)
    fav_ids = get_favorite_ids(db, user, ids)
    return [
        serialize_recipe(recipe, stats.get(recipe.id), recipe.id in fav_ids)
        for recipe in recipes
    ]
