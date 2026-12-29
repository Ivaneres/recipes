/* Categories prototype data: a curated guide to the library, layered on top of data.js.
   Loaded after data.js; extends RECIPES with 28 lightweight, fully cookable demo recipes
   so the categories page can be evaluated against a 36-recipe library. */

const CAT_IMG = (id, w = 1000) =>
  `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${w}&q=82`;

function extraRecipe(o) {
  const prep = o.prep != null ? o.prep : Math.round(o.totalTime / 2);
  const cook = o.cook != null ? o.cook : Math.max(0, o.totalTime - prep);
  return {
    id: o.id,
    title: o.title,
    short: o.short,
    description: o.description || o.short,
    image: CAT_IMG(o.photo, 1400),
    cardImage: CAT_IMG(o.photo, 800),
    totalTime: o.totalTime,
    prep,
    cook,
    servings: o.servings,
    difficulty: o.difficulty,
    category: o.category,
    chapterId: o.chapterId,
    cuisine: o.cuisine || '',
    tags: o.tags,
    rating: o.rating,
    reviews: o.reviews,
    calories: o.calories,
    featured: false,
    ingredients: (o.ingredients || []).map((name) => ({ amount: null, unit: '', name })),
    steps: (o.steps || []).map((s) => (typeof s === 'string' ? { text: s } : s)),
    tip: o.tip || '',
  };
}

