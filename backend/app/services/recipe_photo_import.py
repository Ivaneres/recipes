"""Read one or more recipe photos/scans into a structured recipe preview using OCR + vision."""

from __future__ import annotations

import base64
import logging
import re
from io import BytesIO
from typing import Any, Callable, Dict, List, Optional

from pydantic import BaseModel, Field

from app.config import settings
from app.schemas.recipe import Ingredient, RecipeCreate
from app.services.recipe_tagger import TAG_RULES, normalize_tags

CompleteFn = Callable[[List[bytes]], Dict[str, Any]]

DEFAULT_VISION_MODEL = "gpt-5.6-luna"
MAX_PHOTO_IMPORT_FILES = 8
MAX_BULK_PHOTO_FILES = 24
MAX_BULK_PHOTO_TOTAL_BYTES = 100 * 1024 * 1024  # keep under the nginx API body limit
MAX_PHOTO_BYTES = 12 * 1024 * 1024  # 12 MB per photo
VISION_LONG_EDGE = 1600
VISION_JPEG_QUALITY = 88

class PhotoImportError(Exception):
    """Base error for recipe photo import; the message is safe to show to the user."""


class PhotoImportInputError(PhotoImportError):
    """The uploaded file(s) cannot be read as recipe photos."""


class PhotoImportNotConfiguredError(PhotoImportError):
    """No OpenAI API key is configured for photo reading."""


PHOTO_RECIPE_SYSTEM = """You perform OCR and recipe extraction on one or more photos or scans of a recipe for a recipe collection app.

The images may be:
- pages from a cookbook or magazine,
- a recipe card or handwritten note,
- a screenshot or photo of a recipe on a screen,
- multiple photos/pages of the SAME recipe (for example ingredients on one photo and method on another).

Read all the text visible in every image, including handwriting, and combine everything into ONE complete recipe. If several images repeat the same section, merge duplicates rather than repeating ingredients or steps.

Rules:
- Transcribe what is written. Do not invent ingredients, quantities, units, timings, servings, calories, or steps.
- If an ingredient quantity or unit is not stated (for example "salt to taste" or "a handful of herbs"), leave quantity/unit null and keep the wording in the ingredient name.
- Convert fractions and mixed numbers to numeric quantities: "1/2" -> 0.5, "1 1/2" -> 1.5. Keep the original unit (g, kg, ml, l, tsp, tbsp, cup, clove, slice, etc.).
- Put preparation notes with the ingredient name, e.g. "onion, finely chopped". Do not split an ingredient into extra rows.
- Preserve the ingredient order and method order from the text. Ignore page numbers, adverts, navigation/chrome from screenshots, and unrelated prose.
- Each method step should be one concise instruction in the order printed. Do not include step numbers ("1.", "2.") in the step text.
- Convert explicit times to minutes. For a range such as "25-30 minutes", use 30. Convert hours to minutes. Leave a time null if it is not stated.
- Set servings only when the text gives a number (e.g. "Serves 4", "Makes 12"). Leave difficulty/calories null unless explicitly printed. Allowed difficulty values are "Easy", "Medium", "Hard".
- A short headnote/description may be included if printed; otherwise leave description null.
- Title: copy the recipe title as printed. If no title is readable but the recipe is clear, use a short descriptive title from the dish name in the text.
- If the images contain no readable recipe, return an empty title, empty ingredients, and empty instructions. Never make up a recipe from an unreadable photo.

Cover photo detection (photo_boxes):
- Look on each uploaded image for a printed photograph of the finished dish or another clear hero food photo that would make a good recipe cover.
- Ignore icons, illustrations, logos, avatars, adverts, step-by-step process photos, and photos of just raw ingredients.
- Return at most ONE box per image: the main hero food photo. Use image_index = the 1-based position of the image in the upload order.
- Box coordinates are relative to the full image on a 0-1000 scale: left/top is the top-left corner, right/bottom is the bottom-right corner, with right > left and bottom > top. Crop closely around the food photograph, excluding surrounding page text, headers and margins.
- If an image has no food photo (for example a text-only recipe page or a screenshot with no dish photo), return no box for that image. Do not guess or invent a box.
- If a photo fills the entire uploaded image, return its bounds or omit the box.

For the `tags` field:
""" + TAG_RULES


