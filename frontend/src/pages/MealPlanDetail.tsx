import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import api from '../services/api';
import { Icon } from '../components/hearth/Icon';
import { Dialog } from '../components/ui/Dialog';
import { useToast } from '../components/ui/Toast';
import { handleImageError, resolveImageUrl } from '../utils/imageUrl';
import { formatAmount, formatDuration, totalTimeMinutes } from '../utils/recipeDisplay';
import type { Recipe } from '../types/recipe';

interface MealPlanSummary {
  total_prep_time: number | null;
  total_cook_time: number | null;
  total_servings: number | null;
  recipe_count: number;
  combined_ingredients: Array<{ name: string; quantity?: number; unit?: string }>;
}

interface MealPlan {
  id: number;
  name: string;
  recipes?: Recipe[];
}

export default function MealPlanDetail() {
  const { id } = useParams<{ id: string }>();
  const { push } = useToast();
  const [mealPlan, setMealPlan] = useState<MealPlan | null>(null);
  const [summary, setSummary] = useState<MealPlanSummary | null>(null);
  const [allRecipes, setAllRecipes] = useState<Recipe[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [addingRecipe, setAddingRecipe] = useState(false);
  const [selectedRecipeId, setSelectedRecipeId] = useState<number | ''>('');
  const [removeId, setRemoveId] = useState<number | null>(null);

  const fetchData = useCallback(async () => {
    try {
      const [planRes, summaryRes, recipesRes] = await Promise.all([
        api.get<MealPlan>(`/meal-plans/${id}`),
        api.get<MealPlanSummary>(`/meal-plans/${id}/summary`),
        api.get<Recipe[]>('/recipes'),
      ]);
      setMealPlan(planRes.data);
      setSummary(summaryRes.data);
      setAllRecipes(recipesRes.data);
    } catch (error) {
      console.error('Error fetching meal plan:', error);
      setNotFound(true);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void fetchData();
  }, [fetchData]);

  const handleAddRecipe = async () => {
    if (!selectedRecipeId) return;
    setAddingRecipe(true);
    try {
      await api.post(`/meal-plans/${id}/recipes/${selectedRecipeId}`);
      setSelectedRecipeId('');
      push({ kind: 'success', title: 'Added to plan', message: 'The shopping list and timings were updated.' });
      await fetchData();
    } catch (error: unknown) {
      console.error('Error adding recipe:', error);
      const detail = (error as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail;
      push({ kind: 'error', title: 'Could not add recipe', message: typeof detail === 'string' ? detail : 'Failed to add recipe.' });
    } finally {
      setAddingRecipe(false);
    }
  };

  const handleRemoveRecipe = async (recipeId: number) => {
    try {
      await api.delete(`/meal-plans/${id}/recipes/${recipeId}`);
      setRemoveId(null);
      await fetchData();
    } catch (error) {
      console.error('Error removing recipe:', error);
      push({ kind: 'error', title: 'Could not remove recipe', message: 'Please try again.' });
    }
  };

  if (loading) {
    return (
      <div className="h-wrap h-page">
        <div className="h-skeleton" style={{ height: 180 }} />
      </div>
    );
  }

  if (notFound || !mealPlan) {
    return (
      <div className="h-wrap h-page">
        <div className="h-empty">
          <strong>Meal plan not found</strong>
          <p>It may have been deleted, or the link is a little off.</p>
          <Link to="/meal-plans" className="h-btn h-btn-primary" style={{ marginTop: 18 }}>
            Back to meal plans
          </Link>
        </div>
      </div>
    );
  }

  const currentRecipeIds = mealPlan.recipes?.map((r) => r.id) || [];
  const availableRecipes = allRecipes.filter((r) => !currentRecipeIds.includes(r.id));
  const recipes = mealPlan.recipes ?? [];

  return (
    <div className="h-wrap h-page">
      <Link to="/meal-plans" className="h-back" style={{ marginBottom: 8 }}>
        <Icon name="chevL" />
        All meal plans
      </Link>

      <div className="h-page-head" style={{ marginTop: 10 }}>
        <div>
          <span className="h-eyebrow">Meal plan</span>
          <h1>{mealPlan.name}</h1>
          <p>Everything you need for this plan, from the shopping list to the last step.</p>
        </div>
      </div>

      <Dialog
        open={removeId != null}
        title="Remove this recipe from the plan?"
        description="The recipe itself stays in your catalogue."
        confirmText="Remove"
        cancelText="Keep it"
        onClose={() => setRemoveId(null)}
        onConfirm={() => {
          if (removeId != null) void handleRemoveRecipe(removeId);
        }}
      />

      <div className="h-detail-grid h-plan-grid">
        <div style={{ display: 'grid', gap: 20 }}>
          <section className="h-panel">
            <div className="h-panel-head">
              <h2>Add a recipe</h2>
              <span className="h-tag">{recipes.length} in this plan</span>
            </div>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <select
                className="h-select"
                style={{ flex: '1 1 240px' }}
                value={selectedRecipeId}
                onChange={(e) => setSelectedRecipeId(e.target.value ? Number(e.target.value) : '')}
                aria-label="Choose a recipe to add"
              >
                <option value="">Select a recipe…</option>
                {availableRecipes.map((recipe) => (
                  <option key={recipe.id} value={recipe.id}>
                    {recipe.title}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="h-btn h-btn-primary"
                onClick={() => void handleAddRecipe()}
                disabled={addingRecipe || !selectedRecipeId}
              >
                <Icon name="plus" />
                {addingRecipe ? 'Adding…' : 'Add to plan'}
              </button>
            </div>
            {availableRecipes.length === 0 && (
              <p className="h-muted" style={{ fontSize: 13.5, marginTop: 10 }}>
                Every available recipe is already in this plan.
              </p>
            )}
          </section>

          <section className="h-panel">
            <div className="h-panel-head">
              <h2>Recipes in this plan</h2>
            </div>
            {recipes.length === 0 ? (
              <p className="h-muted" style={{ fontSize: 14 }}>No recipes in this meal plan yet. Add one above to get started.</p>
            ) : (
              <div>
                {recipes.map((recipe) => {
                  const time = formatDuration(totalTimeMinutes(recipe));
                  return (
                    <div key={recipe.id} className="h-recipe-row">
                      <Link to={`/recipes/${recipe.id}`} style={{ flex: 'none' }}>
                        <img src={resolveImageUrl(recipe.cover_image)} alt="" onError={handleImageError} />
                      </Link>
                      <div className="grow">
                        <strong>
                          <Link to={`/recipes/${recipe.id}`}>{recipe.title}</Link>
                        </strong>
                        <small>
                          {[time, recipe.servings != null ? `Serves ${recipe.servings}` : null, recipe.difficulty]
                            .filter(Boolean)
                            .join(' · ')}
                        </small>
                      </div>
                      <div className="h-recipe-row-actions">
                        <Link to={`/recipes/${recipe.id}/cook`} className="h-btn h-btn-primary h-btn-sm">
                          <Icon name="play" />
                          Cook
                        </Link>
                        <button type="button" className="h-btn h-btn-ghost h-btn-sm h-btn-icon" onClick={() => setRemoveId(recipe.id)} aria-label={`Remove ${recipe.title} from plan`}>
                          <Icon name="x" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        <aside className="h-panel h-panel-sticky" aria-label="Plan summary and shopping list">
          <div className="h-panel-head">
            <h2>At a glance</h2>
          </div>
          {summary && (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 10 }}>
                <div style={{ background: 'var(--paper-2)', borderRadius: 16, padding: '12px 14px' }}>
                  <b style={{ fontFamily: 'var(--font-display)', fontSize: 24, display: 'block' }}>{summary.recipe_count}</b>
                  <span style={{ fontSize: 11, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '.06em' }}>Recipes</span>
                </div>
                <div style={{ background: 'var(--paper-2)', borderRadius: 16, padding: '12px 14px' }}>
                  <b style={{ fontFamily: 'var(--font-display)', fontSize: 24, display: 'block' }}>{formatDuration(summary.total_cook_time) ?? '—'}</b>
                  <span style={{ fontSize: 11, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '.06em' }}>Cook time</span>
                </div>
                <div style={{ background: 'var(--paper-2)', borderRadius: 16, padding: '12px 14px' }}>
                  <b style={{ fontFamily: 'var(--font-display)', fontSize: 24, display: 'block' }}>{formatDuration(summary.total_prep_time) ?? '—'}</b>
                  <span style={{ fontSize: 11, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '.06em' }}>Prep time</span>
                </div>
                <div style={{ background: 'var(--paper-2)', borderRadius: 16, padding: '12px 14px' }}>
                  <b style={{ fontFamily: 'var(--font-display)', fontSize: 24, display: 'block' }}>{summary.total_servings ?? '—'}</b>
                  <span style={{ fontSize: 11, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '.06em' }}>Servings</span>
                </div>
              </div>

              <hr className="h-divider" />

              <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 21, fontWeight: 600, margin: '0 0 8px' }}>Shopping list</h3>
              {summary.combined_ingredients.length > 0 ? (
                <ul className="h-ing-list">
                  {summary.combined_ingredients.map((ing, idx) => (
                    <li key={`${ing.name}-${idx}`}>
                      <i />
                      <span>
                        {ing.quantity != null && <b>{formatAmount(ing.quantity)} </b>}
                        {ing.unit && <b>{ing.unit} </b>}
                        {ing.name}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="h-muted" style={{ fontSize: 13.5 }}>Add recipes with ingredients and they will be combined here.</p>
              )}
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
