# Recipe Tracking Backend

FastAPI backend for the recipe tracking application.

## Setup

1. Create a virtual environment:
```bash
python -m venv venv
source venv/bin/activate  # On Windows: venv\Scripts\activate
```

2. Install dependencies:
```bash
pip install -r requirements.txt
```

3. Create a `.env` file (optional, defaults are provided):
```env
DATABASE_URL=sqlite:///./recipes.db
SECRET_KEY=your-secret-key-change-in-production
ACCESS_TOKEN_EXPIRE_MINUTES=43200  # 30 days

# Photo/OCR recipe import and auto-tagging (OpenAI, same setup as diet-tracker)
OPENAI_API_KEY=
OPENAI_MODEL=gpt-4o-mini
OPENAI_VISION_MODEL=gpt-5.6-luna
```

Photo import and auto-tagging are optional; URL/manual creation works without `OPENAI_API_KEY`. When the key is set, `POST /api/recipes/import/photo` accepts multipart `files` (up to 8 JPEG/PNG/WebP photos, 12 MB each) and returns the same editable preview shape as URL import. The vision model reads/combines all uploaded pages into one recipe and suggests tags; URL previews and direct URL imports also auto-tag via the text model. Users can edit tags before saving, re-tag from a recipe page, or suggest tags from the recipe editor/API.

4. Run the server:
```bash
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

The API will be available at `http://localhost:8000`
API documentation at `http://localhost:8000/docs`

## Testing

Tests use an in-memory SQLite database (the real DB is never touched). Install test dependencies (included in `requirements.txt`) and run:

```bash
source venv/bin/activate
pip install -r requirements.txt   # includes pytest, pytest-cov, httpx
pytest
```

Or with coverage:

```bash
pytest --cov=app --cov-report=term-missing
```

## Database migrations & test data

- Additive schema changes (recipe `difficulty` / `calories`) are applied automatically at startup by `app/migrations.py`. Before altering an existing SQLite database, a timestamped snapshot is written next to it (`<name>.backup-<UTC>.db`). Existing rows are never dropped or rewritten.
- New tables (`recipe_favorites`, `categories`, `recipe_categories`) are created with `Base.metadata.create_all`.
- The first time `categories` is created, the admin-managed category list is seeded with defaults for the current live library: Dinner, Breakfast & Brunch, Baking, Soups & Noodles, Salads & Sides, Snacks & Dips, Basics & Sauces. Seeding happens only on that first creation; after that admins own the list (deleting all categories will not bring the defaults back).
- For a test/dev environment, seed the Hearth demo recipes with local cover images:

```bash
cd backend
source venv/bin/activate
python scripts/seed_demo.py            # downloads cover images into uploads/
# python scripts/seed_demo.py --no-images   # keep remote image URLs
```

The seed script is idempotent: recipes are matched by title + owner and updated in place; all other recipes and users are left untouched.

## API additions for Hearth

- `GET /api/recipes` supports `search` (title, description, tags and ingredients), `tag`, `max_total_time`, and `favorites_only`.
- Recipe responses include `difficulty`, `calories`, `rating_average`, `rating_count` and `is_favorited`.
- `GET /api/favorites`, `POST /api/favorites/{recipe_id}`, `DELETE /api/favorites/{recipe_id}` manage the signed-in user's saved recipes.

## Admin categories API

- `GET /api/categories` — public overview (name, slug, cover, visible recipe count).
- `GET /api/categories/{slug}` — category page with its visible recipes (admins see everything for management).
- Admin only (JWT + `admin` role):
  - `POST /api/categories` — create a category `{ "name": "..." }`; slug is generated once and stays stable on rename.
  - `PUT /api/categories/{id}` — rename or set `cover_recipe_id` (must be one of the recipes inside the category).
  - `DELETE /api/categories/{id}` — delete a category; recipes themselves are kept.
  - `POST /api/categories/{id}/recipes` `{ "recipe_id": ... }` / `DELETE /api/categories/{id}/recipes/{recipe_id}` — assign or remove a recipe. The first recipe with a photo becomes the cover automatically if none is set; removing the cover recipe falls back to the next recipe with a photo.
  - `POST /api/categories/auto-assign` — uses the OpenAI text model to suggest one best category for every recipe not yet in a category. Returns suggestions for review; it does not write assignments. Requires `OPENAI_API_KEY` (503 with a clear message when missing).
  - `POST /api/categories/assignments` — apply reviewed proposals/manual bulk assignments `{ "assignments": [{ "recipe_id": ..., "category_id": ... }] }`.
- Public registration always creates a `reader`; use `backend/scripts/make_admin.py <username>` to grant admin.

## Project Structure

- `app/main.py` - FastAPI application entry point
- `app/models/` - SQLAlchemy database models
- `app/schemas/` - Pydantic schemas for request/response validation
- `app/api/routes/` - API route handlers
- `app/services/` - Business logic services
- `app/config.py` - Configuration settings
- `app/database.py` - Database connection and session management