BULK_PHOTO_RECIPE_SYSTEM = """You perform OCR and recipe extraction on a batch of recipe photos or scans for a recipe collection app.

The upload may contain photos/pages of MANY DIFFERENT recipes, possibly several pages for one recipe, or a cookbook page with more than one recipe printed on it. Read all text in every image and split the content into distinct recipes.

Splitting rules:
- Return one entry in `recipes` per distinct recipe.
- Group images/pages that belong to the same recipe (for example front and back of a recipe card) into one entry.
- If one image contains multiple recipes, return a separate entry for each recipe and reference that same image_index in both entries.
- Do not merge different recipes. Do not split one recipe into multiple entries because its pages repeat or are photographed separately.
- For each recipe, `image_indices` must list the 1-based upload positions of every image containing that recipe. Include every relevant page.
- Ignore images with no readable recipe, such as blank pages, shopping lists, adverts or navigation chrome.
- If no recipes can be read, return an empty `recipes` list. Never invent a recipe from an unreadable photo.

Recipe transcription rules:
- Transcribe what is written. Do not invent ingredients, quantities, units, timings, servings, calories, or steps.
- If an ingredient quantity or unit is not stated (for example "salt to taste" or "a handful of herbs"), leave quantity/unit null and keep the wording in the ingredient name.
- Convert fractions and mixed numbers to numeric quantities: "1/2" -> 0.5, "1 1/2" -> 1.5. Keep the original unit (g, kg, ml, l, tsp, tbsp, cup, clove, slice, etc.).
- Put preparation notes with the ingredient name, e.g. "onion, finely chopped". Do not split an ingredient into extra rows.
- Preserve the ingredient order and method order from the text. Ignore page numbers, adverts, navigation/chrome from screenshots, and unrelated prose.
- Each method step should be one concise instruction in the order printed. Do not include step numbers ("1.", "2.") in the step text.
- Convert explicit times to minutes. For a range such as "25-30 minutes", use 30. Convert hours to minutes. Leave a time null if it is not stated.
- Set servings only when the text gives a number (e.g. "Serves 4", "Makes 12"). Leave difficulty/calories null unless explicitly printed. Allowed difficulty values are "Easy", "Medium", "Hard".
- A short headnote/description may be included if printed; otherwise leave description null.
- Title: copy the recipe title as printed. If no title is readable but the recipe is clear, use a short descriptive title from the dish name in the text.

Cover photo detection (photo_boxes) per recipe:
- For each recipe, look for a printed photograph of that finished dish or another clear hero food photo that would make a good recipe cover.
- Ignore icons, illustrations, logos, avatars, adverts, step-by-step process photos, and photos of just raw ingredients.
- Return at most ONE box per recipe, referencing one of that recipe's image_indices.
- Box coordinates are relative to the full image on a 0-1000 scale: left/top is the top-left corner, right/bottom is the bottom-right corner, with right > left and bottom > top. Crop closely around the food photograph, excluding surrounding page text, headers and margins.
- If a recipe has no visible food photo, return no box for it. Do not guess or invent a box.

For each recipe's `tags` field:
""" + TAG_RULES


class PhotoRecipeIngredient(BaseModel):
    name: str = Field(
        description="Ingredient name without quantity or unit, including any prep note such as 'finely chopped'"
    )
    quantity: float | None = Field(
        default=None,
        description="Numeric quantity converted from fractions/decimals, or null when none is stated",
    )
    unit: str | None = Field(
        default=None,
        description="Short unit such as g, kg, ml, l, tsp, tbsp, cup, clove, slice; null if none",
    )


class PhotoCropBox(BaseModel):
    image_index: int = Field(
        description="1-based index of the uploaded image containing the food photograph"
    )
    left: int = Field(description="Left edge of the food photo, 0-1000 scale")
    top: int = Field(description="Top edge of the food photo, 0-1000 scale")
    right: int = Field(description="Right edge of the food photo, 0-1000 scale")
    bottom: int = Field(description="Bottom edge of the food photo, 0-1000 scale")


class PhotoRecipeGuess(BaseModel):
    title: str = Field(description="Recipe title as printed, or a short descriptive title")
    description: str | None = Field(
        default=None, description="Short headnote/introduction printed with the recipe, if any"
    )
    ingredients: list[PhotoRecipeIngredient] = Field(
        default_factory=list, description="Ingredients in the order printed"
    )
    instructions: list[str] = Field(
        default_factory=list, description="Method steps in order, without step numbers"
    )
    prep_time_minutes: int | None = Field(default=None, description="Prep time in minutes, if stated")
    cook_time_minutes: int | None = Field(default=None, description="Cook time in minutes, if stated")
    servings: int | None = Field(default=None, description="Number of servings, if stated")
    difficulty: str | None = Field(
        default=None, description="Only if printed: Easy, Medium, or Hard"
    )
    calories: int | None = Field(default=None, description="Calories per serving, only if stated")
    tags: list[str] = Field(
        default_factory=list,
        description="3-6 concise Title Case recipe tags using the preferred app vocabulary where accurate",
    )
    photo_boxes: list[PhotoCropBox] = Field(
        default_factory=list,
        description="Bounding boxes (0-1000) of the main food photograph on each uploaded image, if any",
    )


