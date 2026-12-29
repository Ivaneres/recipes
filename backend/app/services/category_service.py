"""Category serialization, cover-image and default-category helpers."""

import re
import unicodedata
from datetime import datetime
from typing import Any, Dict, Iterable, List, Optional

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.category import Category
from app.models.recipe import Recipe
from app.models.user import User, UserRole
from app.services.recipe_service import serialize_recipes

# Default categories for the current production library (scraped December 2026).
# They are inserted once, when the categories table is first created. After that
# admins own the list completely: deleting every category will not re-seed them.
DEFAULT_CATEGORY_NAMES = [
    "Dinner",
    "Breakfast & Brunch",
    "Baking",
    "Soups & Noodles",
    "Salads & Sides",
    "Snacks & Dips",
    "Basics & Sauces",
]

# Suggested fit for the 34 recipes that were live at the time of the scrape:
# Dinner: Persian chicken & saffron rice, Italian sausage pasta, Hainanese chicken rice,
#   smoked salmon gratin, chicken & chickpea curry, chicken curry, za'atar chicken,
#   pad kra pao, Turkish fish sandwich, ayam percik, General Tso's chicken, clay pot
#   chicken, lemongrass chicken, spice-rubbed beef wing.
# Breakfast & Brunch: salsa verde baked eggs, lemony smoked herring cups, Dutch baby.
# Baking: kouign amann, baguette, chocolate brownies, Basque cheesecake, oatmeal bars,
#   seri muka, mincemeat pie.
# Soups & Noodles: pho ga, tomato & egg noodle soup, bak chor mee.
# Salads & Sides: Vietnamese chicken salad, sprout & pomegranate salad, Christmas veg.
# Snacks & Dips: baba ganoush, mango lassi.
# Basics & Sauces: basic ramen broth, Malaysian candlenut curry paste.


class CategoryValidationError(ValueError):
    """A category request was invalid; the message is safe to return to the admin."""


def slugify_category_name(name: str) -> str:
    normalized = unicodedata.normalize("NFKD", name or "").encode("ascii", "ignore").decode("ascii")
    slug = re.sub(r"[^a-z0-9]+", "-", normalized.lower()).strip("-")
    return slug or "category"


def unique_category_slug(db: Session, name: str, exclude_id: Optional[int] = None) -> str:
    base = slugify_category_name(name)
    slug = base
    suffix = 2
    while True:
        query = db.query(Category).filter(Category.slug == slug)
        if exclude_id is not None:
            query = query.filter(Category.id != exclude_id)
        if query.first() is None:
            return slug
        slug = f"{base}-{suffix}"
        suffix += 1


def clean_category_name(name: Any) -> str:
    cleaned = re.sub(r"\s+", " ", str(name or "").strip())
    if not cleaned:
        raise CategoryValidationError("Give the category a name.")
    if len(cleaned) > 80:
        raise CategoryValidationError("Keep category names under 80 characters.")
    return cleaned


def visible_recipes_for_category(category: Category, current_user: Optional[User]) -> List[Recipe]:
    """Recipes in a category that this viewer may see. Admins see everything for management."""
    recipes = sorted(category.recipes, key=lambda r: ((r.title or "").lower(), r.id))
    if current_user is not None and current_user.role == UserRole.ADMIN:
        return recipes
    if current_user is not None:
        return [r for r in recipes if not r.is_private or r.created_by == current_user.id]
    return [r for r in recipes if not r.is_private]


def category_summary(category: Category, recipes: Iterable[Recipe]) -> Dict[str, Any]:
    visible = list(recipes)
    cover = next((r for r in visible if r.id == category.cover_recipe_id), None)
    return {
        "id": category.id,
        "name": category.name,
        "slug": category.slug,
        "cover_recipe_id": cover.id if cover else None,
        "cover_image": cover.cover_image if cover else None,
        "position": category.position,
        "recipe_count": len(visible),
    }


def category_detail(db: Session, category: Category, current_user: Optional[User]) -> Dict[str, Any]:
    visible = visible_recipes_for_category(category, current_user)
    return {
        **category_summary(category, visible),
        "recipes": serialize_recipes(db, visible, current_user),
    }


def fallback_cover_id(recipes: Iterable[Recipe], exclude_recipe_id: Optional[int] = None) -> Optional[int]:
    for recipe in recipes:
        if recipe.id == exclude_recipe_id:
            continue
        if recipe.cover_image:
            return recipe.id
    return None


def sync_cover_after_add(category: Category, recipe: Recipe) -> None:
    """Choose the first usable image as a convenience cover when none is set yet."""
    if category.cover_recipe_id is None and recipe.cover_image:
        category.cover_recipe_id = recipe.id


def sync_cover_after_remove(category: Category, recipe_id: int) -> None:
    still_assigned = any(r.id == category.cover_recipe_id for r in category.recipes)
    if category.cover_recipe_id == recipe_id or not still_assigned:
        category.cover_recipe_id = fallback_cover_id(category.recipes)


def detach_recipe_from_categories(db: Session, recipe: Recipe) -> None:
    """Clean up memberships and covers before a recipe is deleted."""
    for category in list(recipe.categories):
        remaining = [r for r in category.recipes if r.id != recipe.id]
        if category.cover_recipe_id == recipe.id:
            category.cover_recipe_id = fallback_cover_id(remaining)
        if recipe in category.recipes:
            category.recipes.remove(recipe)
    db.flush()


def next_category_position(db: Session) -> int:
    highest = db.query(func.max(Category.position)).scalar()
    return 0 if highest is None else int(highest) + 1


def seed_default_categories(connection) -> int:
    """Insert default category names once, for a freshly created categories table."""
    table = Category.__table__
    exists = connection.execute(select(table.c.id).limit(1)).first()
    if exists is not None:
        return 0
    now = datetime.utcnow()
    for position, name in enumerate(DEFAULT_CATEGORY_NAMES):
        connection.execute(
            table.insert().values(
                name=name,
                slug=slugify_category_name(name),
                position=position,
                created_at=now,
                updated_at=now,
            )
        )
    return len(DEFAULT_CATEGORY_NAMES)
