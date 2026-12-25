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

CompleteFn = Callable[[List[bytes]], Dict[str, Any]]

DEFAULT_VISION_MODEL = "gpt-5.6-luna"
MAX_PHOTO_IMPORT_FILES = 8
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
- If the images contain no readable recipe, return an empty title, empty ingredients, and empty instructions. Never make up a recipe from an unreadable photo."""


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


def prepare_vision_jpegs(images: List[bytes]) -> List[bytes]:
    """Validate uploaded photos and return EXIF-corrected JPEGs sized for vision OCR."""
    if not images:
        raise PhotoImportInputError("Choose at least one photo of the recipe.")
    if len(images) > MAX_PHOTO_IMPORT_FILES:
        raise PhotoImportInputError(
            f"You can upload up to {MAX_PHOTO_IMPORT_FILES} photos at a time."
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


def _preview_from_guess(guess: PhotoRecipeGuess) -> Dict[str, Any]:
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
    )
    return {
        "recipe": recipe.model_dump(),
        "raw_ingredient_lines": raw_lines,
        "image_urls": [],
        "instructions_raw": instructions or "",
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
    return _preview_from_guess(guess)