class BulkPhotoRecipe(PhotoRecipeGuess):
    image_indices: list[int] = Field(
        default_factory=list,
        description="1-based positions of every uploaded image that contains this recipe",
    )


class BulkPhotoRecipeGuess(BaseModel):
    recipes: list[BulkPhotoRecipe] = Field(
        default_factory=list,
        description="Distinct recipes found across the uploaded images, in reading order",
    )


def prepare_vision_jpegs(
    images: List[bytes], max_files: int = MAX_PHOTO_IMPORT_FILES
) -> List[bytes]:
    """Validate uploaded photos and return EXIF-corrected JPEGs sized for vision OCR."""
    if not images:
        raise PhotoImportInputError("Choose at least one photo of the recipe.")
    if len(images) > max_files:
        raise PhotoImportInputError(
            f"You can upload up to {max_files} photos at a time."
        )

    try:
        from PIL import Image, ImageOps, UnidentifiedImageError
    except ImportError as exc:  # pragma: no cover - Pillow is in requirements
        raise PhotoImportError("Photo support is not installed.") from exc

    prepared: List[bytes] = []
    for index, data in enumerate(images, start=1):
        if not data:
            raise PhotoImportInputError(f"Photo {index} is empty. Choose the recipe photo again.")
        if len(data) > MAX_PHOTO_BYTES:
            raise PhotoImportInputError("That photo is too large. Try one under 12 MB.")
        try:
            image = Image.open(BytesIO(data))
            image.load()
            image = ImageOps.exif_transpose(image)
        except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as exc:
            raise PhotoImportInputError(
                "One of those files is not a supported image. Use JPEG, PNG, or WebP photos."
            ) from exc
        if image.mode != "RGB":
            image = image.convert("RGB")

        image.thumbnail((VISION_LONG_EDGE, VISION_LONG_EDGE))
        out = BytesIO()
        image.save(out, format="JPEG", quality=VISION_JPEG_QUALITY, optimize=True)
        prepared.append(out.getvalue())
    return prepared


def _openai_read_recipe(images_jpeg: List[bytes], api_key: str, model: str) -> Dict[str, Any]:
    content: List[Dict[str, Any]] = [
        {
            "type": "text",
            "text": (
                "Read all text in these recipe photo(s) and return the complete recipe. "
                "If there are several photos, treat them as pages of the same recipe."
            ),
        }
    ]
    for image_jpeg in images_jpeg:
        encoded = base64.b64encode(image_jpeg).decode("ascii")
        content.append(
            {
                "type": "image_url",
                "image_url": {
                    "url": f"data:image/jpeg;base64,{encoded}",
                    "detail": "high",
                },
            }
        )

    try:
        from openai import OpenAI

        client = OpenAI(api_key=api_key, timeout=90.0)
        # This vision model only accepts the default temperature.
        completion = client.chat.completions.parse(
            model=model or DEFAULT_VISION_MODEL,
            messages=[
                {"role": "system", "content": PHOTO_RECIPE_SYSTEM},
                {"role": "user", "content": content},
            ],
            response_format=PhotoRecipeGuess,
        )
    except Exception as exc:
        logging.getLogger(__name__).exception("recipe photo read failed")
        raise PhotoImportError("Couldn’t read those photos. Try again in a moment.") from exc

    parsed = completion.choices[0].message.parsed
    if parsed is None:
        raise PhotoImportError("Couldn’t find a readable recipe in those photos. Try again.")
    return parsed.model_dump()


