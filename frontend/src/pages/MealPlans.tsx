import * as React from 'react';
import { Link } from 'react-router-dom';
import api from '../services/api';
import { Icon } from '../components/hearth/Icon';
import { Dialog } from '../components/ui/Dialog';
import { useToast } from '../components/ui/Toast';
import { handleImageError, resolveImageUrl } from '../utils/imageUrl';
import { formatDuration } from '../utils/recipeDisplay';
import type { Recipe } from '../types/recipe';

interface MealPlan {
  id: number;
  name: string;
  created_at: string;
  updated_at: string;
  recipes?: Recipe[];
}

interface MealPlanSummary {
  total_prep_time: number | null;
  total_cook_time: number | null;
  total_servings: number | null;
  recipe_count: number;
  combined_ingredients: Array<{ name: string; quantity?: number; unit?: string }>;
}

export default function MealPlans() {
  const [mealPlans, setMealPlans] = React.useState<MealPlan[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [newMealPlanName, setNewMealPlanName] = React.useState('');
  const [showCreateForm, setShowCreateForm] = React.useState(false);
  const [creating, setCreating] = React.useState(false);
  const [deleteId, setDeleteId] = React.useState<number | null>(null);
  const { push } = useToast();

  const fetchMealPlans = React.useCallback(async () => {
    try {
      const response = await api.get<MealPlan[]>('/meal-plans');
      setMealPlans(response.data);
    } catch (error) {
      console.error('Error fetching meal plans:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void fetchMealPlans();
  }, [fetchMealPlans]);

  const handleCreateMealPlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMealPlanName.trim()) return;
    setCreating(true);
    try {
      await api.post('/meal-plans', { name: newMealPlanName.trim() });
      setNewMealPlanName('');
      setShowCreateForm(false);
      push({ kind: 'success', title: 'Plan created', message: 'Add a few recipes to get started.' });
      await fetchMealPlans();
    } catch (error) {
      console.error('Error creating meal plan:', error);
      push({ kind: 'error', title: 'Create failed', message: 'Failed to create meal plan.' });
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteMealPlan = async (id: number) => {
    try {
      await api.delete(`/meal-plans/${id}`);
      await fetchMealPlans();
    } catch (error) {
      console.error('Error deleting meal plan:', error);
      push({ kind: 'error', title: 'Delete failed', message: 'Failed to delete meal plan.' });
    }
  };

  return (
    <div className="h-wrap h-page">
      <div className="h-page-head">
        <div>
          <span className="h-eyebrow">Meal plans</span>
          <h1>This week, sorted.</h1>
          <p>Plan meals and keep recipes, timings and a combined shopping list in one calm place.</p>
        </div>
        <button type="button" className="h-btn h-btn-primary h-btn-lg" onClick={() => setShowCreateForm((v) => !v)}>
          <Icon name="plus" />
          {showCreateForm ? 'Close' : 'New meal plan'}
        </button>
      </div>

      {showCreateForm && (
        <section className="h-panel" style={{ marginBottom: 22 }}>
          <form onSubmit={handleCreateMealPlan} style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}>
            <div className="h-field" style={{ flex: '1 1 260px' }}>
              <label htmlFor="plan-name">Plan name</label>
              <input
                id="plan-name"
                className="h-input"
                value={newMealPlanName}
                onChange={(e) => setNewMealPlanName(e.target.value)}
                placeholder="e.g. Week of Monday"
                required
              />
            </div>
            <button type="submit" className="h-btn h-btn-primary" disabled={creating}>
              {creating ? 'Creating…' : 'Create plan'}
            </button>
            <button
              type="button"
              className="h-btn h-btn-ghost"
              onClick={() => {
                setShowCreateForm(false);
                setNewMealPlanName('');
              }}
            >
              Cancel
            </button>
          </form>
        </section>
      )}

      {loading ? (
        <div className="h-grid">
          {[0, 1].map((i) => (
            <div key={i} className="h-skeleton" style={{ height: 280 }} />
          ))}
        </div>
      ) : mealPlans.length === 0 ? (
        <div className="h-empty">
          <strong>No meal plans yet</strong>
          <p>Create one to start collecting recipes for the week. Recipes and cook mode work without a plan too.</p>
          <button type="button" className="h-btn h-btn-primary" style={{ marginTop: 18 }} onClick={() => setShowCreateForm(true)}>
            <Icon name="plus" />
            Create your first plan
          </button>
        </div>
      ) : (
        <div className="h-grid h-meal-grid">
          {mealPlans.map((mealPlan) => (
            <MealPlanCard key={mealPlan.id} mealPlan={mealPlan} onDelete={(id) => setDeleteId(id)} />
          ))}
        </div>
      )}

      <Dialog
        open={deleteId != null}
        title="Delete meal plan?"
        description="This cannot be undone. Recipes themselves are not deleted."
        confirmText="Delete"
        cancelText="Cancel"
        onClose={() => setDeleteId(null)}
        onConfirm={() => {
          if (deleteId == null) return;
          const id = deleteId;
          setDeleteId(null);
          void handleDeleteMealPlan(id);
        }}
      />
    </div>
  );
}

function MealPlanCard({ mealPlan, onDelete }: { mealPlan: MealPlan; onDelete: (id: number) => void }) {
  const [summary, setSummary] = React.useState<MealPlanSummary | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [recipes, setRecipes] = React.useState<Recipe[]>([]);

  React.useEffect(() => {
    let canceled = false;
    setLoading(true);
    Promise.all([api.get<MealPlan>(`/meal-plans/${mealPlan.id}`), api.get<MealPlanSummary>(`/meal-plans/${mealPlan.id}/summary`)])
      .then(([planRes, summaryRes]) => {
        if (canceled) return;
        setRecipes(planRes.data.recipes || []);
        setSummary(summaryRes.data);
      })
      .catch((error) => console.error('Error fetching meal plan details:', error))
      .finally(() => {
        if (!canceled) setLoading(false);
      });
    return () => {
      canceled = true;
    };
  }, [mealPlan.id]);

  return (
    <article className="h-panel h-meal-card">
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
        <div style={{ minWidth: 0 }}>
          <span className="h-eyebrow">Meal plan</span>
          <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 28, fontWeight: 600, letterSpacing: '-0.02em', margin: '4px 0 0' }}>
            {mealPlan.name}
          </h2>
        </div>
        <button type="button" className="h-btn h-btn-danger h-btn-sm h-btn-icon" onClick={() => onDelete(mealPlan.id)} aria-label={`Delete ${mealPlan.name}`}>
          <Icon name="trash" />
        </button>
      </div>

      {loading ? (
        <p className="h-muted" style={{ fontSize: 13.5 }}>Loading plan…</p>
      ) : (
        <>
          {recipes.length > 0 && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
              {recipes.slice(0, 4).map((recipe) => (
                <Link key={recipe.id} to={`/recipes/${recipe.id}`} style={{ borderRadius: 12, overflow: 'hidden', aspectRatio: '4 / 3', background: 'var(--paper-2)' }}>
                  <img src={resolveImageUrl(recipe.cover_image)} alt={recipe.title} style={{ width: '100%', height: '100%', objectFit: 'cover' }} onError={handleImageError} />
                </Link>
              ))}
            </div>
          )}

          {summary && (
            <div className="meta">
              <span><Icon name="book" />{summary.recipe_count} {summary.recipe_count === 1 ? 'recipe' : 'recipes'}</span>
              {summary.total_prep_time != null && <span><Icon name="clock" />{formatDuration(summary.total_prep_time)} prep</span>}
              {summary.total_cook_time != null && <span><Icon name="flame" />{formatDuration(summary.total_cook_time)} cook</span>}
              {summary.total_servings != null && <span><Icon name="users" />{summary.total_servings} servings</span>}
            </div>
          )}

          {recipes.length > 0 && (
            <p className="h-muted" style={{ fontSize: 13, lineHeight: 1.55 }}>
              {recipes.slice(0, 4).map((r) => r.title).join(' · ')}
              {recipes.length > 4 ? ` · +${recipes.length - 4} more` : ''}
            </p>
          )}

          <div className="h-card-actions">
            <Link to={`/meal-plans/${mealPlan.id}`} className="h-btn h-btn-primary h-btn-sm" style={{ flex: 1 }}>
              Open plan
              <Icon name="arrowR" />
            </Link>
          </div>
        </>
      )}
    </article>
  );
}
