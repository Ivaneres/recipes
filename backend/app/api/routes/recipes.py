import logging
import re
from pathlib import Path
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, status, UploadFile, File, Query
from sqlalchemy.orm import Session, joinedload
from sqlalchemy import or_, func, cast, String
from starlette.concurrency import run_in_threadpool
from app.config import settings
from app.database import get_db
from app.api.dependencies import get_current_user, get_current_admin_user, get_current_user_optional
from app.models.user import User, UserRole
from app.models.recipe import Recipe, RecipeTag
from app.models.favorite import Favorite
from app.schemas.recipe import (
    RecipeCreate,
    RecipeUpdate,
    RecipeResponse,
    ParseIngredientsRequest,
    ImportConfirmRequest,
    Ingredient,
    SourceImagesResponse,
    ReimportImageRequest,
    TagSuggestionRequest,
    TagSuggestionResponse,
)
from app.services.image_service import save_uploaded_image, save_image_from_url
from app.services.recipe_service import serialize_recipe, serialize_recipes, get_rating_stats, get_favorite_ids
from app.services.category_service import detach_recipe_from_categories
from app.services.recipe_extractor import (
    extract_recipe_from_url,
    extract_recipe_preview_from_url,
    parse_ingredient_lines,
    PageFetchError,
)
from app.services.recipe_photo_import import (
    MAX_BULK_PHOTO_FILES,
    MAX_BULK_PHOTO_TOTAL_BYTES,
    MAX_PHOTO_BYTES,
    MAX_PHOTO_IMPORT_FILES,
    PhotoImportError,
    PhotoImportInputError,
    PhotoImportNotConfiguredError,
    extract_recipe_from_photos,
    extract_recipes_from_photos,
)
from app.services.recipe_tagger import (
    TaggingError,
    TaggingInputError,
    TaggingNotConfiguredError,
    generate_recipe_tags,
)

router = APIRouter(prefix="/recipes", tags=["recipes"])
logger = logging.getLogger(__name__)


def _recipe_tag_payload(recipe: Recipe) -> Dict[str, Any]:
    return {
        "title": recipe.title,
        "description": recipe.description,
        "ingredients": recipe.ingredients,
        "instructions": recipe.instructions,
        "prep_time_minutes": recipe.prep_time_minutes,
        "cook_time_minutes": recipe.cook_time_minutes,
        "servings": recipe.servings,
        "difficulty": recipe.difficulty,
        "calories": recipe.calories,
    }


def _auto_tags_for_payload(payload: Dict[str, Any]) -> List[str]:
    """Auto-tagging is best-effort on imports; never fail the import if the model is unavailable."""
    try:
        return generate_recipe_tags(payload)
    except TaggingError as exc:
        logger.info("Auto-tagging skipped: %s", exc)
        return []


@router.get("", response_model=List[RecipeResponse])
def get_recipes(
    skip: int = 0,
    limit: int = 100,
    search: Optional[str] = None,
    tag: Optional[str] = None,
    max_total_time: Optional[int] = Query(None, ge=1),
    favorites_only: bool = False,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user_optional)
):
    """Get recipes with optional search and filters. Guests see public recipes only."""
    query = db.query(Recipe).options(joinedload(Recipe.creator))

    # Admins manage the whole library. For everyone else, private recipes are
    # visible only to their creator.
    if current_user:
        if current_user.role != UserRole.ADMIN:
            query = query.filter(
                or_(
                    Recipe.is_private == False,  # noqa: E712
                    Recipe.created_by == current_user.id
                )
            )
    else:
        query = query.filter(Recipe.is_private == False)  # noqa: E712

    if favorites_only:
        if not current_user:
            return []
        query = query.join(Favorite, Favorite.recipe_id == Recipe.id).filter(
            Favorite.user_id == current_user.id
        )

    if search and search.strip():
        term = search.strip()
        like = f"%{term}%"
        # Search title, description, tags and ingredient names/units.
        tag_matching_recipe_ids = db.query(RecipeTag.recipe_id).filter(
            RecipeTag.tag.ilike(like)
        ).distinct()
        query = query.filter(
            or_(
                Recipe.title.ilike(like),
                Recipe.description.ilike(like),
                Recipe.id.in_(tag_matching_recipe_ids),
                cast(Recipe.ingredients, String).ilike(like),
            )
        )

    if tag and tag.strip():
        query = query.filter(
            Recipe.tags.any(func.lower(RecipeTag.tag) == tag.strip().lower())
        )

    if max_total_time is not None:
        total_time = func.coalesce(Recipe.prep_time_minutes, 0) + func.coalesce(
            Recipe.cook_time_minutes, 0
        )
        query = query.filter(
            or_(Recipe.prep_time_minutes.isnot(None), Recipe.cook_time_minutes.isnot(None)),
            total_time <= max_total_time,
        )

    recipes = query.offset(skip).limit(limit).all()
    return serialize_recipes(db, recipes, current_user)