const CATEGORY_EXTRAS = [
  /* ---------- Breakfast & Brunch ---------- */
  extraRecipe({
    id: 'shakshuka', title: "Shakshuka with Feta & Za'atar",
    short: 'Eggs gently poached in a smoky, spiced tomato and pepper sauce, finished with feta and herbs.',
    photo: '1504754524776-8f4f37790ca0', totalTime: 25, prep: 10, cook: 15, servings: 2,
    difficulty: 'Easy', category: 'Breakfast', chapterId: 'breakfast', cuisine: 'Middle Eastern',
    tags: ['Vegetarian', 'Under 30', 'High protein', 'Breakfast'], rating: 4.8, reviews: 28, calories: 390,
    ingredients: ['2 tbsp olive oil', '1 red onion, sliced', '1 red pepper, sliced', '2 garlic cloves, crushed', '1 tsp smoked paprika', '1 tsp ground cumin', '1 x 400g tin chopped tomatoes', '4 large eggs', '80g feta, crumbled', '1 tbsp za’atar', 'Small handful of parsley'],
    steps: [
      'Warm the oil in a wide frying pan over a medium heat. Cook the onion and pepper for 8 minutes until soft and sweet.',
      { text: 'Stir in the garlic, paprika and cumin and cook for 1 minute, then tip in the tomatoes and simmer for 5 minutes.', timer: 5 },
      'Make four hollows in the sauce and crack an egg into each. Cover and cook for 5–6 minutes until the whites are set but the yolks are still runny.',
      'Scatter over the feta, za’atar and parsley. Serve straight from the pan with warm flatbread.',
    ],
    tip: 'Use a pan with a lid that fits snugly — the trapped steam sets the egg whites evenly.',
  }),
  extraRecipe({
    id: 'overnight-oats', title: 'Roasted Strawberry Overnight Oats',
    short: 'Creamy vanilla oats topped with jammy roasted strawberries and toasted almonds. No cooking required.',
    photo: '1571748982800-fa51082c2224', totalTime: 10, prep: 10, cook: 0, servings: 2,
    difficulty: 'Easy', category: 'Breakfast', chapterId: 'breakfast', cuisine: 'Nordic',
    tags: ['Vegetarian', 'No cook', 'Make ahead', 'Under 30', 'Breakfast'], rating: 4.6, reviews: 14, calories: 320,
    ingredients: ['100g rolled oats', '250ml oat milk', '2 tbsp Greek yoghurt', '1 tsp vanilla extract', '1 tbsp maple syrup', '150g strawberries, halved', '1 tbsp flaked almonds'],
    steps: [
      'Stir the oats, oat milk, yoghurt, vanilla and maple syrup together in a bowl or jar.',
      'Cover and chill overnight, or for at least 4 hours, until the oats are plump and creamy.',
      'Toss the strawberries with a teaspoon of maple syrup and roast at 200°C for 10 minutes until jammy, or warm them quickly in a small pan.',
      'Spoon the oats into bowls, top with the warm strawberries and toasted almonds, and serve.',
    ],
    tip: 'Make a double batch of the oat base on Sunday and keep it in the fridge for grab-and-go breakfasts.',
  }),
  extraRecipe({
    id: 'french-toast', title: 'Brioche French Toast with Blueberries',
    short: 'Golden, custardy slices of brioche with warm blueberries and a dusting of icing sugar.',
    photo: '1484723091739-30a097e8f929', totalTime: 20, prep: 10, cook: 10, servings: 4,
    difficulty: 'Easy', category: 'Breakfast', chapterId: 'breakfast', cuisine: 'American',
    tags: ['Vegetarian', 'Weekend', 'Breakfast'], rating: 4.8, reviews: 31, calories: 460,
    ingredients: ['4 thick slices brioche', '3 large eggs', '120ml whole milk', '1 tsp vanilla extract', '1/2 tsp ground cinnamon', '20g butter', '150g blueberries', '2 tbsp maple syrup', 'Icing sugar, to dust'],
    steps: [
      'Whisk the eggs, milk, vanilla and cinnamon in a shallow dish.',
      'Soak each brioche slice for 20 seconds on each side until lightly saturated but not falling apart.',
      'Melt half the butter in a large non-stick pan over a medium heat. Fry the slices for 2–3 minutes per side until deep golden.',
      { text: 'Warm the blueberries and maple syrup in a small pan for 3 minutes until glossy and syrupy.', timer: 3 },
      'Pile the toast onto plates, spoon over the blueberries and finish with a little icing sugar.',
    ],
    tip: 'Slightly stale brioche absorbs the custard better than fresh bread.',
  }),
  extraRecipe({
    id: 'breakfast-tacos', title: 'Crispy Potato & Egg Breakfast Tacos',
    short: 'Crisp golden potatoes, soft scrambled eggs and salsa verde tucked into warm tortillas.',
    photo: '1533089860892-a7c6f0a88666', totalTime: 20, prep: 8, cook: 12, servings: 4,
    difficulty: 'Easy', category: 'Breakfast', chapterId: 'breakfast', cuisine: 'Mexican',
    tags: ['Vegetarian', 'Under 30', 'High protein', 'Breakfast'], rating: 4.7, reviews: 18, calories: 410,
    ingredients: ['400g baby potatoes, cubed', '2 tbsp olive oil', '6 large eggs', '8 small corn tortillas', '100g salsa verde', '1 avocado, sliced', 'Small handful of coriander', '1 lime, in wedges'],
    steps: [
      'Heat the oil in a large frying pan and fry the potatoes with a pinch of salt for 10 minutes until crisp and golden, turning now and then.',
      'Whisk the eggs with a pinch of salt. Push the potatoes to one side of the pan, lower the heat and scramble the eggs gently until just set.',
      'Warm the tortillas in a dry pan for 20 seconds each side.',
      'Fill with potatoes and eggs, then top with salsa verde, avocado, coriander and a squeeze of lime.',
    ],
    tip: 'Par-boil the potatoes the night before and they will crisp up in half the time.',
  }),

  /* ---------- Weeknight & Weekend Dinners ---------- */
  extraRecipe({
    id: 'lemon-chicken', title: 'Sheet-Pan Lemon & Herb Chicken',
    short: 'Juicy roast chicken thighs with crisp potatoes, lemon and oregano — one tray, almost no washing up.',
    photo: '1598515214211-89d3c73ae83b', totalTime: 40, prep: 10, cook: 30, servings: 4,
    difficulty: 'Easy', category: 'Dinner', chapterId: 'dinners', cuisine: 'Mediterranean',
    tags: ['High protein', 'Weeknight', 'Dinner'], rating: 4.8, reviews: 36, calories: 520,
    ingredients: ['8 bone-in chicken thighs', '700g baby potatoes, halved', '1 lemon, sliced', '4 garlic cloves, unpeeled', '2 tbsp olive oil', '1 tbsp dried oregano', '1 tsp smoked paprika', '150g green beans'],
    steps: [
      'Heat the oven to 210°C / 190°C fan. Toss the potatoes, lemon, garlic, oil, oregano and paprika in a large roasting tray.',
      'Nestle the chicken thighs on top, skin-side up, season well and roast for 20 minutes.',
      { text: 'Add the green beans, baste everything with the pan juices and roast for 10–12 minutes more until the chicken is golden and cooked through.', timer: 10 },
      'Rest for 5 minutes, then squeeze the soft garlic out of its skins and serve with the lemon slices.',
    ],
    tip: 'Pat the chicken skin very dry before roasting — it is the secret to a crisp, golden top.',
  }),
  extraRecipe({
    id: 'green-curry', title: 'Thai Green Curry with Crispy Tofu',
    short: 'Fragrant coconut curry with golden tofu, green beans and Thai basil. Faster than a takeaway.',
    photo: '1631515243349-e0cb75fb8d3a', totalTime: 30, prep: 15, cook: 15, servings: 4,
    difficulty: 'Medium', category: 'Dinner', chapterId: 'dinners', cuisine: 'Thai',
    tags: ['Vegetarian', 'Under 30', 'Weeknight', 'High protein'], rating: 4.7, reviews: 22, calories: 540,
    ingredients: ['400g firm tofu, cubed', '2 tbsp vegetable oil', '3 tbsp green curry paste', '1 x 400ml tin coconut milk', '200g green beans', '1 red pepper, sliced', '1 tbsp soy sauce', '1 tsp brown sugar', 'Thai basil and lime, to serve', 'Jasmine rice, to serve'],
    steps: [
      'Press the tofu dry with kitchen paper. Heat the oil in a wide pan and fry the tofu until golden on all sides, then set aside.',
      'Fry the curry paste for 1 minute until fragrant. Pour in the coconut milk and bring to a gentle simmer.',
      { text: 'Add the green beans and pepper and cook for 5 minutes until just tender.', timer: 5 },
      'Return the tofu to the pan with the soy sauce and sugar. Simmer for 2 minutes, then finish with Thai basil and lime and serve with rice.',
    ],
    tip: 'Add a handful of spinach or aubergine at the end if you have them — the sauce is forgiving.',
  }),
  extraRecipe({
    id: 'lentil-bolognese', title: 'Weeknight Lentil Bolognese',
    short: 'A rich, slow-tasting tomato and lentil sauce with hidden carrot and a splash of balsamic.',
    photo: '1551183053-bf91a1d81141', totalTime: 35, prep: 10, cook: 25, servings: 4,
    difficulty: 'Easy', category: 'Dinner', chapterId: 'dinners', cuisine: 'Italian',
    tags: ['Vegetarian', 'Weeknight', 'Make ahead', 'High protein'], rating: 4.6, reviews: 19, calories: 480,
    ingredients: ['2 tbsp olive oil', '1 onion, finely chopped', '2 carrots, finely diced', '2 celery sticks, finely diced', '3 garlic cloves, crushed', '2 tbsp tomato purée', '1 x 400g tin green lentils', '1 x 700g passata', '1 tbsp balsamic vinegar', '300g spaghetti', 'Parmesan, to serve'],
    steps: [
      'Warm the oil in a large pan and cook the onion, carrot and celery with a pinch of salt for 8 minutes until soft.',
      'Stir in the garlic and tomato purée and cook for 1 minute. Add the lentils, passata, balsamic and 150ml water.',
      { text: 'Simmer uncovered for 15–18 minutes, stirring now and then, until thick and rich. Season to taste.', timer: 15 },
      'Meanwhile cook the spaghetti in well-salted water. Toss with the sauce and finish with grated Parmesan.',
    ],
    tip: 'The sauce freezes beautifully — make double and stash half for a no-effort dinner.',
  }),
  extraRecipe({
    id: 'coconut-dal', title: 'Coconut Red Lentil Dal',
    short: 'Silky red lentils simmered with coconut milk, ginger and turmeric, finished with a sizzling mustard-seed oil.',
    photo: '1603894584373-5ac82b2ae398', totalTime: 30, prep: 5, cook: 25, servings: 4,
    difficulty: 'Easy', category: 'Dinner', chapterId: 'dinners', cuisine: 'Indian',
    tags: ['Vegetarian', 'One pot', 'Under 30', 'High protein', 'Weeknight'], rating: 4.8, reviews: 40, calories: 430,
    ingredients: ['1 tbsp coconut oil', '1 onion, finely chopped', '3 garlic cloves, grated', '20g ginger, grated', '1 tsp ground turmeric', '1 tsp ground cumin', '250g red lentils, rinsed', '1 x 400ml tin coconut milk', '600ml vegetable stock', '1 lemon', '1 tsp black mustard seeds', 'Coriander and flatbread, to serve'],
    steps: [
      'Melt the coconut oil in a large pan and cook the onion for 5 minutes until soft. Add the garlic, ginger, turmeric and cumin and cook for 1 minute.',
      'Tip in the lentils, coconut milk and stock. Bring to a simmer and cook for 18–20 minutes, stirring often, until the lentils are completely soft.',
      { text: 'Season with salt and a good squeeze of lemon. For the topping, heat a little oil and sizzle the mustard seeds until they pop.', timer: 2 },
      'Swirl the mustard-seed oil over the dal and scatter with coriander. Serve with flatbread or rice.',
    ],
    tip: 'Add more stock if you like a looser dal — it thickens considerably as it cools.',
  }),
  extraRecipe({
    id: 'salmon-traybake', title: 'Harissa Salmon & Chickpea Traybake',
    short: 'Flaky salmon on smoky, roasted chickpeas and tomatoes with cool lemon yoghurt.',
    photo: '1467003909585-2f8a72700288', totalTime: 30, prep: 8, cook: 22, servings: 4,
    difficulty: 'Easy', category: 'Dinner', chapterId: 'dinners', cuisine: 'North African',
    tags: ['High protein', 'Under 30', 'Weeknight'], rating: 4.8, reviews: 21, calories: 560,
    ingredients: ['2 x 400g tins chickpeas, drained', '250g cherry tomatoes', '1 red onion, cut into wedges', '2 tbsp olive oil', '2 tbsp rose harissa', '4 salmon fillets', '150g Greek yoghurt', '1/2 lemon, zest and juice', 'Small handful of mint'],
    steps: [
      'Heat the oven to 220°C / 200°C fan. Toss the chickpeas, tomatoes and onion with the oil and harissa on a large tray and roast for 10 minutes.',
      { text: 'Nestle the salmon among the chickpeas, brush with a little more harissa and roast for 10–12 minutes until just cooked.', timer: 10 },
      'Stir the lemon zest and juice into the yoghurt with a pinch of salt.',
      'Dollop the yoghurt over the tray, scatter with mint and serve straight away.',
    ],
    tip: 'Swap salmon for thick wedges of aubergine for a meat-free version — give them 5 extra minutes.',
  }),
  extraRecipe({
    id: 'steak-chimichurri', title: 'Steak & Charred Corn with Chimichurri',
    short: 'Seared steak, sweet charred corn and a punchy green herb sauce. A 25-minute weekend treat.',
    photo: '1504674900247-0877df9cc836', totalTime: 25, prep: 10, cook: 15, servings: 2,
    difficulty: 'Medium', category: 'Dinner', chapterId: 'dinners', cuisine: 'Argentinian',
    tags: ['High protein', 'Under 30', 'Weekend'], rating: 4.9, reviews: 27, calories: 680,
    ingredients: ['2 sirloin steaks', '2 corn cobs, halved', '1 tbsp olive oil', 'Large handful of parsley', '2 garlic cloves', '1 tbsp red wine vinegar', '4 tbsp extra-virgin olive oil', '1/2 tsp chilli flakes', '1 lime, in wedges'],
    steps: [
      'Bring the steaks to room temperature and season generously. Rub the corn with a little oil and salt.',
      'Heat a griddle pan until smoking hot. Cook the corn for 8–10 minutes, turning until charred all over, then set aside.',
      { text: 'Sear the steaks for 2–3 minutes each side for medium-rare. Rest on a board for 5 minutes.', timer: 5 },
      'Finely chop the parsley and garlic and stir with the vinegar, extra-virgin oil and chilli flakes. Slice the steak and serve with the corn, chimichurri and lime.',
    ],
    tip: 'No griddle? A heavy frying pan works just as well — just don’t crowd the pan.',
  }),

  /* ---------- Baking & Sweet Things ---------- */
  extraRecipe({
    id: 'lemon-drizzle', title: 'Lemon Drizzle Loaf',
    short: 'A tender, zesty loaf soaked in sharp lemon syrup with a crisp sugar crust.',
    photo: '1486427944299-d1955d23e34d', totalTime: 55, prep: 15, cook: 40, servings: 10,
    difficulty: 'Easy', category: 'Baking', chapterId: 'baking', cuisine: 'British',
    tags: ['Vegetarian', 'Baking', 'Make ahead', 'Weekend'], rating: 4.8, reviews: 44, calories: 360,
    ingredients: ['225g unsalted butter, softened', '225g caster sugar', '4 large eggs', '225g self-raising flour', '2 lemons, zest and juice', '50g icing sugar'],
    steps: [
      'Heat the oven to 180°C / 160°C fan. Grease and line a 900g loaf tin.',
      'Beat the butter and sugar until pale and fluffy, then beat in the eggs one at a time. Fold in the flour and lemon zest.',
      { text: 'Scrape into the tin and bake for 38–42 minutes until a skewer comes out clean.', timer: 40 },
      'Mix the lemon juice with the icing sugar. Prick the warm loaf all over and spoon over the syrup. Leave to cool completely in the tin.',
    ],
    tip: 'The loaf actually improves overnight — the syrup keeps it moist for days.',
  }),
  extraRecipe({
    id: 'chocolate-cookies', title: 'Sea Salt Chocolate Chunk Cookies',
    short: 'Thick, chewy cookies with molten dark chocolate puddles and a flaky salt finish.',
    photo: '1499636136210-6f4ee915583e', totalTime: 35, prep: 20, cook: 12, servings: 12,
    difficulty: 'Easy', category: 'Baking', chapterId: 'baking', cuisine: 'American',
    tags: ['Vegetarian', 'Baking', 'Make ahead', 'Weekend'], rating: 4.9, reviews: 62, calories: 280,
    ingredients: ['150g unsalted butter, melted', '120g light brown sugar', '80g caster sugar', '1 large egg plus 1 yolk', '1 tsp vanilla extract', '220g plain flour', '1/2 tsp bicarbonate of soda', '200g dark chocolate, chopped', 'Flaky sea salt'],
    steps: [
      'Whisk the melted butter with both sugars until smooth and glossy, then beat in the egg, yolk and vanilla.',
      'Fold in the flour, bicarbonate of soda and a pinch of salt, then stir through the chocolate chunks.',
      'Roll into 12 balls and chill for at least 30 minutes (or up to 3 days).',
      { text: 'Heat the oven to 190°C / 170°C fan. Bake the cookies on lined trays for 10–12 minutes until golden at the edges and soft in the middle. Finish with flaky salt.', timer: 11 },
    ],
    tip: 'Underbake by a minute — they continue setting on the hot tray and stay chewy.',
  }),
  extraRecipe({
    id: 'focaccia', title: 'Rosemary & Sea Salt Focaccia',
    short: 'A dimpled, olive-oil-rich traybake with crisp edges, an airy crumb and rosemary.',
    photo: '1509440159596-0249088772ff', totalTime: 150, prep: 25, cook: 25, servings: 8,
    difficulty: 'Medium', category: 'Baking', chapterId: 'baking', cuisine: 'Italian',
    tags: ['Vegetarian', 'Baking', 'Weekend', 'Make ahead'], rating: 4.8, reviews: 30, calories: 310,
    ingredients: ['500g strong white bread flour', '7g fast-action yeast', '10g fine sea salt', '400ml warm water', '6 tbsp olive oil', '2 rosemary sprigs', 'Flaky sea salt'],
    steps: [
      'Mix the flour, yeast and salt, then add the warm water and 2 tbsp oil. Stir to a sticky dough, cover and rest for 20 minutes.',
      'Fold the dough over itself four times in the bowl, cover and leave to rise for 1 hour until doubled.',
      'Oil a large roasting tin, tip in the dough and stretch it towards the corners. Cover and prove for 40 minutes.',
      { text: 'Heat the oven to 220°C / 200°C fan. Dimple the dough with oiled fingertips, scatter with rosemary and flaky salt, and bake for 22–25 minutes until golden.', timer: 25 },
    ],
    tip: 'Don’t be shy with the olive oil in the tin — it fries the base into a golden, crisp crust.',
  }),
  extraRecipe({
    id: 'cinnamon-rolls', title: 'Cardamom Cinnamon Rolls',
    short: 'Soft, pull-apart rolls swirled with cinnamon butter, cardamom sugar and a cream-cheese glaze.',
    photo: '1509365465985-25d11c17e812', totalTime: 120, prep: 30, cook: 25, servings: 9,
    difficulty: 'Medium', category: 'Baking', chapterId: 'baking', cuisine: 'Nordic',
    tags: ['Vegetarian', 'Baking', 'Weekend', 'Make ahead'], rating: 4.9, reviews: 38, calories: 410,
    ingredients: ['500g strong white flour', '7g fast-action yeast', '60g caster sugar', '250ml warm milk', '1 large egg', '75g butter, softened', '2 tsp ground cardamom', '2 tsp ground cinnamon', '100g light brown sugar', '100g cream cheese', '50g icing sugar'],
    steps: [
      'Mix the flour, yeast, caster sugar and 1 tsp cardamom. Add the warm milk, egg and 40g butter and knead for 8 minutes until smooth. Leave to rise for 1 hour.',
      'Roll into a 30 x 40cm rectangle. Spread with the remaining butter, then scatter with brown sugar, cinnamon and the rest of the cardamom.',
      'Roll up tightly, cut into 9 rounds and place in a lined 23cm tin. Prove for 30 minutes.',
      { text: 'Heat the oven to 180°C / 160°C fan and bake for 22–25 minutes until golden. Beat the cream cheese with icing sugar and spread over the warm rolls.', timer: 25 },
    ],
    tip: 'The dough can be shaped the night before and proved slowly in the fridge — just add 20 minutes to the final prove.',
  }),

  /* ---------- Salads & Fresh Plates ---------- */
  extraRecipe({
    id: 'kale-caesar', title: 'Crispy Kale Caesar with Hazelnuts',
    short: 'Massaged kale, crunchy sourdough croutons, shaved Parmesan and a lemony anchovy-free Caesar dressing.',
    photo: '1512621776951-a57141f2eefd', totalTime: 20, prep: 15, cook: 5, servings: 4,
    difficulty: 'Easy', category: 'Salads', chapterId: 'fresh', cuisine: 'American',
    tags: ['Vegetarian', 'Under 30', 'No cook'], rating: 4.6, reviews: 16, calories: 340,
    ingredients: ['2 heads cavolo nero or curly kale', '2 thick slices sourdough, torn', '3 tbsp olive oil', '40g Parmesan, shaved', '50g hazelnuts, toasted', '3 tbsp Greek yoghurt', '1 garlic clove', '1 tsp Dijon mustard', '1/2 lemon, juice only'],
    steps: [
      'Tear the kale into bite-sized pieces, discarding tough stems. Drizzle with 1 tbsp oil and a pinch of salt and massage for 2 minutes until glossy and softened.',
      'Toss the sourdough with 1 tbsp oil and toast in a hot pan for 4–5 minutes until crisp.',
      'Whisk the yoghurt, garlic, mustard, lemon juice, remaining oil and 2 tbsp water into a pourable dressing.',
      'Toss the kale with the dressing, then top with croutons, Parmesan and crushed hazelnuts.',
    ],
    tip: 'Massaging the kale is not optional — it turns tough leaves silky and sweet.',
  }),
  extraRecipe({
    id: 'greek-salad', title: 'Village Greek Salad with Whipped Feta',
    short: 'Ripe tomatoes, cucumber, olives and red onion over a cloud of whipped feta with oregano and olive oil.',
    photo: '1540189549336-e6e99c3679fe', totalTime: 15, prep: 15, cook: 0, servings: 4,
    difficulty: 'Easy', category: 'Salads', chapterId: 'fresh', cuisine: 'Greek',
    tags: ['Vegetarian', 'No cook', 'Under 30'], rating: 4.8, reviews: 29, calories: 290,
    ingredients: ['200g feta', '3 tbsp Greek yoghurt', '1 tbsp lemon juice', '400g ripe tomatoes, cut into wedges', '1 cucumber, chunked', '1/2 red onion, thinly sliced', '80g Kalamata olives', '2 tbsp extra-virgin olive oil', '1 tsp dried oregano'],
    steps: [
      'Blitz the feta, yoghurt and lemon juice until smooth and whipped, then spread over the base of a serving platter.',
      'Toss the tomatoes, cucumber, onion and olives with the olive oil and a good pinch of salt.',
      'Pile the salad over the whipped feta, drizzle with any dressing left in the bowl and finish with oregano.',
      'Serve straight away with warm pitta for scooping.',
    ],
    tip: 'Salt the tomatoes five minutes ahead and use the juices in the dressing.',
  }),
  extraRecipe({
    id: 'halloumi-wraps', title: 'Grilled Halloumi & Herb Wraps',
    short: 'Golden halloumi, crunchy slaw, mint yoghurt and pickled onion wrapped in warm flatbread.',
    photo: '1505253716362-afaea1d3d1af', totalTime: 20, prep: 10, cook: 10, servings: 4,
    difficulty: 'Easy', category: 'Salads', chapterId: 'fresh', cuisine: 'Cypriot',
    tags: ['Vegetarian', 'Under 30', 'High protein', 'Weeknight'], rating: 4.7, reviews: 20, calories: 450,
    ingredients: ['2 x 225g blocks halloumi, sliced', '4 large flatbreads', '1/4 red cabbage, finely shredded', '1 carrot, grated', '1/2 red onion, finely sliced', '150g Greek yoghurt', 'Small handful of mint, chopped', '1 lemon', '1 tsp olive oil'],
    steps: [
      'Toss the cabbage, carrot and onion with the lemon juice, olive oil and a pinch of salt. Set aside to soften.',
      'Stir the mint and a squeeze of lemon into the yoghurt.',
      'Heat a non-stick pan over a medium-high heat and fry the halloumi for 1–2 minutes each side until deeply golden.',
      'Warm the flatbreads, spread with mint yoghurt, pile in the slaw and halloumi, roll up tightly and serve.',
    ],
    tip: 'Pat the halloumi very dry before frying so it browns rather than steams.',
  }),
  extraRecipe({
    id: 'nicoise', title: 'Tuna Niçoise with Soft Eggs',
    short: 'A proper composed salad of flaky tuna, jammy eggs, green beans, olives and new potatoes.',
    photo: '1512852939750-1305098529bf', totalTime: 30, prep: 15, cook: 15, servings: 4,
    difficulty: 'Medium', category: 'Salads', chapterId: 'fresh', cuisine: 'French',
    tags: ['High protein', 'Under 30'], rating: 4.7, reviews: 23, calories: 420,
    ingredients: ['400g new potatoes, halved', '200g green beans', '4 large eggs', '2 x 160g tins tuna in olive oil, drained', '100g cherry tomatoes, halved', '60g black olives', '4 anchovy fillets (optional)', '3 tbsp olive oil', '1 tbsp red wine vinegar', '1 tsp Dijon mustard'],
    steps: [
      { text: 'Boil the potatoes for 10 minutes, adding the green beans for the final 3 minutes. Drain and cool slightly.', timer: 10 },
      { text: 'Boil the eggs for 6½ minutes, then cool in iced water and peel. Halve them.', timer: 6 },
      'Whisk the olive oil, vinegar, mustard and a pinch of salt into a dressing.',
      'Arrange the potatoes, beans, tomatoes, olives and tuna on a platter. Top with the eggs and anchovies, if using, and spoon over the dressing.',
    ],
    tip: 'Dress the potatoes while still warm so they drink up the vinaigrette.',
  }),

  /* ---------- Soups, Stews & One-Pot ---------- */
  extraRecipe({
    id: 'tomato-soup', title: 'Roasted Tomato & Basil Soup',
    short: 'Deeply savoury roasted tomato soup with garlic, basil and a swirl of cream. Made for grilled cheese.',
    photo: '1547592166-23ac45744acd', totalTime: 45, prep: 10, cook: 35, servings: 4,
    difficulty: 'Easy', category: 'Comfort', chapterId: 'comfort', cuisine: 'Italian',
    tags: ['Vegetarian', 'One pot', 'Make ahead', 'Weekend'], rating: 4.8, reviews: 33, calories: 270,
    ingredients: ['1kg ripe tomatoes, halved', '1 onion, quartered', '6 garlic cloves', '3 tbsp olive oil', '1 tbsp balsamic vinegar', '700ml vegetable stock', 'Large handful of basil', '2 tbsp double cream (optional)'],
    steps: [
      'Heat the oven to 200°C / 180°C fan. Toss the tomatoes, onion and garlic with the oil, balsamic and plenty of salt on a large tray.',
      { text: 'Roast for 25–30 minutes until collapsed and sticky at the edges.', timer: 25 },
      'Tip everything into a large pan with the stock, scraping in every bit of roasting juices. Simmer for 5 minutes.',
      'Blend until smooth with most of the basil, season to taste and swirl in the cream if using.',
    ],
    tip: 'A pinch of sugar balances out pale winter tomatoes.',
  }),
  extraRecipe({
    id: 'chicken-noodle', title: 'Ginger Chicken & Noodle Broth',
    short: 'A restorative, fragrant broth with shredded chicken, noodles, bok choy and spring onion.',
    photo: '1547592180-85f173990554', totalTime: 35, prep: 10, cook: 25, servings: 4,
    difficulty: 'Easy', category: 'Comfort', chapterId: 'comfort', cuisine: 'East Asian',
    tags: ['High protein', 'One pot', 'Weeknight', 'Make ahead'], rating: 4.7, reviews: 21, calories: 380,
    ingredients: ['1 litre good chicken stock', '2 chicken breasts', '30g ginger, thinly sliced', '3 garlic cloves, bruised', '2 tbsp soy sauce', '1 tsp sesame oil', '200g egg noodles', '2 heads bok choy, halved', '4 spring onions, sliced', 'Small handful of coriander'],
    steps: [
      { text: 'Bring the stock, ginger and garlic to a gentle simmer. Add the chicken breasts, cover and poach gently for 15 minutes until cooked through.', timer: 15 },
      'Lift out the chicken and shred it with two forks. Strain the broth if you prefer it clear.',
      'Cook the noodles in the broth for 3 minutes, adding the bok choy for the final minute.',
      'Return the chicken, stir in the soy and sesame oil, and serve topped with spring onion and coriander.',
    ],
    tip: 'Poaching keeps the chicken juicy — don’t let the broth boil hard.',
  }),
  extraRecipe({
    id: 'lentil-soup', title: 'Smoky Red Lentil & Lemon Soup',
    short: 'A velvety, cumin-scented lentil soup with smoked paprika, spinach and a bright lemon finish.',
    photo: '1476718406336-bb5a9690ee2a', totalTime: 30, prep: 5, cook: 25, servings: 4,
    difficulty: 'Easy', category: 'Comfort', chapterId: 'comfort', cuisine: 'Middle Eastern',
    tags: ['Vegetarian', 'One pot', 'Under 30', 'High protein', 'Make ahead'], rating: 4.8, reviews: 35, calories: 350,
    ingredients: ['2 tbsp olive oil', '1 onion, chopped', '3 garlic cloves, sliced', '2 tsp ground cumin', '2 tsp smoked paprika', '250g red lentils, rinsed', '1.2 litres vegetable stock', '100g baby spinach', '1 lemon, juice only'],
    steps: [
      'Warm the oil in a large pan and cook the onion for 5 minutes until soft. Add the garlic, cumin and paprika and cook for 1 minute.',
      'Tip in the lentils and stock. Bring to the boil, then simmer for 18–20 minutes until the lentils have broken down.',
      { text: 'Stir in the spinach until wilted. Season generously with salt, pepper and lemon juice.', timer: 2 },
      'Blend half the soup for a creamier texture, or leave chunky if you prefer. Serve with warm flatbread.',
    ],
    tip: 'A spoonful of yoghurt and a drizzle of chilli oil on top turns it into a proper meal.',
  }),
  extraRecipe({
    id: 'beef-chili', title: 'Slow-Simmered Beef & Bean Chilli',
    short: 'A deep, smoky chilli with tender shredded beef, black beans and a dark chocolate note.',
    photo: '1548943487-a2e4e43b4853', totalTime: 90, prep: 15, cook: 75, servings: 6,
    difficulty: 'Easy', category: 'Comfort', chapterId: 'comfort', cuisine: 'Tex-Mex',
    tags: ['High protein', 'One pot', 'Make ahead', 'Weekend'], rating: 4.9, reviews: 47, calories: 520,
    ingredients: ['1.2kg beef chuck, cut into large chunks', '2 tbsp olive oil', '2 onions, chopped', '4 garlic cloves, crushed', '2 tbsp ground cumin', '2 tbsp smoked paprika', '2 tsp dried oregano', '2 tbsp chipotle paste', '2 x 400g tins chopped tomatoes', '2 x 400g tins black beans, drained', '20g dark chocolate', 'Rice, lime and coriander, to serve'],
    steps: [
      'Heat the oil in a heavy casserole and brown the beef in batches until deeply coloured. Set aside.',
      'Cook the onions for 6 minutes until soft, then add the garlic, spices, oregano and chipotle paste and stir for 1 minute.',
      'Return the beef with the tomatoes and 200ml water. Cover and simmer very gently for 1 hour until the beef shreds with a fork.',
      { text: 'Shred the beef roughly, add the beans and chocolate, and simmer uncovered for 10 minutes until thick. Season and serve.', timer: 10 },
    ],
    tip: 'Even better the next day — cool quickly, refrigerate, and reheat gently with a splash of water.',
  }),
  extraRecipe({
    id: 'mushroom-risotto', title: 'Mushroom & Thyme Risotto',
    short: 'Creamy, slowly stirred risotto with golden mushrooms, thyme, white wine and plenty of Parmesan.',
    photo: '1476224203421-9ac39bcb3327', totalTime: 45, prep: 10, cook: 35, servings: 4,
    difficulty: 'Medium', category: 'Comfort', chapterId: 'comfort', cuisine: 'Italian',
    tags: ['Vegetarian', 'One pot', 'Weekend'], rating: 4.7, reviews: 17, calories: 510,
    ingredients: ['1.2 litres vegetable stock', '2 tbsp olive oil', '30g butter', '1 onion, finely chopped', '2 garlic cloves, crushed', '300g chestnut mushrooms, sliced', '300g arborio rice', '150ml dry white wine', '60g Parmesan, grated', 'Small bunch of thyme'],
    steps: [
      'Keep the stock warm in a pan over a low heat. In a wide pan, fry the mushrooms in the oil until golden, then set aside.',
      'Melt half the butter and cook the onion for 5 minutes. Add the garlic and rice and stir for 2 minutes until the grains look translucent at the edges.',
      'Pour in the wine and stir until absorbed. Add the stock a ladle at a time, stirring, for about 18 minutes until creamy and al dente.',
      { text: 'Fold in the mushrooms, thyme, remaining butter and Parmesan. Season, cover and rest for 2 minutes before serving.', timer: 2 },
    ],
    tip: 'The risotto should ripple when you shake the pan — loosen with a splash of stock if needed.',
  }),

  /* ---------- Small Plates & Snacks ---------- */
  extraRecipe({
    id: 'whipped-feta', title: 'Whipped Feta with Hot Honey',
    short: 'Cloud-soft feta dip with a glossy chilli-honey drizzle, pistachios and lemon zest.',
    photo: '1582169505937-b9992bd01ed9', totalTime: 10, prep: 10, cook: 0, servings: 6,
    difficulty: 'Easy', category: 'Small plates', chapterId: 'small-plates', cuisine: 'Greek',
    tags: ['Vegetarian', 'No cook', 'Under 30', 'Make ahead'], rating: 4.8, reviews: 41, calories: 210,
    ingredients: ['250g feta', '100g Greek yoghurt', '2 tbsp olive oil', '1/2 lemon, zest only', '3 tbsp honey', '1/2 tsp chilli flakes', '30g pistachios, chopped', 'Warm pitta, to serve'],
    steps: [
      'Blitz the feta, yoghurt, olive oil and lemon zest for 2 minutes until completely smooth and fluffy.',
      'Warm the honey with the chilli flakes in a small pan for 1 minute until runny and fragrant.',
      'Spread the whipped feta over a shallow bowl, drizzle with the hot honey and scatter with pistachios.',
      'Serve with warm pitta or crunchy vegetables for dipping.',
    ],
    tip: 'Keeps in the fridge for up to 3 days — add the hot honey just before serving.',
  }),
  extraRecipe({
    id: 'crispy-chickpeas', title: 'Paprika-Roasted Crispy Chickpeas',
    short: 'Crunchy, smoky roasted chickpeas with lemon zest and rosemary. Dangerously snackable.',
    photo: '1541592106381-b31e9677c0e5', totalTime: 35, prep: 5, cook: 30, servings: 4,
    difficulty: 'Easy', category: 'Small plates', chapterId: 'small-plates', cuisine: 'Spanish',
    tags: ['Vegetarian', 'Make ahead', 'Weekend'], rating: 4.6, reviews: 15, calories: 180,
    ingredients: ['2 x 400g tins chickpeas, drained and patted dry', '2 tbsp olive oil', '1 tsp smoked paprika', '1/2 tsp ground cumin', '1 rosemary sprig, finely chopped', '1/2 lemon, zest only', 'Flaky sea salt'],
    steps: [
      'Heat the oven to 200°C / 180°C fan. Rub the chickpeas dry in a clean tea towel — the drier they are, the crispier they get.',
      'Toss with the oil, paprika, cumin, rosemary and a good pinch of salt on a large tray in a single layer.',
      { text: 'Roast for 25–30 minutes, shaking the tray halfway, until golden and crisp.', timer: 25 },
      'Finish with lemon zest and extra flaky salt. Cool for 5 minutes before eating.',
    ],
    tip: 'They lose their crunch in a sealed tub — store loosely covered and re-crisp for 5 minutes if needed.',
  }),
  extraRecipe({
    id: 'bruschetta', title: 'Charred Tomato Bruschetta',
    short: 'Garlic-rubbed grilled sourdough piled with sweet cherry tomatoes, basil and aged balsamic.',
    photo: '1541529086526-db283c563270', totalTime: 20, prep: 10, cook: 10, servings: 6,
    difficulty: 'Easy', category: 'Small plates', chapterId: 'small-plates', cuisine: 'Italian',
    tags: ['Vegetarian', 'Under 30', 'Weekend'], rating: 4.7, reviews: 18, calories: 190,
    ingredients: ['1 small sourdough loaf, sliced', '3 tbsp olive oil', '2 garlic cloves', '300g cherry tomatoes, quartered', 'Large handful of basil, torn', '1 tsp aged balsamic vinegar', 'Flaky sea salt'],
    steps: [
      'Heat a griddle pan until hot. Brush the bread slices with oil and griddle for 1–2 minutes each side until charred and crisp.',
      'Rub one side of each hot slice with a cut garlic clove.',
      'Toss the tomatoes with the remaining oil, balsamic, basil and plenty of flaky salt. Don’t add the salt until just before serving.',
      'Spoon the tomatoes generously over the toast and serve immediately, while the bread is still warm and crunchy.',
    ],
    tip: 'Use the ripest tomatoes you can find and scoop out the watery seeds for a less soggy topping.',
  }),
  extraRecipe({
    id: 'gyoza', title: 'Pork & Chive Pan-Fried Gyoza',
    short: 'Crisp-bottomed, juicy pork and chive dumplings with a lacy skirt and tangy dipping sauce.',
    photo: '1601050690597-df0568f70950', totalTime: 40, prep: 25, cook: 15, servings: 4,
    difficulty: 'Medium', category: 'Small plates', chapterId: 'small-plates', cuisine: 'Japanese',
    tags: ['High protein', 'Make ahead', 'Weekend'], rating: 4.8, reviews: 26, calories: 320,
    ingredients: ['30 gyoza wrappers', '300g pork mince', '1/2 small cabbage, very finely shredded', 'Small bunch of chives, chopped', '20g ginger, grated', '2 garlic cloves, grated', '1 tbsp soy sauce', '1 tsp sesame oil', '2 tbsp rice vinegar', '1 tbsp chilli oil'],
    steps: [
      'Mix the pork, cabbage, chives, ginger, garlic, soy sauce and sesame oil until sticky. Season with a little white pepper.',
      'Place a teaspoon of filling in each wrapper, wet the edge, fold and pleat to seal. Keep the finished gyoza covered.',
      'Heat a little oil in a large lidded pan. Fry the gyoza flat-side down for 2 minutes until golden, then add 60ml water, cover and steam for 4–5 minutes.',
      { text: 'Uncover and cook for 1–2 minutes more until the bottoms are crisp. Mix the vinegar and chilli oil for dipping and serve.', timer: 2 },
    ],
    tip: 'Freeze raw gyoza on a tray, then bag them — cook from frozen with 2 extra minutes steaming.',
  }),
  extraRecipe({
    id: 'corn-ribs', title: 'Chilli Butter Corn Ribs',
    short: 'Roasted corn ribs curled with a smoky chilli-lime butter and crumbled feta. Built for sharing.',
    photo: '1608039755401-742074f0548d', totalTime: 30, prep: 10, cook: 20, servings: 4,
    difficulty: 'Easy', category: 'Small plates', chapterId: 'small-plates', cuisine: 'Mexican',
    tags: ['Vegetarian', 'Under 30', 'Weekend'], rating: 4.7, reviews: 12, calories: 240,
    ingredients: ['4 corn cobs', '50g butter, softened', '1 tbsp chipotle paste', '1/2 lime, zest and juice', '1 tsp smoked paprika', '60g feta, crumbled', 'Small handful of coriander'],
    steps: [
      'Heat the oven to 220°C / 200°C fan. Stand each corn cob on its end and cut lengthways into quarters to make ribs.',
      'Mash the butter with the chipotle paste, lime zest, paprika and a pinch of salt. Rub all over the corn.',
      { text: 'Roast for 18–20 minutes, turning once, until charred at the edges and curled. Reserve a few corn ribs for another day if you like.', timer: 20 },
      'Finish with lime juice, crumbled feta and coriander. Serve hot with napkins.',
    ],
    tip: 'Careful cutting the cobs — use a sharp, heavy knife and a steady board.',
  }),
];

