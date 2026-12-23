import * as React from 'react';
import { Link } from 'react-router-dom';
import api from '../services/api';
import { RecipeCard } from '../components/hearth/RecipeCard';
import { Icon } from '../components/hearth/Icon';
import type { Recipe } from '../types/recipe';
import { getCardProgress } from '../utils/recipeDisplay';
import { loadCookProgress } from '../utils/cookStorage';

export default function Cook() {
  const [recipes, setRecipes] = React.useState<Recipe[]>([]);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    let canceled = false;
    api
      .get<Recipe[]>('/recipes')
      .then((res) => {
        if (!canceled) setRecipes(res.data);
      })
      .catch((err) => console.error('Error loading recipes for cook page:', err))
      .finally(() => {
        if (!canceled) setLoading(false);
      });
    return () => {
      canceled = true;
    };
  }, []);

  const rows = recipes
    .map((recipe) => {
      const progress = getCardProgress(recipe);
      const raw = loadCookProgress(recipe.id);
      if (!progress || !raw) return null;
      return { recipe, progress, updatedAt: raw.updatedAt ?? 0 };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
    .sort((a, b) => b.updatedAt - a.updatedAt);

  const starters = recipes.slice(0, 3);

  return (
    <div className="h-wrap h-page">
      <div className="h-page-head">
        <div>
          <span className="h-eyebrow">Cook mode</span>
          <h1>Pick up where you left off.</h1>
          <p>
            Every step and ticked ingredient saves to this device automatically. Close the tab and come back later —
            your place will be waiting.
          </p>
        </div>
        <Link to="/recipes" className="h-btn h-btn-ghost h-btn-lg">
          <Icon name="book" />
          Browse recipes
        </Link>
      </div>

      {loading ? (
        <div className="h-grid">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-skeleton" style={{ height: 360 }} />
          ))}
        </div>
      ) : rows.length > 0 ? (
        <div className="h-grid" style={{ marginBottom: 40 }}>
          {rows.map(({ recipe }) => (
            <RecipeCard key={recipe.id} recipe={recipe} />
          ))}
        </div>
      ) : (
        <div className="h-empty" style={{ marginBottom: 40 }}>
          <strong>Nothing cooking just yet</strong>
          <p>Open any recipe and start cooking — it will show up here so you can resume in one tap.</p>
          <Link to="/recipes" className="h-btn h-btn-primary" style={{ marginTop: 18 }}>
            Browse recipes
          </Link>
        </div>
      )}

      {!loading && starters.length > 0 && (
        <>
          <div className="h-sec-head">
            <div>
              <h2>Or start something new</h2>
              <p className="count">One tap takes you straight into step-by-step mode.</p>
            </div>
          </div>
          <div className="h-grid">
            {starters.map((recipe) => (
              <RecipeCard key={recipe.id} recipe={recipe} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
