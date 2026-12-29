from sqlalchemy import Column, Integer, String, DateTime, ForeignKey, Text, JSON, Boolean
from sqlalchemy.orm import relationship
from datetime import datetime
from app.database import Base


class Recipe(Base):
    __tablename__ = "recipes"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String, nullable=False, index=True)
    cover_image = Column(String)  # URL or path to cover image
    description = Column(Text)  # Rich text with embedded images
    ingredients = Column(JSON)  # List of {name, quantity, unit}
    instructions = Column(Text)  # Rich text with embedded images
    prep_time_minutes = Column(Integer)
    cook_time_minutes = Column(Integer)
    servings = Column(Integer)
    difficulty = Column(String(20))
    calories = Column(Integer)
    source_url = Column(String)
    is_private = Column(Boolean, default=False, nullable=False)
    created_by = Column(Integer, ForeignKey("users.id"), nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    # Relationships
    creator = relationship("User", back_populates="recipes")
    tags = relationship("RecipeTag", back_populates="recipe", cascade="all, delete-orphan")
    comments = relationship("Comment", back_populates="recipe", cascade="all, delete-orphan")
    notes = relationship("Note", back_populates="recipe", cascade="all, delete-orphan")
    ratings = relationship("Rating", back_populates="recipe", cascade="all, delete-orphan")
    favorites = relationship("Favorite", back_populates="recipe", cascade="all, delete-orphan")
    meal_plan_recipes = relationship("MealPlanRecipe", back_populates="recipe")
    collection_recipes = relationship("CollectionRecipe", back_populates="recipe", cascade="all, delete-orphan")
    categories = relationship(
        "Category",
        secondary="recipe_categories",
        back_populates="recipes",
    )


class RecipeTag(Base):
    __tablename__ = "recipe_tags"

    id = Column(Integer, primary_key=True, index=True)
    recipe_id = Column(Integer, ForeignKey("recipes.id"), nullable=False)
    tag = Column(String, nullable=False, index=True)

    # Relationships
    recipe = relationship("Recipe", back_populates="tags")
