import { check, supabase } from './supabase';
import { pricePerKg } from './calc';
import type { DailyTotal, Food, FoodEntry, Goals, Meal, Purchase, Theme, WeightLog } from './types';

const PAGE = 1000;

/** Supabase returns at most 1000 rows per request; page through everything. */
async function fetchAll<T>(
  build: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const res = await build(from, from + PAGE - 1);
    if (res.error) throw new Error(res.error.message);
    const rows = res.data ?? [];
    out.push(...rows);
    if (rows.length < PAGE) return out;
  }
}

const num = (v: unknown) => (v == null ? v : Number(v));
function normalize<T extends object>(row: T, keys: string[]): T {
  const r = { ...row } as Record<string, unknown>;
  for (const k of keys) if (k in r) r[k] = num(r[k]);
  return r as T;
}
const FOOD_NUM = ['kcal_100g', 'protein_100g', 'carbs_100g', 'fat_100g', 'serving_g', 'purchase_price_eur', 'purchase_qty_g'];
const ENTRY_NUM = [...FOOD_NUM, 'quantity_g', 'kcal', 'protein_g', 'carbs_g', 'fat_g', 'price_per_kg_eur', 'cost_eur'];
const PURCHASE_NUM = ['quantity_g', 'price_eur'];
const GOAL_NUM = ['start_weight_kg', 'target_weight_kg', 'kcal_goal', 'protein_goal_g', 'carbs_goal_g', 'fat_goal_g', 'weekly_budget_eur', 'monthly_budget_eur', 'birth_year', 'height_cm', 'pace_kg_week'];
const TOTAL_NUM = ['kcal', 'protein_g', 'carbs_g', 'fat_g', 'cost_eur', 'entries'];

async function uid(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const id = data.session?.user.id;
  if (!id) throw new Error('You are signed out. Please sign in again.');
  return id;
}

// ---------------------------------------------------------------- foods
let foodCache: Food[] | null = null;
export const invalidateFoods = () => {
  foodCache = null;
};

export async function listFoods(): Promise<Food[]> {
  if (foodCache) return foodCache;
  const rows = await fetchAll<Food>((a, b) => supabase.from('foods').select('*').order('name').range(a, b));
  foodCache = rows.map((r) => normalize(r, FOOD_NUM));
  return foodCache;
}

export type FoodInput = Omit<Food, 'id' | 'user_id' | 'source'>;

export async function createFood(input: FoodInput): Promise<Food> {
  const user_id = await uid();
  const row = check(await supabase.from('foods').insert({ ...input, user_id, source: 'Custom' }).select().single());
  invalidateFoods();
  return normalize(row as Food, FOOD_NUM);
}

export async function updateFood(id: string, input: FoodInput): Promise<void> {
  check(await supabase.from('foods').update(input).eq('id', id));
  invalidateFoods();
}

export async function deleteFood(id: string): Promise<void> {
  check(await supabase.from('foods').delete().eq('id', id));
  invalidateFoods();
}

