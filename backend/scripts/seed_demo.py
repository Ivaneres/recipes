#!/usr/bin/env python3
"""Idempotently seed demo recipes with local cover images for test/dev environments.

Usage (from backend/):
    python scripts/seed_demo.py [--owner admin] [--no-images]

Existing recipes and users are never deleted. Seeded recipes are matched by title
and updated in place, so the script can be re-run safely.
"""
import argparse
import asyncio
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app.config import settings
from app.database import SessionLocal
from app.models.recipe import Recipe, RecipeTag
from app.models.user import User, UserRole
from app.services.auth import create_user
from app.services.image_service import save_image_from_url


def _img(photo_id: str) -> str:
    return f"https://images.unsplash.com/photo-{photo_id}?auto=format&fit=crop&w=1400&q=82"


def _steps(*steps: str) -> str:
    return "<ol>" + "".join(f"<li>{step}</li>" for step in steps) + "</ol>"


DEMO_RECIPES = [
    {
        "title": "Miso Salmon Grain Bowls",
        "description": "Sticky miso-glazed salmon, sesame rice, quick-pickled cucumber and a jammy egg — a 25-minute dinner that tastes like your favourite takeaway bowl.",
        "image_url": _img("1546069901-ba9599a7e63c"),
        "prep_time_minutes": 10, "cook_time_minutes": 15, "servings": 2,
        "difficulty": "Easy", "calories": 640,
        "tags": ["High protein", "Under 30", "Dinner"],
        "ingredients": [
            {"name": "short-grain rice", "quantity": 150, "unit": "g"},
            {"name": "salmon fillets (about 140g each)", "quantity": 2, "unit": None},
            {"name": "white miso paste", "quantity": 2, "unit": "tbsp"},
            {"name": "soy sauce", "quantity": 1, "unit": "tbsp"},
            {"name": "honey", "quantity": 1, "unit": "tbsp"},
            {"name": "toasted sesame oil", "quantity": 1, "unit": "tsp"},
            {"name": "baby cucumber, thinly sliced", "quantity": 1, "unit": None},
            {"name": "rice vinegar", "quantity": 1, "unit": "tsp"},
            {"name": "eggs", "quantity": 2, "unit": None},
            {"name": "sesame seeds", "quantity": 1, "unit": "tsp"},
            {"name": "spring onions, sliced", "quantity": 2, "unit": None},
        ],
        "instructions": _steps(
            "Rinse the rice until the water runs clear. Combine with 300ml cold water in a small pan, bring to a boil, then cover and cook on low for 12 minutes. Take off the heat and leave, still covered, for 5 minutes.",
            "Meanwhile, whisk the miso, soy sauce, honey and sesame oil with 2 tbsp water. Pat the salmon dry and season lightly.",
            "Place the salmon on a lined tray and brush generously with the glaze. Grill on high for 8–10 minutes, brushing again halfway, until sticky and just cooked through.",
            "Toss the cucumber with the rice vinegar and a pinch of salt. Soft-boil the eggs for 7 minutes, cool in iced water, then peel and halve.",
            "Fluff the rice into two bowls. Top with the salmon, cucumber, egg halves, sesame seeds and spring onions. Spoon any leftover glaze from the tray over the top and serve.",
        ),
        "source_url": None,
    },
    {
        "title": "One-Pot Harissa Butter Beans",
        "description": "Creamy butter beans in a smoky tomato sauce with lemon, spinach and cool yoghurt. A pantry dinner ready in 20 minutes.",
        "image_url": _img("1585937421612-70a008356fbe"),
        "prep_time_minutes": 5, "cook_time_minutes": 15, "servings": 4,
        "difficulty": "Easy", "calories": 410,
        "tags": ["Vegetarian", "One pot", "Under 30"],
        "ingredients": [
            {"name": "olive oil", "quantity": 2, "unit": "tbsp"},
            {"name": "red onion, finely sliced", "quantity": 1, "unit": None},
            {"name": "garlic cloves, sliced", "quantity": 3, "unit": None},
            {"name": "rose harissa", "quantity": 2, "unit": "tbsp"},
            {"name": "butter beans, drained", "quantity": 2, "unit": "x 400g tins"},
            {"name": "chopped tomatoes", "quantity": 1, "unit": "x 400g tin"},
            {"name": "vegetable stock", "quantity": 200, "unit": "ml"},
            {"name": "baby spinach", "quantity": 100, "unit": "g"},
            {"name": "lemon, zest and juice", "quantity": 1, "unit": None},
            {"name": "Greek yoghurt", "quantity": 100, "unit": "g"},
            {"name": "coriander, roughly chopped", "quantity": 1, "unit": "small bunch"},
        ],
        "instructions": _steps(
            "Warm the olive oil in a wide pan over a medium heat. Add the onion with a pinch of salt and cook for 5 minutes until soft and golden, stirring now and then.",
            "Stir in the garlic and harissa and cook for 1 minute, until the pan smells fragrant.",
            "Tip in the butter beans, tomatoes and stock. Simmer uncovered for 8–10 minutes, mashing a few beans against the side of the pan to thicken the sauce.",
            "Fold through the spinach and lemon zest until just wilted. Taste and season with salt, pepper and a squeeze of lemon.",
            "Spoon into bowls, swirl over the yoghurt, scatter with coriander and serve with warm flatbread.",
        ),
        "source_url": None,
    },
    {
        "title": "Brown Butter Miso Brownies",
        "description": "Fudgy-centred brownies with a salty-sweet miso edge and crackly top. Browned butter gives a toasted caramel note.",
        "image_url": _img("1606313564200-e75d5e30476c"),
        "prep_time_minutes": 20, "cook_time_minutes": 30, "servings": 16,
        "difficulty": "Medium", "calories": 320,
        "tags": ["Baking", "Vegetarian", "Make ahead"],
        "ingredients": [
            {"name": "unsalted butter", "quantity": 185, "unit": "g"},
            {"name": "dark chocolate (70%), chopped", "quantity": 185, "unit": "g"},
            {"name": "golden caster sugar", "quantity": 275, "unit": "g"},
            {"name": "large eggs", "quantity": 3, "unit": None},
            {"name": "white miso paste", "quantity": 1, "unit": "tbsp"},
            {"name": "plain flour", "quantity": 85, "unit": "g"},
            {"name": "cocoa powder", "quantity": 40, "unit": "g"},
            {"name": "white chocolate, chopped", "quantity": 50, "unit": "g"},
            {"name": "milk chocolate, chopped", "quantity": 50, "unit": "g"},
            {"name": "flaky sea salt", "quantity": 1, "unit": "pinch"},
        ],
        "instructions": _steps(
            "Heat the oven to 180°C / 160°C fan. Line a 20cm square tin with baking paper.",
            "Melt the butter in a small pan over a medium heat and keep cooking for 3–4 minutes until it smells nutty and turns golden brown. Take off the heat.",
            "Tip the dark chocolate into the hot butter and stir until completely melted and glossy. Stir in the miso, then leave to cool for 10 minutes.",
            "Whisk the eggs and sugar together for 3–4 minutes until thick, pale and doubled in volume. Fold in the chocolate mixture gently.",
            "Sift over the flour and cocoa, add a pinch of salt, and fold until just combined. Stir through most of the white and milk chocolate chunks.",
            "Scrape into the tin, level the top and scatter over the remaining chocolate and a little flaky salt. Bake for 25–30 minutes until the top is crackly and the centre has a gentle wobble.",
            "Leave to cool completely in the tin before lifting out and cutting into 16 squares.",
        ),
        "source_url": None,
    },
    {
        "title": "15-Minute Sesame Peanut Noodles",
        "description": "Slurpy rice noodles, crunchy veg and a creamy peanut-lime sauce. Your new emergency dinner.",
        "image_url": _img("1563379926898-05f4575a45d8"),
        "prep_time_minutes": 5, "cook_time_minutes": 10, "servings": 2,
        "difficulty": "Easy", "calories": 560,
        "tags": ["Under 30", "No cook", "Weeknight"],
        "ingredients": [
            {"name": "rice noodles", "quantity": 200, "unit": "g"},
            {"name": "smooth peanut butter", "quantity": 3, "unit": "tbsp"},
            {"name": "soy sauce", "quantity": 2, "unit": "tbsp"},
            {"name": "rice vinegar", "quantity": 1, "unit": "tbsp"},
            {"name": "sriracha", "quantity": 1, "unit": "tbsp"},
            {"name": "honey", "quantity": 1, "unit": "tsp"},
            {"name": "garlic clove, finely grated", "quantity": 1, "unit": None},
            {"name": "shelled edamame", "quantity": 150, "unit": "g"},
            {"name": "carrot, cut into thin ribbons", "quantity": 1, "unit": None},
            {"name": "spring onions, sliced", "quantity": 2, "unit": None},
            {"name": "sesame seeds", "quantity": 1, "unit": "tbsp"},
            {"name": "lime, cut into wedges", "quantity": 1, "unit": None},
        ],
        "instructions": _steps(
            "Cover the rice noodles with just-boiled water and leave for 5 minutes until tender but still bouncy. Drain and rinse briefly under cold water.",
            "Meanwhile, whisk the peanut butter, soy sauce, vinegar, sriracha, honey, garlic and 3 tbsp warm water until smooth and pourable.",
            "Blanch the edamame in boiling water for 2 minutes, then drain.",
            "Toss the noodles with the sauce, edamame and carrot ribbons until every strand is coated. Loosen with a splash of water if needed.",
            "Pile into bowls and finish with spring onions, sesame seeds and a squeeze of lime.",
        ),
        "source_url": None,
    },
    {
        "title": "Roasted Tomato & Ricotta Galette",
        "description": "A rustic, buttery free-form tart with jammy tomatoes, lemon ricotta and basil. No tin and no blind baking.",
        "image_url": _img("1565299624946-b28f40a0ae38"),
        "prep_time_minutes": 20, "cook_time_minutes": 35, "servings": 4,
        "difficulty": "Medium", "calories": 480,
        "tags": ["Vegetarian", "Weekend", "Baking"],
        "ingredients": [
            {"name": "all-butter puff pastry", "quantity": 320, "unit": "g"},
            {"name": "mixed tomatoes, halved", "quantity": 250, "unit": "g"},
            {"name": "ricotta", "quantity": 250, "unit": "g"},
            {"name": "finely grated Parmesan", "quantity": 30, "unit": "g"},
            {"name": "lemon, zest only", "quantity": 1, "unit": None},
            {"name": "egg, beaten", "quantity": 1, "unit": None},
            {"name": "olive oil", "quantity": 1, "unit": "tbsp"},
            {"name": "fresh basil leaves", "quantity": 1, "unit": "handful"},
            {"name": "flaky sea salt", "quantity": 1, "unit": "tsp"},
        ],
        "instructions": _steps(
            "Heat the oven to 200°C / 180°C fan. Roll the pastry out on a lined baking tray to a rough 30cm round, about 3mm thick.",
            "Mix the ricotta with the Parmesan, lemon zest, half the olive oil and a good pinch of salt and pepper.",
            "Spread the ricotta over the pastry, leaving a 4cm border. Arrange the tomatoes on top, cut-side up, and drizzle with the remaining oil.",
            "Fold the pastry border up and over the filling, pleating as you go. Brush the pastry with beaten egg and scatter salt over the tomatoes.",
            "Bake for 30–35 minutes until the pastry is deep golden and crisp and the tomatoes are jammy. Scatter with basil and serve warm.",
        ),
        "source_url": None,
    },
    {
        "title": "Lemon Ricotta Pancakes",
        "description": "Cloud-soft pancakes with bright lemon zest and a golden, lacy edge. Best eaten straight from the pan with berries.",
        "image_url": _img("1567620905732-2d1ec7ab7445"),
        "prep_time_minutes": 10, "cook_time_minutes": 15, "servings": 4,
        "difficulty": "Easy", "calories": 380,
        "tags": ["Vegetarian", "Weekend", "Breakfast"],
        "ingredients": [
            {"name": "ricotta", "quantity": 250, "unit": "g"},
            {"name": "large eggs, separated", "quantity": 3, "unit": None},
            {"name": "milk", "quantity": 120, "unit": "ml"},
            {"name": "plain flour", "quantity": 100, "unit": "g"},
            {"name": "baking powder", "quantity": 1, "unit": "tsp"},
            {"name": "golden caster sugar", "quantity": 2, "unit": "tbsp"},
            {"name": "lemon, zest only", "quantity": 1, "unit": None},
            {"name": "fine sea salt", "quantity": 1, "unit": "pinch"},
            {"name": "butter, for frying", "quantity": 20, "unit": "g"},
            {"name": "blueberries, to serve", "quantity": 1, "unit": "handful"},
            {"name": "maple syrup, to serve", "quantity": 4, "unit": "tbsp"},
        ],
        "instructions": _steps(
            "Whisk the ricotta, egg yolks, milk, flour, baking powder, sugar, lemon zest and salt in a large bowl until just combined.",
            "In a clean bowl, whisk the egg whites to soft peaks. Fold them into the batter in two additions — keep it light and don’t overmix.",
            "Warm a large non-stick frying pan over a medium-low heat and add a little butter. Drop in small ladlefuls of batter, spacing them apart.",
            "Cook for 2–3 minutes until bubbles appear on the surface, then flip and cook for 1–2 minutes more until puffed and golden.",
            "Keep warm while you cook the rest. Serve stacked with blueberries, extra lemon zest and a generous drizzle of maple syrup.",
        ),
        "source_url": None,
    },
    {
        "title": "Watermelon, Mint & Feta Salad",
        "description": "Juicy watermelon, salty feta, cool mint and a chilli-lime honey dressing. Summer on a platter with zero cooking.",
        "image_url": _img("1543353071-873f17a7a088"),
        "prep_time_minutes": 10, "cook_time_minutes": 0, "servings": 4,
        "difficulty": "Easy", "calories": 210,
        "tags": ["Vegetarian", "No cook", "Under 30"],
        "ingredients": [
            {"name": "cold watermelon, cut into chunks", "quantity": 700, "unit": "g"},
            {"name": "feta, broken into pieces", "quantity": 150, "unit": "g"},
            {"name": "mint, leaves picked", "quantity": 1, "unit": "small bunch"},
            {"name": "red onion, very finely sliced", "quantity": 1, "unit": None},
            {"name": "lime, zest and juice", "quantity": 1, "unit": None},
            {"name": "honey", "quantity": 1, "unit": "tbsp"},
            {"name": "red chilli, finely sliced", "quantity": 1, "unit": None},
            {"name": "olive oil", "quantity": 2, "unit": "tbsp"},
            {"name": "toasted pistachios, roughly chopped", "quantity": 2, "unit": "tbsp"},
        ],
        "instructions": _steps(
            "Whisk the lime zest and juice with the honey, olive oil and a pinch of salt in a small bowl.",
            "Arrange the watermelon on a large platter and scatter over the red onion, mint and most of the feta.",
            "Spoon over the dressing, then finish with the chilli, pistachios and the remaining feta. Serve straight away.",
        ),
        "source_url": None,
    },
    {
        "title": "Smashed Avocado & Jammy Egg Toast",
        "description": "Crunchy sourdough, limey avocado, jammy eggs and a hit of chilli crisp. The 15-minute breakfast that keeps you full.",
        "image_url": _img("1482049016688-2d3e1b311543"),
        "prep_time_minutes": 5, "cook_time_minutes": 10, "servings": 2,
        "difficulty": "Easy", "calories": 420,
        "tags": ["Vegetarian", "Breakfast", "Under 30"],
        "ingredients": [
            {"name": "large eggs", "quantity": 2, "unit": None},
            {"name": "thick slices sourdough", "quantity": 2, "unit": None},
            {"name": "ripe avocado", "quantity": 1, "unit": None},
            {"name": "lime, juice only", "quantity": 1, "unit": None},
            {"name": "chilli crisp or chilli oil", "quantity": 1, "unit": "tsp"},
            {"name": "rocket", "quantity": 1, "unit": "handful"},
            {"name": "toasted sesame seeds", "quantity": 1, "unit": "tsp"},
            {"name": "flaky sea salt", "quantity": 1, "unit": "pinch"},
        ],
        "instructions": _steps(
            "Bring a small pan of water to a boil, lower in the eggs and cook for 6½ minutes. Transfer to a bowl of cold water for a minute, then peel.",
            "Toast the sourdough until deeply golden and crisp at the edges.",
            "Scoop the avocado into a bowl, add the lime juice and a pinch of salt, and mash roughly with a fork — leave some texture.",
            "Spread the avocado over the toast, top with rocket and halve the eggs over the top. Finish with chilli crisp, sesame seeds and flaky salt.",
        ),
        "source_url": None,
    },
]