def _openai_read_recipes(images_jpeg: List[bytes], api_key: str, model: str) -> Dict[str, Any]:
    content: List[Dict[str, Any]] = [
        {
            "type": "text",
            "text": (
                "Read all text in these recipe photo(s). Split them into distinct recipes and "
                "return every recipe found, with the image indices that belong to each one."
            ),
        }
    ]
    for image_jpeg in images_jpeg:
        encoded = base64.b64encode(image_jpeg).decode("ascii")
        content.append(
            {
                "type": "image_url",
                "image_url": {
                    "url": f"data:image/jpeg;base64,{encoded}",
                    "detail": "high",
                },
            }
        )

    try:
        from openai import OpenAI

        client = OpenAI(api_key=api_key, timeout=110.0)
        completion = client.chat.completions.parse(
            model=model or DEFAULT_VISION_MODEL,
            messages=[
                {"role": "system", "content": BULK_PHOTO_RECIPE_SYSTEM},
                {"role": "user", "content": content},
            ],
            response_format=BulkPhotoRecipeGuess,
        )
    except Exception as exc:
        logging.getLogger(__name__).exception("bulk recipe photo read failed")
        raise PhotoImportError("Couldn’t read those photos. Try again in a moment.") from exc

    parsed = completion.choices[0].message.parsed
    if parsed is None:
        raise PhotoImportError("Couldn’t find readable recipes in those photos. Try again.")
    return parsed.model_dump()


def _format_quantity(value: float) -> str:
    if float(value).is_integer():
        return str(int(value))
    return f"{value:.3f}".rstrip("0").rstrip(".")


def _format_ingredient_line(ingredient: PhotoRecipeIngredient) -> str:
    parts: List[str] = []
    if ingredient.quantity is not None:
        parts.append(_format_quantity(ingredient.quantity))
    unit = (ingredient.unit or "").strip()
    if unit:
        parts.append(unit)
    name = ingredient.name.strip()
    if name:
        parts.append(name)
    return " ".join(parts).strip()


def _clean_instruction_step(step: str) -> str:
    cleaned = re.sub(r"\s+", " ", (step or "").strip())
    # The model is asked to omit numbering, but tolerate it if it slips through.
    cleaned = re.sub(r"^\d+[.)]\s+", "", cleaned)
    return cleaned.strip()


def _normalize_guess(payload: Any) -> PhotoRecipeGuess:
    if isinstance(payload, PhotoRecipeGuess):
        return payload
    try:
        return PhotoRecipeGuess.model_validate(payload or {})
    except Exception as exc:
        raise PhotoImportError("Couldn’t find a usable recipe in those photos. Try again.") from exc


MIN_CROP_FRACTION = 0.05


def _normalize_cover_crops(
    boxes: List[PhotoCropBox], image_count: int
) -> List[Dict[str, float | int]]:
    """Convert model 0-1000 boxes to clamped 0-1 crops, one per image, 0-based index."""
    crops: List[Dict[str, float | int]] = []
    seen_images: set[int] = set()
    for box in boxes:
        index = box.image_index - 1
        if index < 0 or index >= image_count or index in seen_images:
            continue
        left = max(0.0, min(1.0, box.left / 1000.0))
        top = max(0.0, min(1.0, box.top / 1000.0))
        right = max(0.0, min(1.0, box.right / 1000.0))
        bottom = max(0.0, min(1.0, box.bottom / 1000.0))
        if right - left < MIN_CROP_FRACTION or bottom - top < MIN_CROP_FRACTION:
            continue
        seen_images.add(index)
        crops.append(
            {
                "image_index": index,
                "left": round(left, 4),
                "top": round(top, 4),
                "right": round(right, 4),
                "bottom": round(bottom, 4),
            }
        )
    return crops


def _preview_from_guess(guess: PhotoRecipeGuess, image_count: int = 0) -> Dict[str, Any]:
    ingredients: List[Ingredient] = []
    raw_lines: List[str] = []
    for item in guess.ingredients:
        name = (item.name or "").strip()
        if not name:
            continue
        quantity = item.quantity
        unit = (item.unit or "").strip() or None
        ingredients.append(Ingredient(name=name, quantity=quantity, unit=unit))
        line = _format_ingredient_line(
            PhotoRecipeIngredient(name=name, quantity=quantity, unit=unit)
        )
        if line:
            raw_lines.append(line)

    steps = [_clean_instruction_step(s) for s in guess.instructions]
    steps = [s for s in steps if s]
    instructions = "\n".join(f"{i+1}. {step}" for i, step in enumerate(steps)) or None

    title = (guess.title or "").strip()
    if not title and not ingredients and not instructions:
        raise PhotoImportError(
            "Couldn’t find a readable recipe in those photos. "
            "Try clearer, closer photos and make sure the recipe text is in frame."
        )
    title = title or "Imported Recipe"

    def _positive_int(value: Optional[int]) -> Optional[int]:
        return value if value is not None and value > 0 else None

    difficulty = (guess.difficulty or "").strip().title() or None
    if difficulty not in {"Easy", "Medium", "Hard"}:
        difficulty = None

    tags = normalize_tags(guess.tags)
    recipe = RecipeCreate(
        title=title,
        description=(guess.description or "").strip() or None,
        ingredients=ingredients or None,
        instructions=instructions,
        prep_time_minutes=_positive_int(guess.prep_time_minutes),
        cook_time_minutes=_positive_int(guess.cook_time_minutes),
        servings=_positive_int(guess.servings),
        difficulty=difficulty,
        calories=_positive_int(guess.calories),
        source_url=None,
        tags=tags or None,
    )
    return {
        "recipe": recipe.model_dump(),
        "raw_ingredient_lines": raw_lines,
        "image_urls": [],
        "instructions_raw": instructions or "",
        "cover_crops": _normalize_cover_crops(guess.photo_boxes, image_count),
    }


