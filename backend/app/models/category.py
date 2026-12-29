from datetime import datetime

from sqlalchemy import Column, DateTime, ForeignKey, Integer, String, Table
from sqlalchemy.orm import relationship

from app.database import Base


# Many-to-many: an admin can place a recipe in more than one category when that
# genuinely helps browsing (for example a dish that is both breakfast and baking).
recipe_categories = Table(
    "recipe_categories",
    Base.metadata,
    Column("category_id", Integer, ForeignKey("categories.id", ondelete="CASCADE"), primary_key=True),
    Column("recipe_id", Integer, ForeignKey("recipes.id", ondelete="CASCADE"), primary_key=True),
    Column("assigned_at", DateTime, default=datetime.utcnow, nullable=False),
)


class Category(Base):
    __tablename__ = "categories"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(80), nullable=False)
    slug = Column(String(100), unique=True, nullable=False, index=True)
    # Cover is always one of the recipes assigned to this category.
    cover_recipe_id = Column(Integer, ForeignKey("recipes.id", ondelete="SET NULL"), nullable=True)
    position = Column(Integer, default=0, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    cover_recipe = relationship("Recipe", foreign_keys=[cover_recipe_id])
    recipes = relationship(
        "Recipe",
        secondary="recipe_categories",
        back_populates="categories",
    )
