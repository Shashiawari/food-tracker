// Daily calorie and macro targets from body data.
// BMR: Mifflin-St Jeor (1990), the equation recommended by the Academy of Nutrition and Dietetics
// for estimating resting energy needs. TDEE = BMR x activity factor. 1 kg of body weight ~ 7700 kcal.
import type { GoalType } from './types';
import { addDays, today } from './dates';

export type Sex = 'male' | 'female';
export type Activity = 'sedentary' | 'light' | 'moderate' | 'active' | 'very_active';

export const ACTIVITY: { id: Activity; label: string; hint: string; factor: number }[] = [
  { id: 'sedentary', label: 'Sedentary', hint: 'Desk job, little or no exercise', factor: 1.2 },
  { id: 'light', label: 'Lightly active', hint: 'Exercise 1–3 days a week', factor: 1.375 },
  { id: 'moderate', label: 'Moderately active', hint: 'Exercise 3–5 days a week', factor: 1.55 },
  { id: 'active', label: 'Very active', hint: 'Hard exercise 6–7 days a week', factor: 1.725 },
  { id: 'very_active', label: 'Extremely active', hint: 'Physical job plus daily training', factor: 1.9 },
];

export const PACES: { value: number; label: string }[] = [
  { value: 0.25, label: '0.25 kg / week (easy)' },
  { value: 0.5, label: '0.5 kg / week (recommended)' },
  { value: 0.75, label: '0.75 kg / week (faster)' },
  { value: 1, label: '1 kg / week (aggressive)' },
];

const KCAL_PER_KG = 7700;
/** Lowest daily intake the app will suggest without medical supervision. */
export const KCAL_FLOOR: Record<Sex, number> = { male: 1500, female: 1200 };
/** Protein per kg of reference body weight. Higher while losing, to help keep muscle. */
const PROTEIN_PER_KG: Record<GoalType, number> = { loss: 2.0, maintain: 1.6, gain: 1.8 };
/** Lean-gain cap: faster gains are mostly fat. */
const MAX_GAIN_PACE = 0.5;

export interface BodyInput {
  sex: Sex;
  age: number;
  heightCm: number;
  weightKg: number;
  activity: Activity;
  goal: GoalType;
  targetKg: number | null;
  paceKgWeek: number;
}

export interface Targets {
  bmr: number;
  maintenance: number;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  /** kg per week actually planned after safety limits (negative = loss). */
  weeklyChange: number;
  /** Estimated date the target weight is reached, or null. */
  reachBy: string | null;
  notes: string[];
}

export function bmr(sex: Sex, age: number, heightCm: number, weightKg: number): number {
  return 10 * weightKg + 6.25 * heightCm - 5 * age + (sex === 'male' ? 5 : -161);
}

export function activityFactor(a: Activity): number {
  return ACTIVITY.find((x) => x.id === a)?.factor ?? 1.2;
}

const round10 = (x: number) => Math.round(x / 10) * 10;