// ---------------------------------------------------------------- prices
/** €/kg for a food: latest grocery purchase linked to it, else the custom food's own price info. */
export async function priceForFood(food: Food): Promise<number | null> {
  const res = await supabase
    .from('grocery_purchases')
    .select('price_eur, quantity_g')
    .eq('food_id', food.id)
    .order('purchase_date', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(1);
  const p = check(res)?.[0];
  if (p) return pricePerKg(Number(p.price_eur), Number(p.quantity_g));
  if (food.purchase_price_eur != null && food.purchase_qty_g) return pricePerKg(food.purchase_price_eur, food.purchase_qty_g);
  return null;
}

// ---------------------------------------------------------------- entries
export async function listEntries(from: string, to: string): Promise<FoodEntry[]> {
  const rows = await fetchAll<FoodEntry>((a, b) =>
    supabase
      .from('food_entries')
      .select('*')
      .gte('entry_date', from)
      .lte('entry_date', to)
      .order('entry_date')
      .order('created_at')
      .range(a, b),
  );
  return rows.map((r) => normalize(r, ENTRY_NUM));
}

export async function addEntry(food: Food, date: string, meal: Meal, grams: number): Promise<FoodEntry> {
  const user_id = await uid();
  const price = await priceForFood(food);
  const row = check(
    await supabase
      .from('food_entries')
      .insert({
        user_id,
        entry_date: date,
        meal,
        food_id: food.id,
        food_name: food.name,
        category: food.category,
        state: food.state,
        quantity_g: grams,
        kcal_100g: food.kcal_100g,
        protein_100g: food.protein_100g,
        carbs_100g: food.carbs_100g,
        fat_100g: food.fat_100g,
        price_per_kg_eur: price,
      })
      .select()
      .single(),
  );
  return normalize(row as FoodEntry, ENTRY_NUM);
}

export async function updateEntry(id: string, patch: { quantity_g?: number; meal?: Meal; entry_date?: string }): Promise<void> {
  check(await supabase.from('food_entries').update(patch).eq('id', id));
}

export async function deleteEntry(id: string): Promise<void> {
  check(await supabase.from('food_entries').delete().eq('id', id));
}

/** Copy entries (with their snapshot values) from one day to another. */
export async function copyEntries(fromDate: string, toDate: string, meal: Meal | 'all'): Promise<number> {
  const user_id = await uid();
  let q = supabase.from('food_entries').select('*').eq('entry_date', fromDate);
  if (meal !== 'all') q = q.eq('meal', meal);
  const src = check(await q) as FoodEntry[];
  if (!src.length) return 0;
  const rows = src.map((e) => ({
    user_id,
    entry_date: toDate,
    meal: e.meal,
    food_id: e.food_id,
    food_name: e.food_name,
    category: e.category,
    state: e.state,
    quantity_g: e.quantity_g,
    kcal_100g: e.kcal_100g,
    protein_100g: e.protein_100g,
    carbs_100g: e.carbs_100g,
    fat_100g: e.fat_100g,
    price_per_kg_eur: e.price_per_kg_eur,
  }));
  check(await supabase.from('food_entries').insert(rows));
  return rows.length;
}

export interface FrequentFood {
  food_id: string;
  count: number;
  lastQty: number;
}

/** Most logged foods over the last 60 days, with the last quantity used. */
export async function frequentFoods(sinceIso: string, limit = 8): Promise<FrequentFood[]> {
  const rows = await fetchAll<{ food_id: string | null; quantity_g: number; created_at: string }>((a, b) =>
    supabase
      .from('food_entries')
      .select('food_id, quantity_g, created_at')
      .gte('entry_date', sinceIso)
      .not('food_id', 'is', null)
      .order('created_at', { ascending: false })
      .range(a, b),
  );
  const map = new Map<string, FrequentFood>();
  for (const r of rows) {
    if (!r.food_id) continue;
    const f = map.get(r.food_id);
    if (f) f.count++;
    else map.set(r.food_id, { food_id: r.food_id, count: 1, lastQty: Number(r.quantity_g) });
  }
  return [...map.values()].sort((a, b) => b.count - a.count).slice(0, limit);
}

// ---------------------------------------------------------------- daily totals
export async function dailyTotals(from: string, to: string): Promise<DailyTotal[]> {
  const rows = await fetchAll<DailyTotal>((a, b) =>
    supabase.from('daily_totals').select('*').gte('entry_date', from).lte('entry_date', to).order('entry_date').range(a, b),
  );
  return rows.map((r) => normalize(r, TOTAL_NUM));
}

export async function loggedDates(): Promise<string[]> {
  const rows = await fetchAll<{ entry_date: string }>((a, b) =>
    supabase.from('daily_totals').select('entry_date').order('entry_date').range(a, b),
  );
  return rows.map((r) => r.entry_date);
}

// ---------------------------------------------------------------- purchases
export async function listPurchases(from: string, to: string): Promise<Purchase[]> {
  const rows = await fetchAll<Purchase>((a, b) =>
    supabase
      .from('grocery_purchases')
      .select('*')
      .gte('purchase_date', from)
      .lte('purchase_date', to)
      .order('purchase_date', { ascending: false })
      .order('created_at', { ascending: false })
      .range(a, b),
  );
  return rows.map((r) => normalize(r, PURCHASE_NUM));
}

export type PurchaseInput = Omit<Purchase, 'id' | 'created_at'>;

export async function savePurchase(input: PurchaseInput, id?: string): Promise<void> {
  if (id) check(await supabase.from('grocery_purchases').update(input).eq('id', id));
  else check(await supabase.from('grocery_purchases').insert({ ...input, user_id: await uid() }));
}

export async function deletePurchase(id: string): Promise<void> {
  check(await supabase.from('grocery_purchases').delete().eq('id', id));
}

// ---------------------------------------------------------------- weight
export async function listWeights(): Promise<WeightLog[]> {
  const rows = await fetchAll<WeightLog>((a, b) =>
    supabase.from('weight_logs').select('id, log_date, weight_kg').order('log_date').range(a, b),
  );
  return rows.map((r) => normalize(r, ['weight_kg']));
}

export async function saveWeight(date: string, kg: number): Promise<void> {
  const user_id = await uid();
  check(await supabase.from('weight_logs').upsert({ user_id, log_date: date, weight_kg: kg }, { onConflict: 'user_id,log_date' }));
}

export async function deleteWeight(id: string): Promise<void> {
  check(await supabase.from('weight_logs').delete().eq('id', id));
}

// ---------------------------------------------------------------- goals / prefs / profile
export async function getGoals(): Promise<Goals> {
  const user_id = await uid();
  const row = check(await supabase.from('user_goals').select('*').eq('user_id', user_id).maybeSingle());
  if (row) return withGoalDefaults(normalize(row as Goals, GOAL_NUM));
  // Row is normally created by the signup trigger; create it if missing.
  const created = check(await supabase.from('user_goals').insert({ user_id }).select().single());
  return withGoalDefaults(normalize(created as Goals, GOAL_NUM));
}

// Databases created before migration 002 have no body-data columns yet.
function withGoalDefaults(g: Goals): Goals {
  return {
    ...g,
    sex: g.sex ?? null,
    birth_year: g.birth_year ?? null,
    height_cm: g.height_cm ?? null,
    activity: g.activity ?? null,
    pace_kg_week: g.pace_kg_week ?? 0.5,
    auto_targets: g.auto_targets ?? true,
  };
}

export const MIGRATION_HINT =
  'Your database needs a one-time update for automatic calorie targets: in Supabase open SQL Editor, paste supabase/migrations/002_auto_targets.sql, and click Run. Then save again.';

export async function saveGoals(patch: Partial<Omit<Goals, 'user_id'>>): Promise<void> {
  const user_id = await uid();
  const res = await supabase.from('user_goals').upsert({ user_id, ...patch });
  // PGRST204 = a column in the payload doesn't exist yet (migration not run).
  const e = res.error as { code?: string; message: string } | null;
  if (e && (e.code === 'PGRST204' || (/column/i.test(e.message) && /schema cache/i.test(e.message)))) throw new Error(MIGRATION_HINT);
  check(res);
}

export async function getPreferences(): Promise<{ theme: Theme }> {
  const user_id = await uid();
  const row = check(await supabase.from('user_preferences').select('theme').eq('user_id', user_id).maybeSingle());
  return { theme: ((row as { theme: Theme } | null)?.theme ?? 'system') as Theme };
}

export async function savePreferences(theme: Theme): Promise<void> {
  const user_id = await uid();
  check(await supabase.from('user_preferences').upsert({ user_id, theme }));
}

export async function getProfile(): Promise<{ display_name: string | null }> {
  const id = await uid();
  const row = check(await supabase.from('profiles').select('display_name').eq('id', id).maybeSingle());
  return { display_name: (row as { display_name: string | null } | null)?.display_name ?? null };
}

export async function saveProfile(display_name: string): Promise<void> {
  const id = await uid();
  check(await supabase.from('profiles').upsert({ id, display_name: display_name.trim() || null }));
}
