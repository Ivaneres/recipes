# Recipe app — clickable UI prototypes

Open **`index.html`** in a browser to compare the three app concepts, **`categories.html`** for the dedicated **Categories page** prototype pack, or **`groups.html`** for the **Recipe groups** journey map and prototypes.

| File | Concept | Direction |
| --- | --- | --- |
| `index.html` | Overview | Comparison and testing notes for the app concepts |
| `categories.html` | Categories pack | Side-by-side comparison of the three categories-page approaches |
| `groups.html` | Recipe groups pack | User-journey map + comparison for personal recipe groups ("playlists for recipes") |
| `hearth.html` | Hearth | Warm editorial: cream + terracotta, serif type, featured dish |
| `mise.html` | Mise | Bold dark app: charcoal + electric lime, high contrast, shortcut tiles |
| `sage.html` | Sage | Calm utility: sage + ivory, desktop sidebar, horizontal recipe cards |

`data.js` holds the 8 original demo recipes; `category-data.js` adds the categories taxonomy plus 28 lightweight recipes (bringing the shared library to **36 recipes**, all with ingredients, steps and photos). `groups-data.js` adds the three seeded groups and starter templates used by the recipe-groups feature. `previews/` holds the screenshots used on the overview pages.

## Recipe groups prototypes

Each of the three prototypes has a working **Groups** feature in its own voice, plus a home-page strip and add-to-group controls on recipe cards and recipe detail pages. `groups.html` maps the full six-stage user journey (discover → create → capture → curate → cook → return) with deep links into every stage.

| Prototype | Metaphor | Direct links |
| --- | --- | --- |
| Hearth | **Collections** — editorial collection cards, recipe grid with drag-to-reorder, edit/delete beside the title & note | `hearth.html#/groups` · `#/groups/xmas-dinner` |
| Mise | **Playlists** — explicit Spotify metaphor; tracklist rows, "Play all" queue, next-in-playlist on cook finish | `mise.html#/groups` · `#/groups/easy-workweek-dinners` |
| Sage | **Shelves** — calm split workspace; shelf on the left, inline searchable library on the right, stat strip | `sage.html#/groups` · `#/groups/challenging-bakes` |

What works in every prototype's groups feature:

- **Seeded + persistent:** three starter groups (Christmas dinner ideas, Challenging bakes, Easy workweek dinners) live in `localStorage` per prototype (`hearth-collections`, `mise-playlists`, `sage-shelves`); reset via the buttons on `groups.html` or DevTools.
- **Create / edit / delete:** name + optional note, duplicate-name guard, suggested name chips, delete confirmation that keeps recipes. Mise and Sage offer starter templates on an empty page; Hearth keeps a plain empty state with a New collection action.
- **Capture from anywhere:** group icon on every recipe card, "Add to …" button on recipe detail, checklist sheet with instant toggles and "New group with this recipe".
- **Curate:** reorder recipes (Hearth uses drag-and-drop cards; Mise and Sage use move controls), remove from group without deleting the recipe, cook-state shown on each recipe, progress and counts update live. Hearth's edit/delete controls sit with the collection title and note; add recipes sits with the recipe grid.
- **Cooking:** Mise and Sage offer cook-through queues (finishing a recipe offers the next one in the group). Hearth deliberately keeps cooking per-recipe — cooking a whole list start-to-finish belongs to meal plans.
- **No account wall:** groups work as a guest, matching the rest of the prototypes; the journey page notes where account sync/sharing would slot in for production.

## Categories page prototypes (refined after feedback)

The chosen direction is **Mise’s large-photo tiled layout, rebuilt in Hearth’s warm editorial style** so it matches the pages already in production.

| Prototype | Direction | Direct links |
| --- | --- | --- |
| Hearth | **Recommended · production style** — simple six-tile overview and category pages in the live app’s cream/terracotta/serif styling | `hearth.html#/categories` · `#/categories/dinners` · `#/categories/baking` |
| Mise | **Dark original** — the same simplified structure and content in charcoal + lime | `mise.html#/categories` · `#/categories/dinners` · `#/categories/baking` |
| Sage | **Earlier exploration** — the more detailed “kitchen atlas” split directory, kept for reference | `sage.html#/categories` |

What the simplified Hearth and Mise category pages do:

- **Overview** at `#/categories`: one heading — “What are you cooking?” — followed by six large photo tiles (Dinner, Breakfast, Baking, Salads, Soups & Stews, Snacks). Each tile shows only a photo, its name and an arrow. No hero text, stats panel, descriptions, counts, averages, tags or need-based shortcut grid.
- **Category page** at `#/categories/<category>`: a compact photo banner with the category name, up to four filters that actually change the list, then the standard recipe cards, with a single “All categories” link at the bottom. No stats, long copy, top-rated callout or count badges.
- **Filters** use plain labels without counts: Under 30 min, Meat-free, High protein, One pot, Make ahead, No cook, Weekend. Filters matching every recipe in a category are omitted.
- All recipe cards link to the existing detail and cook-mode flows; new demo recipes are fully cookable too.
- Mobile layouts and bottom navigation include Categories / Browse.
- Sage keeps its earlier full atlas implementation (preview directory, search, cross-index and need pages).

## App prototype features (unchanged)

- Opens directly on the recipe catalogue as a guest (no login wall, no "browse recipes" step).
- Search, filter chips, favourites, and a "Surprise me" pick (Sage).
- Recipe detail with ingredient scaling (0.5x / 1x / 2x) and step timers listed.
- Direct **Cook** action on every recipe card, featured card, and detail page.
- Cook mode: step navigation, ingredient checklist, live step timer, jump-to-step, completion screen.
- Progress (ingredients, completed steps, current step) saves to `localStorage` and resumes after refresh via the home **Resume** strip and card buttons.
- Mobile bottom navigation; guest sign-in sheet with a "keep browsing as guest" escape; simple Add and Meal Plan views.

## Notes

- Demo photos are loaded from Unsplash; internet access is needed for images.
- Guest state, favourites and cook progress are client-side only. Nothing is sent to the existing FastAPI backend.
- Categories in these prototypes are a curated guide layer defined in `category-data.js`. The production app currently has free-form tags rather than a dedicated category field, so the taxonomy will need an owned home (a section field or curated collections) before this is ported.
- To reset a prototype's state, clear its `localStorage` keys in DevTools (prefixes: `hearth-`, `mise-`, `sage-`, and `proto-cook-` for shared cook progress). The `groups.html` walkthrough also has one-click reset buttons for the three group stores.
- Groups in these prototypes are client-side only. In the production app they'll need an owned data model (e.g. `groups` + ordered `group_recipes` join table, scoped to user) and API routes; recipes remain global.