def extract_recipe_from_photos(
    images: List[bytes],
    *,
    complete: Optional[CompleteFn] = None,
    api_key: Optional[str] = None,
    model: Optional[str] = None,
) -> Dict[str, Any]:
    """OCR one or more recipe photos and return a payload compatible with RecipeImportPreview."""
    prepared = prepare_vision_jpegs(images)
    key = (api_key if api_key is not None else settings.openai_api_key or "").strip()
    model_name = (model or settings.openai_vision_model or DEFAULT_VISION_MODEL).strip()
    if complete is None and not key:
        raise PhotoImportNotConfiguredError(
            "Photo import is not configured. Add OPENAI_API_KEY to the backend .env file and restart the server."
        )
    payload = complete(prepared) if complete is not None else _openai_read_recipe(prepared, key, model_name)
    guess = _normalize_guess(payload)
    return _preview_from_guess(guess, image_count=len(prepared))


def _normalize_bulk_guess(payload: Any) -> BulkPhotoRecipeGuess:
    if isinstance(payload, BulkPhotoRecipeGuess):
        return payload
    try:
        return BulkPhotoRecipeGuess.model_validate(payload or {})
    except Exception as exc:
        raise PhotoImportError("Couldn’t find usable recipes in those photos. Try again.") from exc


def extract_recipes_from_photos(
    images: List[bytes],
    *,
    complete: Optional[CompleteFn] = None,
    api_key: Optional[str] = None,
    model: Optional[str] = None,
) -> Dict[str, Any]:
    """OCR a batch of photos, split them into distinct recipes, and return preview payloads."""
    prepared = prepare_vision_jpegs(images, max_files=MAX_BULK_PHOTO_FILES)
    key = (api_key if api_key is not None else settings.openai_api_key or "").strip()
    model_name = (model or settings.openai_vision_model or DEFAULT_VISION_MODEL).strip()
    if complete is None and not key:
        raise PhotoImportNotConfiguredError(
            "Photo import is not configured. Add OPENAI_API_KEY to the backend .env file and restart the server."
        )
    payload = complete(prepared) if complete is not None else _openai_read_recipes(prepared, key, model_name)
    bulk_guess = _normalize_bulk_guess(payload)
    image_count = len(prepared)

    previews: List[Dict[str, Any]] = []
    for guess in bulk_guess.recipes:
        if not ((guess.title or "").strip() or guess.ingredients or guess.instructions):
            continue
        valid_indices: List[int] = []
        for raw_index in guess.image_indices:
            index = raw_index - 1
            if 0 <= index < image_count and raw_index not in valid_indices:
                valid_indices.append(raw_index)
        valid_indices.sort()
        allowed_zero_based = {index - 1 for index in valid_indices}
        allowed_boxes = [
            box for box in guess.photo_boxes if (box.image_index - 1) in allowed_zero_based
        ]
        filtered_guess = guess.model_copy(update={"photo_boxes": allowed_boxes})
        try:
            preview = _preview_from_guess(filtered_guess, image_count=image_count)
        except PhotoImportError:
            continue
        preview["image_indices"] = [index - 1 for index in valid_indices]
        previews.append(preview)

    if not previews:
        raise PhotoImportError(
            "Couldn’t find any readable recipes in those photos. "
            "Try clearer, closer photos and make sure the recipe text is in frame."
        )
    return {
        "recipes": previews,
        "image_count": image_count,
    }
