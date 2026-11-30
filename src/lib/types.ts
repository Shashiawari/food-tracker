export type FoodState = 'raw' | 'cooked' | 'na';
export type Meal = 'breakfast' | 'lunch' | 'dinner' | 'snack';
export type GoalType = 'loss' | 'gain' | 'maintain';
export type Theme = 'system' | 'light' | 'dark';

export const MEALS: { id: Meal; label: string }[] = [
  { id: 'breakfast', label: 'Breakfast' },
  { id: 'lunch', label: 'Lunch' },
  { id: 'dinner', label: 'Dinner' },
  { id: 'snack', label: 'Snacks' },
];

export const CATEGORIES = [
  'Meat & Poultry',
  'Fish & Seafood',
  'Eggs',
  'Rice & Grains',
  'Vegetables',
  'Fruits',
  'Dairy',
  'Lentils & Beans',
  'Nuts & Seeds',
  'Bread & Bakery',
  'Oils & Butter',
  'Indian Foods',
  'German Supermarket',
  'Snacks & Beverages',
  'Other',
] as const;

export const STATE_LABEL: Record<FoodState, string> = { raw: 'Raw', cooked: 'Cooked', na: '' };

export interface Food {
  id: string;
  user_id: string | null;
  name: string;
  category: string;
  state: FoodState;
  kcal_100g: number;
  protein_100g: number;
  carbs_100g: number;
  fat_100g: number;
  serving_g: number;
  purchase_price_eur: number | null;
  purchase_qty_g: number | null;
  source: string | null;
}

export interface FoodEntry {
  id: string;
  entry_date: string;
  meal: Meal;
  food_id: string | null;
  food_name: string;
  category: string;
  state: FoodState;
  quantity_g: number;
  kcal_100g: number;
  protein_100g: number;
  carbs_100g: number;
  fat_100g: number;
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  price_per_kg_eur: number | null;
  cost_eur: number | null;
  created_at: string;
}

export interface Purchase {
  id: string;
  purchase_date: string;
  food_id: string | null;
  item_name: string;
  category: string;
  quantity_g: number;
  price_eur: number;
  store: string | null;
  notes: string | null;
  created_at: string;
}

export interface WeightLog {
  id: string;
  log_date: string;
  weight_kg: number;
}

export interface Goals {
  user_id: string;
  goal_type: GoalType;
  start_weight_kg: number | null;
  target_weight_kg: number | null;
  target_date: string | null;
  kcal_goal: number | null;
  protein_goal_g: number | null;
  carbs_goal_g: number | null;
  fat_goal_g: number | null;
  weekly_budget_eur: number | null;
  monthly_budget_eur: number | null;
  // Body data for automatic targets (migration 002)
  sex: 'male' | 'female' | null;
  birth_year: number | null;
  height_cm: number | null;
  activity: 'sedentary' | 'light' | 'moderate' | 'active' | 'very_active' | null;
  pace_kg_week: number;
  auto_targets: boolean;
}

export interface DailyTotal {
  entry_date: string;
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  cost_eur: number;
  entries: number;
}

export interface Macros {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
}