RECIPES.push(...CATEGORY_EXTRAS);

/* ---------- Category chapters: the curated guide layer ---------- */
const CATEGORY_CHAPTERS = [
  {
    id: 'breakfast', name: 'Breakfast', title: 'Breakfast & Brunch', label: 'Breakfast', kicker: 'Start slow or grab-and-go',
    blurb: 'From ten-minute toast to lazy weekend pancakes — the recipes that make mornings worth getting up for.',
    guide: 'Mostly quick, egg-forward and endlessly adaptable. Come here on a weekday when you need fuel, or on a Sunday when breakfast is the main event.',
    inside: ['Weekend pancakes', 'Quick weekday toast', 'Eggs for a crowd'],
    image: CAT_IMG('1504754524776-8f4f37790ca0', 1400),
    accent: '#d98a2b', aliases: ['Breakfast', 'Brunch'],
  },
  {
    id: 'dinners', name: 'Dinner', title: 'Weeknight & Weekend Dinners', label: 'Dinner', kicker: 'The main event',
    blurb: 'One-pot lifesavers, golden traybakes and a few dinner-party flexes — whatever kind of evening you are having.',
    guide: 'The biggest chapter, and the one we cook from most. Half of it is on the table in 30 minutes; the rest is for when you have a little more time and someone to impress.',
    inside: ['Under 30 minutes', 'One-pot wonders', 'Traybake dinners'],
    image: CAT_IMG('1546069901-ba9599a7e63c', 1400),
    accent: '#bf4f2b', aliases: ['Dinner'],
  },
  {
    id: 'baking', name: 'Baking', title: 'Baking & Sweet Things', label: 'Baking', kicker: 'Flour, butter, a little patience',
    blurb: 'Fudgy traybakes, rustic tarts and slow weekend projects with a proper pay-off.',
    guide: 'A mix of easy one-bowl bakes and longer projects worth clearing an afternoon for. Most freeze or keep beautifully, so there is always something for a cup of tea.',
    inside: ['Easy traybakes', 'Weekend projects', 'Make-ahead bakes'],
    image: CAT_IMG('1606313564200-e75d5e30476c', 1400),
    accent: '#9b6b3f', aliases: ['Baking'],
  },
  {
    id: 'fresh', name: 'Salads', title: 'Salads & Fresh Plates', label: 'Salads', kicker: 'Bright, crisp, no fuss',
    blurb: 'Salads that earn their place at the table — crisp, generous and often on the table in under 30 minutes.',
    guide: 'Not a sad side section. These are proper plates: some need no cooking at all, others add grilled halloumi, jammy eggs or flaky tuna to make a full meal.',
    inside: ['No-cook lunches', 'Warm salads', 'Sharing plates'],
    image: CAT_IMG('1543353071-873f17a7a088', 1400),
    accent: '#5f8f4e', aliases: ['Salads'],
  },
  {
    id: 'comfort', name: 'Soups & Stews', title: 'Soups, Stews & One-Pot', label: 'Comfort', kicker: 'Low and slow, or fast and cosy',
    blurb: 'Simmered broths, bean pots and risottos for nights when dinner should feel like a hug.',
    guide: 'One pot in, one bowl out. Many of these are built for batch cooking and taste even better the next day — ideal for filling the fridge on a Sunday.',
    inside: ['Soup night', 'Batch-cook comfort', 'One-pot dinners'],
    image: CAT_IMG('1547592166-23ac45744acd', 1400),
    accent: '#b46a3c', aliases: ['Comfort', 'Soups'],
  },
  {
    id: 'small-plates', name: 'Snacks', title: 'Small Plates & Snacks', label: 'Small plates', kicker: 'Things to share',
    blurb: 'Dips, bites and picky bits for when the table is full of people — or you just want something nice with a drink.',
    guide: 'Small-effort recipes with big flavour. Some are no-cook, some are make-ahead, and nearly all are happier served in the middle of the table.',
    inside: ['Dips & spreads', 'Party bites', 'Make-ahead nibbles'],
    image: CAT_IMG('1541529086526-db283c563270', 1400),
    accent: '#7a6a9c', aliases: ['Small plates', 'Snacks'],
  },
];