@router.get("/{recipe_id}", response_model=RecipeResponse)
def get_recipe(
    recipe_id: int,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user_optional)
):
    """Get a single recipe by ID. Private recipes are only accessible to their creators. Guests can only access public recipes."""
    recipe = db.query(Recipe).filter(Recipe.id == recipe_id).first()
    if not recipe:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Recipe not found"
        )

    if recipe.is_private:
        can_view_private = bool(
            current_user
            and (recipe.created_by == current_user.id or current_user.role == UserRole.ADMIN)
        )
        if not can_view_private:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Recipe not found"
            )

    stats = get_rating_stats(db, [recipe.id]).get(recipe.id)
    fav_ids = get_favorite_ids(db, current_user, [recipe.id])
    return serialize_recipe(recipe, stats, recipe.id in fav_ids)


def _get_editable_recipe(recipe_id: int, db: Session, current_user: User) -> Recipe:
    recipe = db.query(Recipe).filter(Recipe.id == recipe_id).first()
    if not recipe:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Recipe not found")
    if recipe.created_by != current_user.id and current_user.role != UserRole.ADMIN:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not enough permissions")
    return recipe


@router.post("/{recipe_id}/retag", response_model=RecipeResponse)
async def retag_recipe(
    recipe_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Replace a recipe's tags with fresh AI-suggested tags (creator or admin)."""
    recipe = _get_editable_recipe(recipe_id, db, current_user)
    try:
        tags = await run_in_threadpool(generate_recipe_tags, _recipe_tag_payload(recipe))
    except TaggingInputError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))
    except TaggingNotConfiguredError as e:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(e))
    except TaggingError as e:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(e))
    db.query(RecipeTag).filter(RecipeTag.recipe_id == recipe_id).delete()
    for tag_name in tags:
        db.add(RecipeTag(recipe_id=recipe_id, tag=tag_name))
    db.commit()
    db.refresh(recipe)
    return serialize_recipes(db, [recipe], current_user)[0]


@router.get("/{recipe_id}/source-images", response_model=SourceImagesResponse)
async def get_recipe_source_images(
    recipe_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Fetch candidate cover images from the recipe's saved source URL."""
    recipe = _get_editable_recipe(recipe_id, db, current_user)
    if not recipe.source_url:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This recipe has no source URL saved.",
        )
    try:
        preview = await extract_recipe_preview_from_url(recipe.source_url)
    except PageFetchError as e:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=e.user_detail)
    if not preview:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Could not read images from the original source page.",
        )
    urls = [u for u in (preview.get("image_urls") or []) if isinstance(u, str) and u.startswith(("http://", "https://"))]
    # Preserve order while removing duplicates.
    image_urls = list(dict.fromkeys(urls))[:24]
    return {"source_url": recipe.source_url, "image_urls": image_urls}