export function calcTargets(b: BodyInput, from: string = today()): Targets {
  const notes: string[] = [];
  const base = bmr(b.sex, b.age, b.heightCm, b.weightKg);
  const maintenance = base * activityFactor(b.activity);

  // Goal direction follows the target when one is set, so "loss" with a higher target can't happen.
  let goal = b.goal;
  if (b.targetKg != null && goal !== 'maintain') {
    if (Math.abs(b.targetKg - b.weightKg) < 0.1) goal = 'maintain';
  }

  let pace = goal === 'maintain' ? 0 : Math.max(0, b.paceKgWeek);
  if (goal === 'loss') {
    const maxPace = b.weightKg * 0.01; // ~1% of body weight per week
    if (pace > maxPace) {
      pace = maxPace;
      notes.push(`Pace limited to ${maxPace.toFixed(2)} kg/week (about 1% of your body weight), the usual safe maximum.`);
    }
  }
  if (goal === 'gain' && pace > MAX_GAIN_PACE) {
    pace = MAX_GAIN_PACE;
    notes.push(`Gain pace limited to ${MAX_GAIN_PACE} kg/week; faster gains are mostly fat.`);
  }

  const daily = (pace * KCAL_PER_KG) / 7;
  let kcal = goal === 'loss' ? maintenance - daily : goal === 'gain' ? maintenance + daily : maintenance;

  const floor = Math.max(KCAL_FLOOR[b.sex], base);
  if (goal === 'loss' && kcal < floor) {
    kcal = floor;
    pace = ((maintenance - kcal) * 7) / KCAL_PER_KG;
    notes.push(`Calories kept at ${round10(floor)} kcal so you don't eat below your resting needs. Your loss will be about ${Math.max(0, pace).toFixed(2)} kg/week; adding activity speeds it up.`);
  }
  kcal = round10(kcal);

  // Protein on goal weight while losing (more accurate for higher body fat), current weight otherwise.
  const refKg = goal === 'loss' && b.targetKg != null ? b.targetKg : b.weightKg;
  const protein = Math.round(refKg * PROTEIN_PER_KG[goal]);
  const fat = Math.round(Math.max((kcal * 0.25) / 9, refKg * 0.6));
  const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));

  const weeklyChange = goal === 'loss' ? -pace : goal === 'gain' ? pace : 0;
  let reachBy: string | null = null;
  if (b.targetKg != null && pace > 0 && goal !== 'maintain') {
    const weeks = Math.abs(b.weightKg - b.targetKg) / pace;
    reachBy = addDays(from, Math.ceil(weeks * 7));
  }
  if (b.age < 18) notes.push('These formulas are made for adults. Under 18, please plan with a doctor or dietitian.');

  return { bmr: Math.round(base), maintenance: round10(maintenance), kcal, protein, carbs, fat, weeklyChange: Math.round(weeklyChange * 100) / 100, reachBy, notes };
}

/** Accepts centimetres ("173") or feet/inches ("5'8", "5'8\"", "5 8", "5ft 8in"). Returns cm or NaN. */
export function parseHeight(input: string): number {
  const s = input.trim().toLowerCase().replace(',', '.');
  if (!s) return NaN;
  const ft = s.match(/^(\d)(?:\s*(?:'|’|ft|feet|foot)\s*|\s+)(\d{1,2}(?:\.\d+)?)?\s*(?:"|”|in|inch|inches)?$/);
  if (ft) {
    const inches = Number(ft[1]) * 12 + (ft[2] ? Number(ft[2]) : 0);
    return Math.round(inches * 2.54 * 10) / 10;
  }
  const cm = Number(s.replace(/\s*cm$/, ''));
  return Number.isFinite(cm) ? cm : NaN;
}

/** Targets for saved goals + the latest weight, or null when body data is incomplete. */
export function targetsFromGoals(
  g: { sex: Sex | null; birth_year: number | null; height_cm: number | null; activity: Activity | null; goal_type: GoalType; target_weight_kg: number | null; pace_kg_week: number },
  weightKg: number | null,
  on: string = today(),
): Targets | null {
  const age = ageFromBirthYear(g.birth_year, on);
  if (!g.sex || age == null || !g.height_cm || !g.activity || !weightKg) return null;
  return calcTargets({ sex: g.sex, age, heightCm: g.height_cm, weightKg, activity: g.activity, goal: g.goal_type, targetKg: g.target_weight_kg, paceKgWeek: g.pace_kg_week }, on);
}

/** The goal fields that automatic mode writes. */
export function targetsPatch(t: Targets) {
  return { kcal_goal: t.kcal, protein_goal_g: t.protein, carbs_goal_g: t.carbs, fat_goal_g: t.fat, target_date: t.reachBy };
}

export function ageFromBirthYear(birthYear: number | null, on: string = today()): number | null {
  return birthYear == null ? null : Number(on.slice(0, 4)) - birthYear;
}
