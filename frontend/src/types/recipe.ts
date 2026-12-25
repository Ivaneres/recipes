export interface Ingredient {
  name: string;
  quantity?: number | null;
  unit?: string | null;
}

export interface Recipe {
  id: number;
  title: string;
  cover_image: string | null;
  description?: string | null;
  ingredients?: Ingredient[] | null;
  instructions?: string | null;
  prep_time_minutes?: number | null;
  cook_time_minutes?: number | null;
  servings?: number | null;
  difficulty?: string | null;
  calories?: number | null;
  source_url?: string | null;
  is_private?: boolean;
  created_by?: number;
  author_username?: string | null;
  created_at?: string;
  updated_at?: string;
  tags?: string[];
  rating_average?: number | null;
  rating_count?: number;
  is_favorited?: boolean;
}