@router.post("/{recipe_id}/reimport-image", response_model=RecipeResponse)
async def reimport_recipe_image(
    recipe_id: int,
    body: ReimportImageRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Download a source image (or the first candidate) and set it as the recipe cover."""
    recipe = _get_editable_recipe(recipe_id, db, current_user)
    if not recipe.source_url:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This recipe has no source URL saved.",
        )

    image_url = str(body.image_url) if body.image_url else None
    if not image_url:
        try:
            preview = await extract_recipe_preview_from_url(recipe.source_url)
        except PageFetchError as e:
            raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=e.user_detail)
        if not preview:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Could not read images from the original source page.",
            )
        candidates = [
            u for u in (preview.get("image_urls") or []) if isinstance(u, str) and u.startswith(("http://", "https://"))
        ]
        if not candidates:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="No images were found on the original source page.",
            )
        image_url = candidates[0]

    cover_path = await save_image_from_url(image_url, referer=recipe.source_url)
    if not cover_path:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Could not download that image. Try another candidate or upload a cover manually.",
        )
    recipe.cover_image = cover_path
    db.commit()
    db.refresh(recipe)
    return serialize_recipes(db, [recipe], current_user)[0]


@router.post("", response_model=RecipeResponse, status_code=status.HTTP_201_CREATED)
def create_recipe(
    recipe_data: RecipeCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Create a new recipe (All authenticated users)"""
    # Process ingredients
    ingredients_data = None
    if recipe_data.ingredients:
        ingredients_list = [ing.dict() if hasattr(ing, 'dict') else ing for ing in recipe_data.ingredients]
        ingredients_data = ingredients_list if ingredients_list else None
    
    # Create recipe
    db_recipe = Recipe(
        title=recipe_data.title,
        cover_image=recipe_data.cover_image,
        description=recipe_data.description,
        ingredients=ingredients_data,
        instructions=recipe_data.instructions,
        prep_time_minutes=recipe_data.prep_time_minutes,
        cook_time_minutes=recipe_data.cook_time_minutes,
        servings=recipe_data.servings,
        difficulty=recipe_data.difficulty,
        calories=recipe_data.calories,
        source_url=str(recipe_data.source_url) if recipe_data.source_url else None,
        is_private=recipe_data.is_private if recipe_data.is_private is not None else False,
        created_by=current_user.id
    )
    db.add(db_recipe)
    db.commit()
    db.refresh(db_recipe)

    # Add tags
    if recipe_data.tags:
        for tag_name in recipe_data.tags:
            tag = RecipeTag(recipe_id=db_recipe.id, tag=tag_name)
            db.add(tag)
        db.commit()
        db.refresh(db_recipe)

    return serialize_recipe(db_recipe)


@router.put("/{recipe_id}", response_model=RecipeResponse)
def update_recipe(
    recipe_id: int,
    recipe_data: RecipeUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Update a recipe (Recipe creator or Admin)"""
    recipe = db.query(Recipe).filter(Recipe.id == recipe_id).first()
    if not recipe:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Recipe not found"
        )
    
    # Check if user is the creator or admin
    from app.models.user import UserRole
    if recipe.created_by != current_user.id and current_user.role != UserRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Not enough permissions"
        )
    
    # Update fields
    update_data = recipe_data.dict(exclude_unset=True)
    for field, value in update_data.items():
        if field == "ingredients":
            if value:
                ingredients_list = [ing if isinstance(ing, dict) else (ing.dict() if hasattr(ing, 'dict') else ing) for ing in value]
                setattr(recipe, field, ingredients_list if ingredients_list else None)
            else:
                setattr(recipe, field, None)
        elif field == "source_url":
            # Convert HttpUrl to string
            setattr(recipe, field, str(value) if value else None)
        elif field == "tags":
            # Always remove old tags first
            db.query(RecipeTag).filter(RecipeTag.recipe_id == recipe_id).delete()
            # Add new tags if any
            if value:
                for tag_name in value:
                    tag = RecipeTag(recipe_id=recipe_id, tag=tag_name)
                    db.add(tag)
        elif field == "is_private":
            setattr(recipe, field, value if value is not None else False)
        elif field != "tags":
            setattr(recipe, field, value)
    
    db.commit()
    db.refresh(recipe)
    return serialize_recipes(db, [recipe], current_user)[0]


@router.delete("/{recipe_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_recipe(
    recipe_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Delete a recipe (Recipe creator or Admin)"""
    recipe = db.query(Recipe).filter(Recipe.id == recipe_id).first()
    if not recipe:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Recipe not found"
        )
    
    # Check if user is the creator or admin
    from app.models.user import UserRole
    if recipe.created_by != current_user.id and current_user.role != UserRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Not enough permissions"
        )
    
    detach_recipe_from_categories(db, recipe)
    db.delete(recipe)
    db.commit()
    return None


