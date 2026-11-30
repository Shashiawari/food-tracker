import { isValidISODate } from './dates';

/** Parse a user-typed number; accepts "1,5" (German decimal comma). Returns NaN when invalid. */
export function parseNum(input: string | number | null | undefined): number {
  if (input == null) return NaN;
  if (typeof input === 'number') return input;
  const s = input.trim().replace(',', '.');
  if (s === '' || !/^-?\d*\.?\d+$/.test(s)) return NaN;
  return Number(s);
}

/** Optional number: '' -> null, invalid -> NaN. */
export function parseOptNum(input: string): number | null {
  return input.trim() === '' ? null : parseNum(input);
}

export type Errors = Record<string, string>;

export function req(errors: Errors, key: string, ok: boolean, msg: string) {
  if (!ok && !errors[key]) errors[key] = msg;
}

export const rules = {
  grams: (v: number) => Number.isFinite(v) && v > 0 && v <= 5000,
  bigGrams: (v: number) => Number.isFinite(v) && v > 0 && v <= 1_000_000,
  price: (v: number) => Number.isFinite(v) && v >= 0 && v <= 100_000,
  kcal: (v: number) => Number.isFinite(v) && v >= 0 && v <= 900,
  macro: (v: number) => Number.isFinite(v) && v >= 0 && v <= 100,
  weight: (v: number) => Number.isFinite(v) && v >= 20 && v <= 400,
  date: (v: string) => isValidISODate(v),
  name: (v: string) => v.trim().length >= 1 && v.trim().length <= 120,
};

export function validateFoodValues(f: { kcal: number; protein: number; carbs: number; fat: number }, e: Errors) {
  req(e, 'kcal', rules.kcal(f.kcal), 'Calories must be between 0 and 900 per 100 g');
  req(e, 'protein', rules.macro(f.protein), 'Protein must be 0–100 g');
  req(e, 'carbs', rules.macro(f.carbs), 'Carbs must be 0–100 g');
  req(e, 'fat', rules.macro(f.fat), 'Fat must be 0–100 g');
  if (f.protein + f.carbs + f.fat > 100.5) e.macros = 'Protein + carbs + fat cannot exceed 100 g per 100 g';
  const atwater = 4 * f.protein + 4 * f.carbs + 9 * f.fat;
  if (atwater - f.kcal > Math.max(30, f.kcal * 0.3)) {
    e.kcal = e.kcal || `Calories look too low for these macros (macros alone give ~${Math.round(atwater)} kcal)`;
  }
}
