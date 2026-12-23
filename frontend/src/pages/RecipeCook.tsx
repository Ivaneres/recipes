import * as React from 'react';
import { Link, useParams } from 'react-router-dom';
import api from '../services/api';
import { Icon } from '../components/hearth/Icon';
import { Dialog } from '../components/ui/Dialog';
import { clearCookProgress, loadCookProgress, pushRecentCook, saveCookProgress } from '../utils/cookStorage';
import { extractSteps } from '../utils/recipeSteps';
import { formatAmount, parseStepTimer } from '../utils/recipeDisplay';
import type { Recipe } from '../types/recipe';

function fmtTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function RecipeCook() {
  const { id } = useParams<{ id: string }>();
  const recipeId = Number(id);

  const [recipe, setRecipe] = React.useState<Recipe | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [notFound, setNotFound] = React.useState(false);

  const [stepIndex, setStepIndex] = React.useState(0);
  const [checkedIngredients, setCheckedIngredients] = React.useState<Set<number>>(new Set());
  const [checkedSteps, setCheckedSteps] = React.useState<Set<number>>(new Set());
  const [finished, setFinished] = React.useState(false);
  const [startOverOpen, setStartOverOpen] = React.useState(false);
  const [mobileIngOpen, setMobileIngOpen] = React.useState(false);

  const [timerRemaining, setTimerRemaining] = React.useState<number | null>(null);
  const [timerRunning, setTimerRunning] = React.useState(false);
  const [timerDone, setTimerDone] = React.useState(false);

  const initializedRef = React.useRef(false);
  const steps = React.useMemo(() => (recipe ? extractSteps(recipe.instructions || '') : []), [recipe]);
  const currentStep = steps[stepIndex] ?? '';
  const stepTimer = React.useMemo(() => parseStepTimer(currentStep), [currentStep]);

  React.useEffect(() => {
    let canceled = false;
    if (!Number.isFinite(recipeId) || recipeId <= 0) {
      setNotFound(true);
      setLoading(false);
      return;
    }
    setLoading(true);
    setNotFound(false);
    initializedRef.current = false;
    api
      .get<Recipe>(`/recipes/${recipeId}`)
      .then((res) => {
        if (canceled) return;
        setRecipe(res.data);
        const saved = loadCookProgress(recipeId);
        if (saved) {
          setStepIndex(Math.max(0, saved.stepIndex ?? 0));
          setCheckedIngredients(new Set(saved.checkedIngredients ?? []));
          setCheckedSteps(new Set(saved.checkedSteps ?? []));
          setFinished(!!saved.finished);
        } else {
          setStepIndex(0);
          setCheckedIngredients(new Set());
          setCheckedSteps(new Set());
          setFinished(false);
        }
        pushRecentCook(recipeId, res.data.title);
        initializedRef.current = true;
      })
      .catch((err) => {
        console.error('Error loading recipe for cook mode:', err);
        if (!canceled) setNotFound(true);
      })
      .finally(() => {
        if (!canceled) setLoading(false);
      });
    return () => {
      canceled = true;
    };
  }, [recipeId]);

  // Keep the step index valid once steps are known.
  React.useEffect(() => {
    if (steps.length === 0) return;
    setStepIndex((i) => Math.max(0, Math.min(i, steps.length - 1)));
  }, [steps.length]);

  // Persist progress locally whenever it changes (after initial load).
  React.useEffect(() => {
    if (!recipe || !initializedRef.current) return;
    const t = window.setTimeout(() => {
      saveCookProgress({
        recipeId,
        title: recipe.title,
        checkedIngredients: Array.from(checkedIngredients),
        checkedSteps: Array.from(checkedSteps),
        stepIndex,
        finished,
        updatedAt: Date.now(),
      });
    }, 150);
    return () => window.clearTimeout(t);
  }, [recipe, recipeId, checkedIngredients, checkedSteps, stepIndex, finished]);

  // Reset the timer when moving to a different step.
  React.useEffect(() => {
    setTimerRunning(false);
    setTimerDone(false);
    setTimerRemaining(stepTimer != null ? stepTimer * 60 : null);
  }, [stepIndex, stepTimer]);

  // Tick the countdown.
  React.useEffect(() => {
    if (!timerRunning) return;
    const handle = window.setInterval(() => {
      setTimerRemaining((prev) => (prev == null ? prev : Math.max(0, prev - 1)));
    }, 1000);
    return () => window.clearInterval(handle);
  }, [timerRunning]);

  React.useEffect(() => {
    if (timerRunning && timerRemaining === 0) {
      setTimerRunning(false);
      setTimerDone(true);
    }
  }, [timerRemaining, timerRunning]);

  const goToStep = (nextIndex: number) => {
    if (nextIndex < 0 || nextIndex >= steps.length || nextIndex === stepIndex) return;
    setStepIndex(nextIndex);
  };

  const toggleIngredient = (index: number) => {
    setCheckedIngredients((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  };

  const completeCurrentStep = () => {
    const nextChecked = new Set(checkedSteps);
    nextChecked.add(stepIndex);
    setCheckedSteps(nextChecked);
    if (nextChecked.size >= steps.length) {
      setFinished(true);
      return;
    }
    let next = stepIndex + 1;
    while (next < steps.length && nextChecked.has(next)) next += 1;
    if (next >= steps.length) next = steps.findIndex((_, i) => !nextChecked.has(i));
    setStepIndex(next);
  };

  const goNextFromDone = () => {
    if (checkedSteps.size >= steps.length) {
      setFinished(true);
      return;
    }
    let next = stepIndex + 1;
    while (next < steps.length && checkedSteps.has(next)) next += 1;
    if (next >= steps.length) next = steps.findIndex((_, i) => !checkedSteps.has(i));
    setStepIndex(next);
  };

  const undoCurrentStep = () => {
    setFinished(false);
    setCheckedSteps((prev) => {
      const next = new Set(prev);
      next.delete(stepIndex);
      return next;
    });
  };

  const restartRecipe = () => {
    clearCookProgress(recipeId);
    setCheckedIngredients(new Set());
    setCheckedSteps(new Set());
    setStepIndex(0);
    setFinished(false);
    setStartOverOpen(false);
    setTimerRunning(false);
    setTimerDone(false);
    setTimerRemaining(stepTimer != null ? stepTimer * 60 : null);
  };

  const toggleTimer = () => {
    if (timerRemaining == null) return;
    if (timerRunning) {
      setTimerRunning(false);
      return;
    }
    if (timerRemaining <= 0) {
      setTimerRemaining((stepTimer ?? 0) * 60);
      setTimerDone(false);
    }
    setTimerRunning(true);
  };

  const resetTimer = () => {
    setTimerRunning(false);
    setTimerDone(false);
    setTimerRemaining(stepTimer != null ? stepTimer * 60 : null);
  };
  if (loading) {
    return (
      <div className="h-wrap" style={{ padding: '28px 0' }}>
        <div className="h-skeleton" style={{ height: 420, borderRadius: 30 }} />
        <p className="h-muted" style={{ marginTop: 14, fontSize: 13 }}>Loading cook mode…</p>
      </div>
    );
  }

  if (notFound || !recipe) {
    return (
      <div className="h-wrap" style={{ padding: '40px 0' }}>
        <div className="h-empty">
          <strong>Recipe not found</strong>
          <p>It may have been removed, or the link is a little off.</p>
          <Link to="/recipes" className="h-btn h-btn-primary" style={{ marginTop: 18 }}>
            Back to recipes
          </Link>
        </div>
      </div>
    );
  }

  if (finished) {
    return (
      <div className="h-cook-page">
        <div className="h-wrap" style={{ padding: '40px 0' }}>
          <div className="h-panel h-finish" style={{ maxWidth: 720, margin: '0 auto' }}>
            <div className="h-finish-plate">
              <Icon name="chef" />
            </div>
            <span className="h-eyebrow">All {steps.length} steps complete</span>
            <h2>Dinner is served.</h2>
            <p>
              You cooked <strong>{recipe.title}</strong> from start to finish. Your progress is saved so you can look
              back at it any time, or start fresh.
            </p>
            <div className="h-finish-actions">
              <Link to="/recipes" className="h-btn h-btn-primary h-btn-lg">
                Back to recipes
              </Link>
              <button type="button" className="h-btn h-btn-ghost h-btn-lg" onClick={restartRecipe}>
                Cook it again
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const total = steps.length;
  const isCurrentDone = checkedSteps.has(stepIndex);
  const doneCount = checkedSteps.size;
  const pct = total > 0 ? Math.round((doneCount / total) * 100) : 0;
  const ings = recipe.ingredients ?? [];
  const ingsChecked = checkedIngredients.size;

  if (total === 0) {
    return (
      <div className="h-cook-page">
        <div className="h-wrap" style={{ padding: '24px 0' }}>
          <Link to={`/recipes/${recipe.id}`} className="h-back">
            <Icon name="chevL" /> Back to recipe
          </Link>
          <div className="h-empty" style={{ marginTop: 18 }}>
            <strong>No instructions yet</strong>
            <p>This recipe does not have any steps to cook through.</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="h-cook-page">
      <Dialog
        open={startOverOpen}
        title="Start this recipe over?"
        description="This clears your ticked ingredients and completed steps for this recipe."
        confirmText="Start over"
        cancelText="Keep cooking"
        onClose={() => setStartOverOpen(false)}
        onConfirm={restartRecipe}
      />

      <div className="h-cook-top">
        <div className="h-wrap">
          <div className="h-cook-top-in">
            <Link to={`/recipes/${recipe.id}`} className="h-back" aria-label="Back to recipe">
              <Icon name="chevL" />
            </Link>
            <div className="h-cook-title">
              <strong>{recipe.title}</strong>
              <span>
                Step {stepIndex + 1} of {total} · {doneCount} done · saves automatically
              </span>
            </div>
            <button type="button" className="h-btn h-btn-ghost h-btn-sm" onClick={() => setStartOverOpen(true)}>
              Start over
            </button>
          </div>
        </div>
        <div className="h-cook-progress" aria-hidden="true">
          <i style={{ width: `${pct}%` }} />
        </div>
      </div>

      <div className="h-wrap h-cook-layout">
        <button
          type="button"
          className="h-mobile-ing-toggle"
          onClick={() => setMobileIngOpen((v) => !v)}
          aria-expanded={mobileIngOpen}
        >
          <span>
            <Icon name="list" />
            Ingredients · {ingsChecked}/{ings.length} checked
          </span>
          <span>{mobileIngOpen ? 'Hide' : 'Show'}</span>
        </button>

        <aside className={`h-cook-ing ${mobileIngOpen ? 'open' : ''}`} aria-label="Ingredients">
          <h2>Ingredients</h2>
          <div className="sub">
            {ingsChecked} of {ings.length} checked · tap to tick off
          </div>
          {ings.length > 0 ? (
            <ul className="h-check-list">
              {ings.map((ing, idx) => {
                const checked = checkedIngredients.has(idx);
                return (
                  <li key={idx}>
                    <label>
                      <input type="checkbox" checked={checked} onChange={() => toggleIngredient(idx)} />
                      <span className="h-checkbox">
                        <Icon name="check" />
                      </span>
                      <span>
                        {ing.quantity != null && <strong>{formatAmount(ing.quantity)} </strong>}
                        {ing.unit && <strong>{ing.unit} </strong>}
                        {ing.name}
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="h-muted" style={{ fontSize: 13.5, marginTop: 12 }}>No ingredients listed.</p>
          )}
        </aside>

        <section className="h-step-stage" aria-label="Cooking step">
          <div className="h-stage-card" data-testid="current-step-card">
            <div className="h-stage-kicker">
              <span className="stepnum">
                Step {String(stepIndex + 1).padStart(2, '0')} / {String(total).padStart(2, '0')}
              </span>
              {isCurrentDone && (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, fontWeight: 600, color: 'var(--forest)' }}>
                  <Icon name="check" size={14} />
                  Completed
                </span>
              )}
            </div>

            <p className="h-stage-text" data-testid="current-step">
              {currentStep}
            </p>

            {stepTimer != null && timerRemaining != null && (
              <div className={`h-timer-widget ${timerDone ? 'done' : ''}`}>
                <Icon name="timer" />
                <span className="time">{fmtTime(timerRemaining)}</span>
                <button type="button" onClick={toggleTimer}>
                  {timerRemaining === 0 ? 'Restart' : timerRunning ? 'Pause' : 'Start'}
                </button>
                <button type="button" className="alt" onClick={resetTimer} aria-label="Reset timer" title="Reset timer">
                  ↺
                </button>
              </div>
            )}

            <div className="h-stage-actions">
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className="h-btn h-btn-ghost"
                  onClick={() => goToStep(stepIndex - 1)}
                  disabled={stepIndex === 0}
                >
                  <Icon name="chevL" />
                  Back
                </button>
                {isCurrentDone && (
                  <button type="button" className="h-btn h-btn-ghost" onClick={undoCurrentStep}>
                    Undo
                  </button>
                )}
              </div>
              <div className="right">
                {isCurrentDone ? (
                  <button type="button" className="h-btn h-btn-primary h-btn-lg" onClick={goNextFromDone}>
                    {stepIndex === total - 1 ? 'Finish cooking' : 'Next step'}
                    <Icon name="arrowR" />
                  </button>
                ) : (
                  <button
                    type="button"
                    className="h-btn h-btn-primary h-btn-lg"
                    data-testid="complete-step-button"
                    onClick={completeCurrentStep}
                  >
                    {stepIndex === total - 1 ? 'Complete & finish' : 'Done — next step'}
                    <Icon name="arrowR" />
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="h-step-dots" role="group" aria-label="Jump to step">
            {steps.map((_, i) => {
              const done = checkedSteps.has(i);
              return (
                <button
                  key={i}
                  type="button"
                  className={`${i === stepIndex ? 'current' : ''} ${done ? 'done' : ''}`}
                  onClick={() => goToStep(i)}
                  aria-label={`Step ${i + 1}${done ? ', completed' : ''}`}
                  aria-current={i === stepIndex ? 'step' : undefined}
                  data-testid={`step-map-item-${i}`}
                >
                  {done && i !== stepIndex ? <Icon name="check" /> : i + 1}
                </button>
              );
            })}
          </div>
          <p className="h-cook-tip">
            {stepIndex < total - 1
              ? `Up next: ${steps[stepIndex + 1].slice(0, 86)}${steps[stepIndex + 1].length > 86 ? '…' : ''}`
              : 'Last step — finish strong.'}
          </p>
        </section>
      </div>
    </div>
  );
}
