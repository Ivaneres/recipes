# Recipe app — clickable UI prototypes

Open **`index.html`** in a browser to compare the three concepts. Each prototype is a plain HTML file with no build step.

| File | Concept | Direction |
| --- | --- | --- |
| `index.html` | Overview | Side-by-side comparison and testing notes |
| `hearth.html` | Hearth | Warm editorial: cream + terracotta, serif type, featured dish |
| `mise.html` | Mise | Bold dark app: charcoal + electric lime, high contrast, shortcut tiles |
| `sage.html` | Sage | Calm utility: sage + ivory, desktop sidebar, horizontal recipe cards |

`data.js` holds the shared demo recipes; `previews/` holds the screenshots used on the overview page.

## What works in every prototype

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
- To reset a prototype's state, clear its `localStorage` keys in DevTools (prefixes: `hearth-`, `mise-`, `sage-`, and `proto-cook-` for shared cook progress).
