from datetime import datetime
from typing import List, Optional

from pydantic import BaseModel, Field

from app.schemas.recipe import RecipeResponse


class CollectionCreate(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    note: str = Field(default="", max_length=140)


class CollectionUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=60)
    note: Optional[str] = Field(default=None, max_length=140)


class CollectionRecipeOrder(BaseModel):
    recipe_ids: List[int] = Field(default_factory=list)


class CollectionResponse(BaseModel):
    id: int
    name: str
    note: str = ""
    user_id: int
    created_at: datetime
    updated_at: datetime
    recipes: List[RecipeResponse] = Field(default_factory=list)

    class Config:
        from_attributes = True
