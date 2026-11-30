import type { Macros } from './types';

/** Round to a fixed number of decimals without floating point surprises (e.g. 1.005 -> 1.01). */
export function round(value: number, decimals = 1): number {
  if (!Number.isFinite(value)) return 0;
  const f = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * f) / f;
}

export interface Per100 {
  kcal_100g: number;
  protein_100g: number;
  carbs_100g: number;
  fat_100g: number;
}

/** Nutrition for a portion. 165 kcal/100 g x 200 g = 330 kcal. Mirrors the DB trigger. */
export function portionMacros(food: Per100, grams: number): Macros {
  const g = Number.isFinite(grams) && grams > 0 ? grams : 0;
  return {
    kcal: round((Number(food.kcal_100g) * g) / 100, 1),
    protein: round((Number(food.protein_100g) * g) / 100, 1),
    carbs: round((Number(food.carbs_100g) * g) / 100, 1),
    fat: round((Number(food.fat_100g) * g) / 100, 1),
  };
}

export function sumMacros(items: { kcal: number; protein_g: number; carbs_g: number; fat_g: number }[]): Macros {
  const t = items.reduce(
    (acc, e) => ({
      kcal: acc.kcal + Number(e.kcal),
      protein: acc.protein + Number(e.protein_g),
      carbs: acc.carbs + Number(e.carbs_g),
      fat: acc.fat + Number(e.fat_g),
    }),
    { kcal: 0, protein: 0, carbs: 0, fat: 0 },
  );
  return { kcal: round(t.kcal, 1), protein: round(t.protein, 1), carbs: round(t.carbs, 1), fat: round(t.fat, 1) };
}

/** €/kg from a purchase. 7.50 € for 1000 g = 7.50 €/kg. Returns null if quantity is invalid. */
export function pricePerKg(priceEur: number, quantityG: number): number | null {
  if (!(quantityG > 0) || !(priceEur >= 0)) return null;
  return round(priceEur / (quantityG / 1000), 2);
}

/** €/100 g from a purchase. */
export function costPer100g(priceEur: number, quantityG: number): number | null {
  if (!(quantityG > 0) || !(priceEur >= 0)) return null;
  return round((priceEur / quantityG) * 100, 2);
}

/** Estimated cost of a consumed portion. Mirrors the DB trigger. */
export function portionCost(pricePerKgEur: number | null | undefined, grams: number): number | null {
  if (pricePerKgEur == null || !(grams > 0)) return null;
  return round((Number(pricePerKgEur) * grams) / 1000, 2);
}

export function sumMoney(values: (number | null | undefined)[]): number {
  return round(values.reduce<number>((a, v) => a + (v == null ? 0 : Number(v)), 0), 2);
}

/** Fraction 0..1, safe for missing / zero goals. */
export function fraction(value: number, goal: number | null | undefined): number {
  if (!goal || goal <= 0) return 0;
  return Math.max(0, Math.min(1, value / goal));
}

const eur = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });
export const formatEur = (v: number | null | undefined) => (v == null ? '–' : eur.format(Number(v)));
export const formatNum = (v: number, decimals = 0) =>
  new Intl.NumberFormat('en-GB', { maximumFractionDigits: decimals, minimumFractionDigits: 0 }).format(v);
