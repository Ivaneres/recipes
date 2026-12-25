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
- New tables (`recipe_favorites`) are created with `Base.metadata.create_all`.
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

## Project Structure

- `app/main.py` - FastAPI application entry point
- `app/models/` - SQLAlchemy database models
- `app/schemas/` - Pydantic schemas for request/response validation
- `app/api/routes/` - API route handlers
- `app/services/` - Business logic services
- `app/config.py` - Configuration settings
- `app/database.py` - Database connection and session management
