/* Shared demo content for the clickable UI prototypes. */
const IMG = (id, w = 1000) =>
  `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${w}&q=82`;

const RECIPES = [
  {
    id: 'miso-salmon',
    title: 'Miso Salmon Grain Bowls',
    short: 'Sticky glazed salmon, sesame rice, quick-pickled cucumber and a jammy egg.',
    description:
      'A 25-minute dinner that tastes like your favourite takeaway bowl. The miso-honey glaze caramelises under the grill while the rice steams away — one tray, one pan, almost no washing up.',
    image: IMG('1546069901-ba9599a7e63c', 1400),
    cardImage: IMG('1546069901-ba9599a7e63c', 800),
    totalTime: 25, prep: 10, cook: 15, servings: 2,
    difficulty: 'Easy', category: 'Dinner',
    tags: ['High protein', 'Weeknight', 'Under 30'],
    rating: 4.8, reviews: 24, calories: 640, featured: true,
    ingredients: [
      { amount: 150, unit: 'g', name: 'short-grain rice' },
      { amount: 2, unit: '', name: 'salmon fillets (about 140g each)' },
      { amount: 2, unit: 'tbsp', name: 'white miso paste' },
      { amount: 1, unit: 'tbsp', name: 'soy sauce' },
      { amount: 1, unit: 'tbsp', name: 'honey' },
      { amount: 1, unit: 'tsp', name: 'toasted sesame oil' },
      { amount: 1, unit: '', name: 'baby cucumber, thinly sliced' },
      { amount: 1, unit: 'tsp', name: 'rice vinegar' },
      { amount: 2, unit: '', name: 'eggs' },
      { amount: 1, unit: 'tsp', name: 'sesame seeds' },
      { amount: 2, unit: '', name: 'spring onions, sliced' },
    ],
    steps: [
      { text: 'Rinse the rice until the water runs clear. Combine with 300ml cold water in a small pan, bring to a boil, then cover and cook on low for 12 minutes. Take off the heat and leave, still covered, for 5 minutes.', timer: 12 },
      { text: 'Meanwhile, whisk the miso, soy sauce, honey and sesame oil with 2 tbsp water. Pat the salmon dry and season lightly.' },
      { text: 'Place the salmon on a lined tray and brush generously with the glaze. Grill on high for 8–10 minutes, brushing again halfway, until sticky and just cooked through.', timer: 8 },
      { text: 'Toss the cucumber with the rice vinegar and a pinch of salt. Soft-boil the eggs for 7 minutes, cool in iced water, then peel and halve.', timer: 7 },
      { text: 'Fluff the rice into two bowls. Top with the salmon, cucumber, egg halves, sesame seeds and spring onions. Spoon any leftover glaze from the tray over the top and serve.' },
    ],
    tip: 'Swapping salmon for thick slices of firm tofu works beautifully — add 2 extra minutes under the grill.',
  },
  {
    id: 'harissa-beans',
    title: 'One-Pot Harissa Butter Beans',
    short: 'Creamy beans in a smoky tomato sauce with lemon, spinach and cool yoghurt.',
    description:
      'The pantry dinner we make on repeat. A tin of butter beans becomes silky and rich in a rose-harissa tomato sauce — ready in 20 minutes and made for mopping up with warm flatbread.',
    image: IMG('1585937421612-70a008356fbe', 1400),
    cardImage: IMG('1585937421612-70a008356fbe', 800),
    totalTime: 20, prep: 5, cook: 15, servings: 4,
    difficulty: 'Easy', category: 'Dinner',
    tags: ['Vegetarian', 'One pot', 'Under 30'],
    rating: 4.9, reviews: 41, calories: 410, featured: false,
    ingredients: [
      { amount: 2, unit: 'tbsp', name: 'olive oil' },
      { amount: 1, unit: '', name: 'red onion, finely sliced' },
      { amount: 3, unit: '', name: 'garlic cloves, sliced' },
      { amount: 2, unit: 'tbsp', name: 'rose harissa' },
      { amount: 2, unit: 'x 400g tins', name: 'butter beans, drained' },
      { amount: 1, unit: 'x 400g tin', name: 'chopped tomatoes' },
      { amount: 200, unit: 'ml', name: 'vegetable stock' },
      { amount: 100, unit: 'g', name: 'baby spinach' },
      { amount: 1, unit: '', name: 'lemon, zest and juice' },
      { amount: 100, unit: 'g', name: 'Greek yoghurt' },
      { amount: 1, unit: 'small bunch', name: 'coriander, roughly chopped' },
    ],
    steps: [
      { text: 'Warm the olive oil in a wide pan over a medium heat. Add the onion with a pinch of salt and cook for 5 minutes until soft and golden, stirring now and then.', timer: 5 },
      { text: 'Stir in the garlic and harissa and cook for 1 minute, until the pan smells fragrant.' },
      { text: 'Tip in the butter beans, tomatoes and stock. Simmer uncovered for 8–10 minutes, mashing a few beans against the side of the pan to thicken the sauce.', timer: 8 },
      { text: 'Fold through the spinach and lemon zest until just wilted. Taste and season with salt, pepper and a squeeze of lemon.' },
      { text: 'Spoon into bowls, swirl over the yoghurt, scatter with coriander and serve with warm flatbread.' },
    ],
    tip: 'No rose harissa? Use 1 tbsp regular harissa plus 1 tsp smoked paprika.',
  },
  {
    id: 'brownies',
    title: 'Brown Butter Miso Brownies',
    short: 'Fudgy-centred brownies with a salty-sweet miso edge and crackly top.',
    description:
      'A deeply chocolatey traybake with a whisper of white miso that makes the flavour rounder, not savoury. Browned butter gives it a toasted, caramel note and the centre stays squidgy for days.',
    image: IMG('1606313564200-e75d5e30476c', 1400),
    cardImage: IMG('1606313564200-e75d5e30476c', 800),
    totalTime: 50, prep: 20, cook: 30, servings: 16,
    difficulty: 'Medium', category: 'Baking',
    tags: ['Baking', 'Make ahead', 'Vegetarian'],
    rating: 4.9, reviews: 58, calories: 320, featured: false,
    ingredients: [
      { amount: 185, unit: 'g', name: 'unsalted butter' },
      { amount: 185, unit: 'g', name: 'dark chocolate (70%), chopped' },
      { amount: 275, unit: 'g', name: 'golden caster sugar' },
      { amount: 3, unit: '', name: 'large eggs' },
      { amount: 1, unit: 'tbsp', name: 'white miso paste' },
      { amount: 85, unit: 'g', name: 'plain flour' },
      { amount: 40, unit: 'g', name: 'cocoa powder' },
      { amount: 50, unit: 'g', name: 'white chocolate, chopped' },
      { amount: 50, unit: 'g', name: 'milk chocolate, chopped' },
      { amount: 1, unit: 'pinch', name: 'flaky sea salt' },
    ],
    steps: [
      { text: 'Heat the oven to 180°C / 160°C fan. Line a 20cm square tin with baking paper.' },
      { text: 'Melt the butter in a small pan over a medium heat and keep cooking for 3–4 minutes until it smells nutty and turns golden brown. Take off the heat.', timer: 3 },
      { text: 'Tip the dark chocolate into the hot butter and stir until completely melted and glossy. Stir in the miso, then leave to cool for 10 minutes.', timer: 10 },
      { text: 'Whisk the eggs and sugar together for 3–4 minutes until thick, pale and doubled in volume. Fold in the chocolate mixture gently.' },
      { text: 'Sift over the flour and cocoa, add a pinch of salt, and fold until just combined. Stir through most of the white and milk chocolate chunks.' },
      { text: 'Scrape into the tin, level the top and scatter over the remaining chocolate and a little flaky salt. Bake for 25–30 minutes until the top is crackly and the centre has a gentle wobble.', timer: 25 },
      { text: 'Leave to cool completely in the tin before lifting out and cutting into 16 squares. Keeps in an airtight tin for 4 days.' },
    ],
    tip: 'For the cleanest slices, chill the cooled brownies for 30 minutes before cutting.',
  },
  {
    id: 'peanut-noodles',
    title: '15-Minute Sesame Peanut Noodles',
    short: 'Slurpy rice noodles, crunchy veg and a creamy peanut-lime sauce.',
    description:
      'Your new emergency dinner. The sauce comes together in the time it takes the noodles to soak, and you can use whatever crunchy vegetables are hiding in the fridge.',
    image: IMG('1563379926898-05f4575a45d8', 1400),
    cardImage: IMG('1563379926898-05f4575a45d8', 800),
    totalTime: 15, prep: 5, cook: 10, servings: 2,
    difficulty: 'Easy', category: 'Dinner',
    tags: ['Under 30', 'No oven', 'Weeknight'],
    rating: 4.7, reviews: 33, calories: 560, featured: false,
    ingredients: [
      { amount: 200, unit: 'g', name: 'rice noodles' },
      { amount: 3, unit: 'tbsp', name: 'smooth peanut butter' },
      { amount: 2, unit: 'tbsp', name: 'soy sauce' },
      { amount: 1, unit: 'tbsp', name: 'rice vinegar' },
      { amount: 1, unit: 'tbsp', name: 'sriracha' },
      { amount: 1, unit: 'tsp', name: 'honey' },
      { amount: 1, unit: '', name: 'garlic clove, finely grated' },
      { amount: 150, unit: 'g', name: 'shelled edamame' },
      { amount: 1, unit: '', name: 'carrot, cut into thin ribbons' },
      { amount: 2, unit: '', name: 'spring onions, sliced' },
      { amount: 1, unit: 'tbsp', name: 'sesame seeds' },
      { amount: 1, unit: '', name: 'lime, cut into wedges' },
    ],
    steps: [
      { text: 'Cover the rice noodles with just-boiled water and leave for 5 minutes until tender but still bouncy. Drain and rinse briefly under cold water.', timer: 5 },
      { text: 'Meanwhile, whisk the peanut butter, soy sauce, vinegar, sriracha, honey, garlic and 3 tbsp warm water until smooth and pourable.' },
      { text: 'Blanch the edamame in boiling water for 2 minutes, then drain.', timer: 2 },
      { text: 'Toss the noodles with the sauce, edamame and carrot ribbons until every strand is coated. Loosen with a splash of water if needed.' },
      { text: 'Pile into bowls and finish with spring onions, sesame seeds and a squeeze of lime.' },
    ],
    tip: 'The sauce thickens as it sits — keep a small glass of warm water nearby to loosen leftovers.',
  },
  {
    id: 'galette',
    title: 'Roasted Tomato & Ricotta Galette',
    short: 'A rustic, buttery free-form tart with jammy tomatoes, lemon ricotta and basil.',
    description:
      'Effortlessly impressive. A rough puff pastry base is piled with lemony ricotta and slow-roasted tomatoes, then folded over — no tin, no blind baking, no fuss.',
    image: IMG('1565299624946-b28f40a0ae38', 1400),
    cardImage: IMG('1565299624946-b28f40a0ae38', 800),
    totalTime: 55, prep: 20, cook: 35, servings: 4,
    difficulty: 'Medium', category: 'Baking',
    tags: ['Vegetarian', 'Weekend', 'Baking'],
    rating: 4.7, reviews: 19, calories: 480, featured: false,
    ingredients: [
      { amount: 320, unit: 'g', name: 'all-butter puff pastry' },
      { amount: 250, unit: 'g', name: 'mixed tomatoes, halved' },
      { amount: 250, unit: 'g', name: 'ricotta' },
      { amount: 30, unit: 'g', name: 'finely grated Parmesan' },
      { amount: 1, unit: '', name: 'lemon, zest only' },
      { amount: 1, unit: '', name: 'egg, beaten' },
      { amount: 1, unit: 'tbsp', name: 'olive oil' },
      { amount: 1, unit: 'handful', name: 'fresh basil leaves' },
      { amount: 1, unit: 'tsp', name: 'flaky sea salt' },
    ],
    steps: [
      { text: 'Heat the oven to 200°C / 180°C fan. Roll the pastry out on a lined baking tray to a rough 30cm round, about 3mm thick.' },
      { text: 'Mix the ricotta with the Parmesan, lemon zest, half the olive oil and a good pinch of salt and pepper.' },
      { text: 'Spread the ricotta over the pastry, leaving a 4cm border. Arrange the tomatoes on top, cut-side up, and drizzle with the remaining oil.' },
      { text: 'Fold the pastry border up and over the filling, pleating as you go. Brush the pastry with beaten egg and scatter salt over the tomatoes.' },
      { text: 'Bake for 30–35 minutes until the pastry is deep golden and crisp and the tomatoes are jammy. Scatter with basil and serve warm.', timer: 30 },
    ],
    tip: 'Serve with a sharply dressed rocket salad to cut through the buttery pastry.',
  },
  {
    id: 'pancakes',
    title: 'Lemon Ricotta Pancakes',
    short: 'Cloud-soft pancakes with bright lemon zest and a golden, lacy edge.',
    description:
      'Whipped egg whites and creamy ricotta make these pancakes impossibly light. They come together in one bowl and are best eaten straight from the pan with maple syrup and berries.',
    image: IMG('1567620905732-2d1ec7ab7445', 1400),
    cardImage: IMG('1567620905732-2d1ec7ab7445', 800),
    totalTime: 25, prep: 10, cook: 15, servings: 4,
    difficulty: 'Easy', category: 'Breakfast',
    tags: ['Vegetarian', 'Weekend', 'Under 30'],
    rating: 4.8, reviews: 37, calories: 380, featured: false,
    ingredients: [
      { amount: 250, unit: 'g', name: 'ricotta' },
      { amount: 3, unit: '', name: 'large eggs, separated' },
      { amount: 120, unit: 'ml', name: 'milk' },
      { amount: 100, unit: 'g', name: 'plain flour' },
      { amount: 1, unit: 'tsp', name: 'baking powder' },
      { amount: 2, unit: 'tbsp', name: 'golden caster sugar' },
      { amount: 1, unit: '', name: 'lemon, zest only' },
      { amount: 1, unit: 'pinch', name: 'fine sea salt' },
      { amount: 20, unit: 'g', name: 'butter, for frying' },
      { amount: 1, unit: 'handful', name: 'blueberries, to serve' },
      { amount: 4, unit: 'tbsp', name: 'maple syrup, to serve' },
    ],
    steps: [
      { text: 'Whisk the ricotta, egg yolks, milk, flour, baking powder, sugar, lemon zest and salt in a large bowl until just combined.' },
      { text: 'In a clean bowl, whisk the egg whites to soft peaks. Fold them into the batter in two additions — keep it light and don’t overmix.' },
      { text: 'Warm a large non-stick frying pan over a medium-low heat and add a little butter. Drop in small ladlefuls of batter, spacing them apart.' },
      { text: 'Cook for 2–3 minutes until bubbles appear on the surface, then flip and cook for 1–2 minutes more until puffed and golden.', timer: 2 },
      { text: 'Keep warm while you cook the rest. Serve stacked with blueberries, extra lemon zest and a generous drizzle of maple syrup.' },
    ],
    tip: 'No ricotta? Blend 200g full-fat cottage cheese until smooth for an equally fluffy pancake.',
  },
  {
    id: 'watermelon-salad',
    title: 'Watermelon, Mint & Feta Salad',
    short: 'Juicy watermelon, salty feta, cool mint and a chilli-lime honey dressing.',
    description:
      'The fastest thing you can put on a table that still feels like a celebration. Sweet, salty, spicy and crunchy — it is summer on a platter and needs zero cooking.',
    image: IMG('1543353071-873f17a7a088', 1400),
    cardImage: IMG('1543353071-873f17a7a088', 800),
    totalTime: 10, prep: 10, cook: 0, servings: 4,
    difficulty: 'Easy', category: 'Salads',
    tags: ['Vegetarian', 'No cook', 'Under 15'],
    rating: 4.6, reviews: 18, calories: 210, featured: false,
    ingredients: [
      { amount: 700, unit: 'g', name: 'cold watermelon, cut into chunks' },
      { amount: 150, unit: 'g', name: 'feta, broken into pieces' },
      { amount: 1, unit: 'small bunch', name: 'mint, leaves picked' },
      { amount: 1, unit: '', name: 'red onion, very finely sliced' },
      { amount: 1, unit: '', name: 'lime, zest and juice' },
      { amount: 1, unit: 'tbsp', name: 'honey' },
      { amount: 1, unit: '', name: 'red chilli, finely sliced' },
      { amount: 2, unit: 'tbsp', name: 'olive oil' },
      { amount: 2, unit: 'tbsp', name: 'toasted pistachios, roughly chopped' },
    ],
    steps: [
      { text: 'Whisk the lime zest and juice with the honey, olive oil and a pinch of salt in a small bowl.' },
      { text: 'Arrange the watermelon on a large platter and scatter over the red onion, mint and most of the feta.' },
      { text: 'Spoon over the dressing, then finish with the chilli, pistachios and the remaining feta. Serve straight away.' },
    ],
    tip: 'Salting the watermelon 5 minutes before serving makes it even juicier.',
  },
  {
    id: 'avocado-toast',
    title: 'Smashed Avocado & Jammy Egg Toast',
    short: 'Crunchy sourdough, limey avocado, jammy eggs and a hit of chilli crisp.',
    description:
      'The 15-minute breakfast that actually keeps you full. Soft-centred eggs, creamy avocado and a slick of chilli oil on properly toasted sourdough.',
    image: IMG('1482049016688-2d3e1b311543', 1400),
    cardImage: IMG('1482049016688-2d3e1b311543', 800),
    totalTime: 15, prep: 5, cook: 10, servings: 2,
    difficulty: 'Easy', category: 'Breakfast',
    tags: ['Vegetarian', 'Breakfast', 'Under 30'],
    rating: 4.7, reviews: 22, calories: 420, featured: false,
    ingredients: [
      { amount: 2, unit: '', name: 'large eggs' },
      { amount: 2, unit: 'thick slices', name: 'sourdough' },
      { amount: 1, unit: '', name: 'ripe avocado' },
      { amount: 1, unit: '', name: 'lime, juice only' },
      { amount: 1, unit: 'tsp', name: 'chilli crisp or chilli oil' },
      { amount: 1, unit: 'handful', name: 'rocket' },
      { amount: 1, unit: 'tsp', name: 'toasted sesame seeds' },
      { amount: 1, unit: 'pinch', name: 'flaky sea salt' },
    ],
    steps: [
      { text: 'Bring a small pan of water to a boil, lower in the eggs and cook for 6½ minutes. Transfer to a bowl of cold water for a minute, then peel.', timer: 6 },
      { text: 'Toast the sourdough until deeply golden and crisp at the edges.' },
      { text: 'Scoop the avocado into a bowl, add the lime juice and a pinch of salt, and mash roughly with a fork — leave some texture.' },
      { text: 'Spread the avocado over the toast, top with rocket and halve the eggs over the top. Finish with chilli crisp, sesame seeds and flaky salt.' },
    ],
    tip: 'Prefer your eggs fully set? Cook them for 8 minutes instead.',
  },
];

/* ---------- Small shared helpers ---------- */
function formatAmount(n) {
  if (n == null) return '';
  if (n % 1 === 0) return String(n);
  return String(Math.round(n * 100) / 100);
}
function ingredientLine(ing, scale = 1) {
  const a = ing.amount != null ? formatAmount(ing.amount * scale) : '';
  return [a, ing.unit, ing.name].filter(Boolean).join(' ');
}
function getRecipe(id) {
  return RECIPES.find((r) => r.id === id);
}
function progressKey(id) { return `proto-cook-${id}`; }
function loadProgress(id) {
  try {
    return JSON.parse(localStorage.getItem(progressKey(id)) || 'null');
  } catch (e) { return null; }
}
function saveProgress(id, data) {
  try { localStorage.setItem(progressKey(id), JSON.stringify({ ...data, updatedAt: Date.now() })); } catch (e) {}
}
function clearProgress(id) {
  try { localStorage.removeItem(progressKey(id)); } catch (e) {}
}

