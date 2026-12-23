## UX acceptance criteria (UI modernization)

These are the “done means done” criteria for the UI modernization work.

### Primary journeys (must pass on desktop + mobile)
- **Browse → detail → start cook mode**: from the Recipes catalog, a user can open a recipe and start Cook Mode in **≤ 2 taps/clicks**.
- **Resume cook mode**: if a user leaves and returns to a recipe, their cook progress (checked ingredients/steps) is **restored locally** on the same device.
- **Mobile navigation**: primary destinations are reachable with the thumb via **bottom navigation**; primary flows do **not** require opening a hamburger menu.
- **Guest experience**: guests can browse recipes and use Cook Mode without dead ends (clear prompts to sign in only when necessary).

### Clarity + structure
- **Recipes is the default home**: visiting `/` redirects to `/recipes`.
- **Create/Import is unified**: there is one top-level “Add recipe” entry that offers manual create and import-from-URL.
- **Meal Plans is secondary**: meal planning remains available (route retained), but is not a primary destination in mobile bottom navigation.

### Usability + accessibility (baseline)
- **Touch targets**: all interactive controls in primary flows meet **≥ 44px** minimum touch target on mobile.
- **Keyboard**: all primary flows are usable with keyboard navigation; focus is visible and logical.
- **Contrast**: text and controls meet WCAG AA contrast targets for normal text wherever practical.

### Performance + polish (baseline)
- **No runtime style duplication**: shared styles are not repeatedly injected per page render (remove `<style>{sharedStyles}</style>` pattern).
- **No layout shift in primary flows**: images and major sections reserve space to avoid jarring jumps.