async def _resolve_cover(image_url: str, existing: str | None, download: bool) -> str:
    if not download:
        return existing or image_url
    if existing and existing.startswith("/uploads/"):
        filename = existing.split("/uploads/", 1)[1]
        if os.path.exists(os.path.join(settings.upload_dir, filename)):
            return existing
    stored = await save_image_from_url(image_url)
    return stored or existing or image_url


async def seed_demo(owner_username: str = "admin", download_images: bool = True) -> None:
    db = SessionLocal()
    try:
        owner = db.query(User).filter(User.username == owner_username).first()
        if not owner:
            owner = db.query(User).filter(User.role == UserRole.ADMIN).first()
        if not owner:
            owner = create_user(
                db,
                username="demo",
                email="demo@example.local",
                password="change-me-demo-password",
                role=UserRole.ADMIN,
            )
            print("Created demo admin user 'demo' (change its password before sharing this environment).")

        created = 0
        updated = 0
        for item in DEMO_RECIPES:
            existing = (
                db.query(Recipe)
                .filter(Recipe.title == item["title"], Recipe.created_by == owner.id)
                .first()
            )
            is_new = existing is None
            recipe = existing or Recipe(title=item["title"], created_by=owner.id)
            cover = await _resolve_cover(item["image_url"], recipe.cover_image if recipe else None, download_images)
            recipe.title = item["title"]
            recipe.description = item["description"]
            recipe.cover_image = cover
            recipe.prep_time_minutes = item["prep_time_minutes"]
            recipe.cook_time_minutes = item["cook_time_minutes"]
            recipe.servings = item["servings"]
            recipe.difficulty = item["difficulty"]
            recipe.calories = item["calories"]
            recipe.ingredients = item["ingredients"]
            recipe.instructions = item["instructions"]
            recipe.source_url = item["source_url"]
            recipe.is_private = False
            if is_new:
                db.add(recipe)
                db.flush()
            else:
                db.query(RecipeTag).filter(RecipeTag.recipe_id == recipe.id).delete()
            for tag in item["tags"]:
                db.add(RecipeTag(recipe_id=recipe.id, tag=tag))
            if is_new:
                created += 1
            else:
                updated += 1
            print(f"  {'created' if is_new else 'updated'}: {item['title']} ({cover})")

        db.commit()
        print(f"Seeded {len(DEMO_RECIPES)} demo recipes ({created} created, {updated} updated) for owner '{owner.username}'.")
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


def main() -> None:
    parser = argparse.ArgumentParser(description="Seed Hearth demo recipes with local cover images.")
    parser.add_argument("--owner", default="admin", help="Username that owns the demo recipes.")
    parser.add_argument("--no-images", action="store_true", help="Do not download cover images; use remote URLs.")
    args = parser.parse_args()
    asyncio.run(seed_demo(owner_username=args.owner, download_images=not args.no_images))


if __name__ == "__main__":
    main()