@router.get("/import/preview", status_code=status.HTTP_200_OK)
async def import_preview(
    url: str = Query(..., description="URL of the recipe to preview"),
    current_user: User = Depends(get_current_user),
):
    """Fetch URL and return parsed recipe plus raw ingredient lines and image URLs for the preview screen."""
    try:
        preview = await extract_recipe_preview_from_url(url)
    except PageFetchError as e:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=e.user_detail)
    if not preview:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Could not extract recipe from URL. The page loaded, but no recipe data was found.",
        )
    recipe_payload = dict(preview.get("recipe") or {})
    tags = await run_in_threadpool(_auto_tags_for_payload, recipe_payload)
    return {**preview, "recipe": {**recipe_payload, "tags": tags}}


@router.post("/suggest-tags", response_model=TagSuggestionResponse, status_code=status.HTTP_200_OK)
async def suggest_recipe_tags(
    body: TagSuggestionRequest,
    current_user: User = Depends(get_current_user),
):
    """Suggest tags for unsaved recipe content using the LLM."""
    try:
        tags = await run_in_threadpool(generate_recipe_tags, body.model_dump())
    except TaggingInputError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))
    except TaggingNotConfiguredError as e:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(e))
    except TaggingError as e:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(e))
    return {"tags": tags}


@router.post("/import/photo", status_code=status.HTTP_200_OK)
async def import_photo_preview(
    files: List[UploadFile] = File(...),
    current_user: User = Depends(get_current_user),
):
    """OCR one or more recipe photos/scans and return an editable import preview."""
    if not files:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Choose at least one photo of the recipe.",
        )
    if len(files) > MAX_PHOTO_IMPORT_FILES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"You can upload up to {MAX_PHOTO_IMPORT_FILES} photos at a time.",
        )

    images: List[bytes] = []
    for upload in files:
        content = await upload.read(MAX_PHOTO_BYTES + 1)
        if len(content) > MAX_PHOTO_BYTES:
            name = upload.filename or "That photo"
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"{name} is too large. Try one under 12 MB.",
            )
        images.append(content)

    try:
        return await run_in_threadpool(extract_recipe_from_photos, images)
    except PhotoImportInputError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))
    except PhotoImportNotConfiguredError as e:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(e))
    except PhotoImportError as e:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(e))


@router.post("/import/photos/bulk", status_code=status.HTTP_200_OK)
async def import_bulk_photo_previews(
    files: List[UploadFile] = File(...),
    current_user: User = Depends(get_current_user),
):
    """OCR a batch of photos and split them into multiple editable recipe previews."""
    if not files:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Choose at least one photo to import.",
        )
    if len(files) > MAX_BULK_PHOTO_FILES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"You can upload up to {MAX_BULK_PHOTO_FILES} photos at a time.",
        )

    images: List[bytes] = []
    total_bytes = 0
    for upload in files:
        content = await upload.read(MAX_PHOTO_BYTES + 1)
        if len(content) > MAX_PHOTO_BYTES:
            name = upload.filename or "That photo"
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"{name} is too large. Try one under 12 MB.",
            )
        total_bytes += len(content)
        if total_bytes > MAX_BULK_PHOTO_TOTAL_BYTES:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="That batch is too large. Try fewer or smaller photos (up to 100 MB total).",
            )
        images.append(content)

    try:
        return await run_in_threadpool(extract_recipes_from_photos, images)
    except PhotoImportInputError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))
    except PhotoImportNotConfiguredError as e:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(e))
    except PhotoImportError as e:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(e))


@router.post("/import/parse-ingredients", status_code=status.HTTP_200_OK)
def import_parse_ingredients(
    body: ParseIngredientsRequest,
    current_user: User = Depends(get_current_user),
):
    """Re-parse raw ingredient lines with the given quantity pattern. Returns list of Ingredient."""
    ingredients = parse_ingredient_lines(body.raw_lines, body.pattern)
    return {"ingredients": [ing.model_dump() for ing in ingredients]}


