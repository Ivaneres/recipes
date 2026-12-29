from typing import Any, Dict, List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from starlette.concurrency import run_in_threadpool

from app.api.dependencies import (
    get_current_admin_user,
    get_current_user_optional,
)
from app.database import get_db
from app.models.category import Category, recipe_categories
from app.models.recipe import Recipe
from app.models.user import User, UserRole
from app.schemas.category import (
    AutoAssignResponse,
    AutoAssignSuggestion,
    BulkAssignmentRequest,
    BulkAssignmentResponse,
    CategoryCreate,
    CategoryDetail,
    CategoryRecipeAdd,
    CategoryResponse,
    CategoryUpdate,
)
from app.services import category_service as cats
from app.services.category_assigner import (
    CategoryAssignmentError,
    CategoryAssignmentInputError,
    CategoryAssignmentNotConfiguredError,
    generate_category_suggestions,
)

router = APIRouter(prefix="/categories", tags=["categories"])


def _ordered_categories(db: Session) -> List[Category]:
    return db.query(Category).order_by(Category.position.asc(), Category.id.asc()).all()


def _get_category(db: Session, category_id: int) -> Category:
    category = db.query(Category).filter(Category.id == category_id).first()
    if not category:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Category not found")
    return category


def _get_category_by_slug(db: Session, slug: str) -> Category:
    category = db.query(Category).filter(Category.slug == slug).first()
    if not category:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Category not found")
    return category


def _assignment_payload(recipe: Recipe) -> Dict[str, Any]:
    return {
        "id": recipe.id,
        "title": recipe.title,
        "tags": [tag.tag for tag in recipe.tags],
        "description": recipe.description,
        "ingredients": recipe.ingredients,
        "instructions": recipe.instructions,
        "prep_time_minutes": recipe.prep_time_minutes,
        "cook_time_minutes": recipe.cook_time_minutes,
        "servings": recipe.servings,
        "difficulty": recipe.difficulty,
        "calories": recipe.calories,
    }


@router.get("", response_model=List[CategoryResponse])
def list_categories(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user_optional),
):
    """Public category overview: names, covers and visible recipe counts."""
    result: List[Dict[str, Any]] = []
    for category in _ordered_categories(db):
        visible = cats.visible_recipes_for_category(category, current_user)
        result.append(cats.category_summary(category, visible))
    return result


@router.post("/auto-assign", response_model=AutoAssignResponse)
async def auto_assign_categories(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_admin_user),
):
    """Ask the LLM for a best-category proposal for every unassigned recipe."""
    categories = _ordered_categories(db)
    if not categories:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Create at least one category before running auto-assign.",
        )

    assigned_ids = db.query(recipe_categories.c.recipe_id)
    unassigned = (
        db.query(Recipe)
        .filter(~Recipe.id.in_(assigned_ids))
        .order_by(Recipe.id.asc())
        .all()
    )
    if not unassigned:
        return {
            "suggestions": [],
            "unassigned_count": 0,
            "message": "Every recipe is already in a category.",
        }

    category_options = [{"id": c.id, "name": c.name} for c in categories]
    payloads = [_assignment_payload(recipe) for recipe in unassigned]
    try:
        raw = await run_in_threadpool(generate_category_suggestions, payloads, category_options)
    except CategoryAssignmentInputError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))
    except CategoryAssignmentNotConfiguredError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc))
    except CategoryAssignmentError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc))

    recipe_map = {recipe.id: recipe for recipe in unassigned}
    category_map = {category.id: category for category in categories}
    suggestions: List[AutoAssignSuggestion] = []
    for item in raw:
        recipe = recipe_map.get(item["recipe_id"])
        category = category_map.get(item["category_id"])
        if not recipe or not category:
            continue
        suggestions.append(
            AutoAssignSuggestion(
                recipe_id=recipe.id,
                recipe_title=recipe.title,
                recipe_image=recipe.cover_image,
                category_id=category.id,
                category_name=category.name,
                confidence=item["confidence"],
                reason=item["reason"],
            )
        )
    if not suggestions:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Couldn’t match the model’s suggestions to your categories. Try again.",
        )
    return {
        "suggestions": suggestions,
        "unassigned_count": len(unassigned),
        "message": None,
    }