const CATEGORY_NEEDS = [
  { id: 'under-30', label: 'Under 30 minutes', short: 'Under 30', question: 'Short on time?', description: 'Weeknight-ready, from fridge to table in half an hour.', icon: 'clock', test: (r) => r.totalTime <= 30 },
  { id: 'vegetarian', label: 'Meat-free', short: 'Meat-free', question: 'Eating more veg?', description: 'Vegetarian recipes, from breakfast to baking.', icon: 'leaf', test: (r) => r.tags.includes('Vegetarian') },
  { id: 'high-protein', label: 'High protein', short: 'High protein', question: 'Need something filling?', description: 'A proper protein hit to keep you going.', icon: 'flame', test: (r) => r.tags.includes('High protein') },
  { id: 'one-pot', label: 'One pot or one pan', short: 'One pot', question: 'Don’t fancy washing up?', description: 'Everything in one vessel, minimal mess.', icon: 'pot', test: (r) => r.tags.includes('One pot') || r.tags.includes('One pan') },
  { id: 'make-ahead', label: 'Make ahead', short: 'Make ahead', question: 'Planning the week?', description: 'Keeps, freezes or gets better with time.', icon: 'calendar', test: (r) => r.tags.includes('Make ahead') },
  { id: 'no-cook', label: 'No cooking', short: 'No cook', question: 'Too hot to cook?', description: 'Assemble and eat — no hob, no oven.', icon: 'spark', test: (r) => r.tags.includes('No cook') },
  { id: 'weekend', label: 'Slow weekends', short: 'Weekend', question: 'Got a lazy afternoon?', description: 'Slightly longer projects worth the wait.', icon: 'sun', test: (r) => r.tags.includes('Weekend') },
];