@router.post("/import/confirm", response_model=RecipeResponse, status_code=status.HTTP_201_CREATED)
async def import_confirm(
    body: ImportConfirmRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Create recipe from preview payload. Optionally download cover image from URL."""
    recipe_data = body.recipe
    cover_path = None
    if body.cover_image_url:
        candidate = body.cover_image_url.strip()
        if candidate.startswith("/uploads/"):
            # Accept an image already uploaded through /recipes/upload-image (used by photo import).
            if not re.fullmatch(r"/uploads/[A-Za-z0-9._-]+", candidate):
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Invalid cover image path.",
                )
            filename = candidate.split("/", 2)[2]
            if not (Path(settings.upload_dir) / filename).is_file():
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Cover image not found. Upload it again.",
                )
            cover_path = candidate
        else:
            cover_path = await save_image_from_url(candidate)
    ingredients_json = None
    if recipe_data.ingredients:
        ingredients_json = [
            ing.model_dump() if isinstance(ing, Ingredient) else ing
            for ing in recipe_data.ingredients
        ]
    # Prefer recipe.is_private from the preview payload so user adjustments in the UI are respected
    is_private = recipe_data.is_private if recipe_data.is_private is not None else body.is_private
    db_recipe = Recipe(
        title=recipe_data.title,
        description=recipe_data.description,
        ingredients=ingredients_json,
        instructions=recipe_data.instructions,
        prep_time_minutes=recipe_data.prep_time_minutes,
        cook_time_minutes=recipe_data.cook_time_minutes,
        servings=recipe_data.servings,
        difficulty=recipe_data.difficulty,
        calories=recipe_data.calories,
        source_url=str(recipe_data.source_url) if recipe_data.source_url else None,
        cover_image=cover_path,
        is_private=is_private,
        created_by=current_user.id,
    )
    db.add(db_recipe)
    db.commit()
    db.refresh(db_recipe)
    tags = recipe_data.tags
    if tags is None:
        tags = await run_in_threadpool(_auto_tags_for_payload, recipe_data.model_dump())
    if tags:
        for tag_name in tags:
            name = str(tag_name).strip()
            if name:
                db.add(RecipeTag(recipe_id=db_recipe.id, tag=name))
        db.commit()
        db.refresh(db_recipe)
    return serialize_recipe(db_recipe)


@router.post("/import", response_model=RecipeResponse, status_code=status.HTTP_201_CREATED)
async def import_recipe(
    url: str = Query(..., description="URL of the recipe to import"),
    is_private: bool = Query(False, description="Whether the recipe should be private"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Import a recipe from URL (All authenticated users)"""
    recipe_data = await extract_recipe_from_url(url)
    if not recipe_data:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Could not extract recipe from URL"
        )
    tags = await run_in_threadpool(_auto_tags_for_payload, recipe_data.model_dump())
    
    # Create recipe from extracted data
    db_recipe = Recipe(
        title=recipe_data.title,
        description=recipe_data.description,
        ingredients=[ing.dict() for ing in recipe_data.ingredients] if recipe_data.ingredients else None,
        instructions=recipe_data.instructions,
        prep_time_minutes=recipe_data.prep_time_minutes,
        cook_time_minutes=recipe_data.cook_time_minutes,
        servings=recipe_data.servings,
        difficulty=getattr(recipe_data, "difficulty", None),
        calories=getattr(recipe_data, "calories", None),
        source_url=str(recipe_data.source_url) if recipe_data.source_url else url,
        is_private=is_private,
        created_by=current_user.id
    )
    db.add(db_recipe)
    db.commit()
    db.refresh(db_recipe)
    if tags:
        for tag_name in tags:
            db.add(RecipeTag(recipe_id=db_recipe.id, tag=tag_name))
        db.commit()
        db.refresh(db_recipe)

    return serialize_recipe(db_recipe)


@router.post("/upload-image", status_code=status.HTTP_200_OK)
async def upload_image(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user)
):
    """Upload an image file (All authenticated users)"""
    image_path = await save_uploaded_image(file)
    if not image_path:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid image file"
        )
    return {"image_url": image_path}
