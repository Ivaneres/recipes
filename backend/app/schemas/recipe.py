from pydantic import BaseModel, Field, HttpUrl
from typing import Optional, List, Dict, Any
from datetime import datetime


class Ingredient(BaseModel):
    name: str
    quantity: Optional[float] = None
    unit: Optional[str] = None


class RecipeBase(BaseModel):
    title: str
    cover_image: Optional[str] = None  # URL or path to cover image
    description: Optional[str] = None  # Rich text with embedded images
    ingredients: Optional[List[Ingredient]] = None
    instructions: Optional[str] = None  # Rich text with embedded images
    prep_time_minutes: Optional[int] = None
    cook_time_minutes: Optional[int] = None
    servings: Optional[int] = None
    difficulty: Optional[str] = Field(default=None, max_length=20)
    calories: Optional[int] = Field(default=None, ge=0)
    source_url: Optional[HttpUrl] = None
    tags: Optional[List[str]] = None
    is_private: Optional[bool] = False


class RecipeCreate(RecipeBase):
    pass


class RecipeImportPreview(BaseModel):
    """Response for import preview: parsed recipe plus raw data for user corrections."""
    recipe: RecipeCreate
    raw_ingredient_lines: List[str] = []
    image_urls: List[str] = []
    instructions_raw: Optional[str] = None  # Editable instructions block for section trimming


class ParseIngredientsRequest(BaseModel):
    raw_lines: List[str]
    pattern: str = "quantity_unit_name"  # quantity_unit_name | quantity_only | name_only


class TagSuggestionRequest(BaseModel):
    title: str = ""
    description: Optional[str] = None
    ingredients: Optional[List[Ingredient]] = None
    instructions: Optional[str] = None
    prep_time_minutes: Optional[int] = None
    cook_time_minutes: Optional[int] = None
    servings: Optional[int] = None
    difficulty: Optional[str] = None
    calories: Optional[int] = None


class TagSuggestionResponse(BaseModel):
    tags: List[str] = []


class ImportConfirmRequest(BaseModel):
    recipe: RecipeCreate
    is_private: bool = False
    cover_image_url: Optional[str] = None  # URL of image from recipe page to use as cover


class RecipeUpdate(BaseModel):
    title: Optional[str] = None
    cover_image: Optional[str] = None
    description: Optional[str] = None
    ingredients: Optional[List[Ingredient]] = None
    instructions: Optional[str] = None
    prep_time_minutes: Optional[int] = None
    cook_time_minutes: Optional[int] = None
    servings: Optional[int] = None
    difficulty: Optional[str] = Field(default=None, max_length=20)
    calories: Optional[int] = Field(default=None, ge=0)
    source_url: Optional[HttpUrl] = None
    tags: Optional[List[str]] = None
    is_private: Optional[bool] = None


class RecipeResponse(RecipeBase):
    id: int
    created_by: int
    author_username: Optional[str] = None
    created_at: datetime
    updated_at: datetime
    rating_average: Optional[float] = None
    rating_count: int = 0
    is_favorited: bool = False

    class Config:
        from_attributes = True


class Recipe(RecipeResponse):
    pass


class SourceImagesResponse(BaseModel):
    source_url: str
    image_urls: List[str] = []


class ReimportImageRequest(BaseModel):
    # When omitted the server picks the first candidate found on the source page.
    image_url: Optional[HttpUrl] = None
