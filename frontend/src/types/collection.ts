import type { Recipe } from './recipe';

export interface Collection {
  id: number;
  name: string;
  note: string;
  user_id?: number;
  created_at?: string;
  updated_at?: string;
  recipes: Recipe[];
}