function catChapterFor(recipe) {
  if (!recipe) return CATEGORY_CHAPTERS[0];
  return (
    CATEGORY_CHAPTERS.find((c) => c.id === recipe.chapterId) ||
    CATEGORY_CHAPTERS.find((c) => c.aliases.includes(recipe.category)) ||
    CATEGORY_CHAPTERS[0]
  );
}
function catChapterById(id) {
  return CATEGORY_CHAPTERS.find((c) => c.id === id) || null;
}
function catRecipesIn(chapter) {
  return RECIPES.filter((r) => catChapterFor(r).id === chapter.id);
}
function catNeedById(id) {
  return CATEGORY_NEEDS.find((n) => n.id === id) || null;
}
function catRecipesForNeed(need) {
  return RECIPES.filter((r) => need.test(r));
}
function catStats(list) {
  const count = list.length;
  const total = list.reduce((sum, r) => sum + r.totalTime, 0);
  const under30 = list.filter((r) => r.totalTime <= 30).length;
  const veg = list.filter((r) => r.tags.includes('Vegetarian')).length;
  const avgTime = count ? Math.round(total / count) : 0;
  const top = [...list].sort((a, b) => b.rating - a.rating || b.reviews - a.reviews)[0] || null;
  return { count, avgTime, under30, veg, top };
}
function catTimeLabel(minutes) {
  if (minutes == null) return '';
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h} hr ${m} min` : `${h} hr`;
}
function catChapterCounts() {
  return CATEGORY_CHAPTERS.map((c) => ({ ...c, recipes: catRecipesIn(c) }));
}
