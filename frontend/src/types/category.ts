import type { Recipe } from './recipe';

export interface CategorySummary {
  id: number;
  name: string;
  slug: string;
  cover_recipe_id: number | null;
  cover_image: string | null;
  position: number;
  recipe_count: number;
}

export interface CategoryDetail extends CategorySummary {
  recipes: Recipe[];
}

export interface AutoAssignSuggestion {
  recipe_id: number;
  recipe_title: string;
  recipe_image: string | null;
  category_id: number;
  category_name: string;
  confidence: number;
  reason: string;
}

export interface AutoAssignResponse {
  suggestions: AutoAssignSuggestion[];
  unassigned_count: number;
  message?: string | null;
}

export interface AssignmentItem {
  recipe_id: number;
  category_id: number;
}
