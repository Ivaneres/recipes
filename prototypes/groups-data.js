/* Recipe groups prototype data: "playlists for recipes".
   Loaded after data.js + category-data.js by every prototype.
   Recipe ids reference the shared 36-recipe library. Groups themselves
   live in each prototype's localStorage so they survive reloads. */

const GROUP_SEEDS = [
  {
    id: 'xmas-dinner',
    name: 'Christmas dinner ideas',
    note: 'The shortlist for the big day — a centrepiece, a couple of sides and something sweet to finish.',
    recipeIds: ['lemon-chicken', 'salmon-traybake', 'mushroom-risotto', 'galette', 'lemon-drizzle', 'brownies'],
    createdAt: 1766400000000,
    updatedAt: 1766400000000,
  },
  {
    id: 'challenging-bakes',
    name: 'Challenging bakes',
    note: 'Weekend projects that are worth the effort. Laminated, proofed, enriched and lovingly fussed over.',
    recipeIds: ['focaccia', 'cinnamon-rolls', 'brownies', 'galette', 'lemon-drizzle'],
    createdAt: 1766400000000,
    updatedAt: 1766400000000,
  },
  {
    id: 'easy-workweek-dinners',
    name: 'Easy workweek dinners',
    note: 'The Tuesday-night rotation: one pan, twenty-ish minutes, minimal washing up.',
    recipeIds: ['miso-salmon', 'harissa-beans', 'peanut-noodles', 'lentil-bolognese', 'salmon-traybake', 'green-curry', 'shakshuka'],
    createdAt: 1766400000000,
    updatedAt: 1766400000000,
  },
];

const GROUP_TEMPLATES = [
  {
    name: 'Christmas dinner ideas',
    note: 'The shortlist for the big day — a centrepiece, a couple of sides and something sweet to finish.',
    recipeIds: ['lemon-chicken', 'salmon-traybake', 'mushroom-risotto', 'galette', 'lemon-drizzle', 'brownies'],
  },
  {
    name: 'Challenging bakes',
    note: 'Weekend projects that are worth the effort.',
    recipeIds: ['focaccia', 'cinnamon-rolls', 'brownies', 'galette', 'lemon-drizzle'],
  },
  {
    name: 'Easy workweek dinners',
    note: 'The Tuesday-night rotation: one pan, twenty-ish minutes, minimal washing up.',
    recipeIds: ['miso-salmon', 'harissa-beans', 'peanut-noodles', 'lentil-bolognese', 'green-curry', 'shakshuka'],
  },
  {
    name: 'Make-ahead lunches',
    note: 'Things that hold up in the fridge and taste better on day two.',
    recipeIds: ['overnight-oats', 'greek-salad', 'nicoise', 'kale-caesar', 'focaccia'],
  },
];

const GROUP_NAME_IDEAS = ['Christmas dinner ideas', 'Challenging bakes', 'Easy workweek dinners', 'Sunday slow cooking'];
