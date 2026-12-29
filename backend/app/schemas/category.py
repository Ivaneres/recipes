from typing import List, Optional

from pydantic import BaseModel, Field

from app.schemas.recipe import RecipeResponse


class CategoryCreate(BaseModel):
    name: str = Field(min_length=1, max_length=80)


class CategoryUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=80)
    cover_recipe_id: Optional[int] = None


class CategoryResponse(BaseModel):
    id: int
    name: str
    slug: str
    cover_recipe_id: Optional[int] = None
    cover_image: Optional[str] = None
    position: int = 0
    recipe_count: int = 0


class CategoryDetail(CategoryResponse):
    recipes: List[RecipeResponse] = []


class CategoryRecipeAdd(BaseModel):
    recipe_id: int


class AssignmentItem(BaseModel):
    recipe_id: int
    category_id: int


class BulkAssignmentRequest(BaseModel):
    assignments: List[AssignmentItem] = Field(default_factory=list)


class BulkAssignmentResponse(BaseModel):
    added: int = 0
    requested: int = 0


class AutoAssignSuggestion(BaseModel):
    recipe_id: int
    recipe_title: str
    recipe_image: Optional[str] = None
    category_id: int
    category_name: str
    confidence: float
    reason: str = ""


class AutoAssignResponse(BaseModel):
    suggestions: List[AutoAssignSuggestion] = Field(default_factory=list)
    unassigned_count: int = 0
    message: Optional[str] = None