@router.post("/assignments", response_model=BulkAssignmentResponse)
def apply_assignments(
    body: BulkAssignmentRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_admin_user),
):
    """Apply reviewed auto-assign proposals (or any manual bulk assignment)."""
    if not body.assignments:
        return {"added": 0, "requested": 0}

    category_ids = {item.category_id for item in body.assignments}
    recipe_ids = {item.recipe_id for item in body.assignments}
    categories = {
        c.id: c for c in db.query(Category).filter(Category.id.in_(category_ids)).all()
    }
    recipes = {r.id: r for r in db.query(Recipe).filter(Recipe.id.in_(recipe_ids)).all()}
    missing_categories = category_ids - set(categories)
    missing_recipes = recipe_ids - set(recipes)
    if missing_categories or missing_recipes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="One of the selected recipes or categories no longer exists. Refresh and try again.",
        )

    added = 0
    seen = set()
    for item in body.assignments:
        key = (item.category_id, item.recipe_id)
        if key in seen:
            continue
        seen.add(key)
        category = categories[item.category_id]
        recipe = recipes[item.recipe_id]
        if any(r.id == recipe.id for r in category.recipes):
            continue
        category.recipes.append(recipe)
        cats.sync_cover_after_add(category, recipe)
        added += 1
    db.commit()
    return {"added": added, "requested": len(body.assignments)}


@router.post("", response_model=CategoryDetail, status_code=status.HTTP_201_CREATED)
def create_category(
    body: CategoryCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_admin_user),
):
    try:
        name = cats.clean_category_name(body.name)
    except cats.CategoryValidationError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))
    category = Category(
        name=name,
        slug=cats.unique_category_slug(db, name),
        position=cats.next_category_position(db),
    )
    db.add(category)
    db.commit()
    db.refresh(category)
    return cats.category_detail(db, category, current_user)


@router.get("/{slug}", response_model=CategoryDetail)
def get_category(
    slug: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user_optional),
):
    """Category page with its visible recipes."""
    category = _get_category_by_slug(db, slug)
    return cats.category_detail(db, category, current_user)


@router.put("/{category_id}", response_model=CategoryDetail)
def update_category(
    category_id: int,
    body: CategoryUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_admin_user),
):
    """Rename a category or choose a different cover from its assigned recipes."""
    category = _get_category(db, category_id)
    updates = body.model_dump(exclude_unset=True)

    if "name" in updates:
        try:
            category.name = cats.clean_category_name(updates["name"])
        except cats.CategoryValidationError as exc:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))

    if "cover_recipe_id" in updates:
        cover_id = updates["cover_recipe_id"]
        if cover_id is None:
            category.cover_recipe_id = None
        else:
            recipe = next((r for r in category.recipes if r.id == cover_id), None)
            if recipe is None:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="The cover image must be one of the recipes in this category.",
                )
            category.cover_recipe_id = recipe.id

    db.commit()
    db.refresh(category)
    return cats.category_detail(db, category, current_user)


@router.delete("/{category_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_category(
    category_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_admin_user),
):
    category = _get_category(db, category_id)
    db.delete(category)
    db.commit()
    return None


@router.post("/{category_id}/recipes", response_model=CategoryDetail)
def add_recipe_to_category(
    category_id: int,
    body: CategoryRecipeAdd,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_admin_user),
):
    category = _get_category(db, category_id)
    recipe = db.query(Recipe).filter(Recipe.id == body.recipe_id).first()
    if not recipe:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Recipe not found")
    if not any(r.id == recipe.id for r in category.recipes):
        category.recipes.append(recipe)
        cats.sync_cover_after_add(category, recipe)
        db.commit()
        db.refresh(category)
    return cats.category_detail(db, category, current_user)


@router.delete("/{category_id}/recipes/{recipe_id}", response_model=CategoryDetail)
def remove_recipe_from_category(
    category_id: int,
    recipe_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_admin_user),
):
    category = _get_category(db, category_id)
    recipe = next((r for r in category.recipes if r.id == recipe_id), None)
    if recipe is not None:
        category.recipes.remove(recipe)
        cats.sync_cover_after_remove(category, recipe_id)
        db.commit()
        db.refresh(category)
    return cats.category_detail(db, category, current_user)
