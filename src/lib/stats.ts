import { addDays, daysBetween, startOfWeek } from './dates';
import type { GoalType } from './types';

/** Consecutive days with at least one entry, ending today (or yesterday if today is not logged yet). */
export function trackingStreak(loggedDates: Iterable<string>, todayIso: string): number {
  const set = new Set(loggedDates);
  let day = set.has(todayIso) ? todayIso : addDays(todayIso, -1);
  let n = 0;
  while (set.has(day)) {
    n++;
    day = addDays(day, -1);
  }
  return n;
}

export function longestStreak(loggedDates: Iterable<string>): number {
  const sorted = [...new Set(loggedDates)].sort();
  let best = 0;
  let run = 0;
  let prev: string | null = null;
  for (const d of sorted) {
    run = prev && daysBetween(prev, d) === 1 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  return best;
}

/** Share of the distance from start to target already covered, 0..1. Null when not computable. */
export function weightProgress(
  goal: GoalType,
  start: number | null,
  current: number | null,
  target: number | null,
): number | null {
  if (start == null || current == null || target == null) return null;
  if (goal === 'maintain') return Math.abs(current - target) <= 1 ? 1 : Math.max(0, 1 - (Math.abs(current - target) - 1) / 5);
  const total = goal === 'loss' ? start - target : target - start;
  if (total <= 0) return null;
  const done = goal === 'loss' ? start - current : current - start;
  return Math.max(0, Math.min(1, done / total));
}

/** Days logged per week (Mon-Sun) for the last n weeks, oldest first. */
export function weeklyConsistency(loggedDates: Iterable<string>, todayIso: string, weeks = 4) {
  const set = new Set(loggedDates);
  const out: { weekStart: string; days: number; possible: number }[] = [];
  const thisWeek = startOfWeek(todayIso);
  for (let w = weeks - 1; w >= 0; w--) {
    const ws = addDays(thisWeek, -7 * w);
    let days = 0;
    let possible = 0;
    for (let i = 0; i < 7; i++) {
      const d = addDays(ws, i);
      if (d > todayIso) break;
      possible++;
      if (set.has(d)) days++;
    }
    out.push({ weekStart: ws, days, possible });
  }
  return out;
}

export interface Milestone {
  id: string;
  label: string;
  achieved: boolean;
}

export function milestones(opts: {
  totalDaysLogged: number;
  longestStreak: number;
  progress: number | null;
  goal: GoalType;
}): Milestone[] {
  const { totalDaysLogged, longestStreak: ls, progress, goal } = opts;
  const list: Milestone[] = [
    { id: 'first', label: 'First day logged', achieved: totalDaysLogged >= 1 },
    { id: 'streak3', label: '3-day streak', achieved: ls >= 3 },
    { id: 'streak7', label: '7-day streak', achieved: ls >= 7 },
    { id: 'streak30', label: '30-day streak', achieved: ls >= 30 },
    { id: 'days50', label: '50 days logged', achieved: totalDaysLogged >= 50 },
  ];
  if (goal !== 'maintain' && progress != null) {
    for (const p of [25, 50, 75, 100]) {
      list.push({ id: `goal${p}`, label: p === 100 ? 'Goal weight reached' : `${p}% of the way to your goal`, achieved: progress * 100 >= p - 0.001 });
    }
  }
  return list;
}

/**
 * One short, supportive message based on real numbers.
 * Never praises eating far below the goal and never uses guilt.
 */
export function motivation(opts: {
  kcal: number;
  kcalGoal: number | null;
  protein: number;
  proteinGoal: number | null;
  streak: number;
  progress: number | null;
  entriesToday: number;
  hour: number;
}): string {
  const { kcal, kcalGoal, protein, proteinGoal, streak, progress, entriesToday, hour } = opts;
  if (entriesToday === 0) {
    if (streak > 0) return `You're on a ${streak}-day streak. Log your first meal to keep it going.`;
    return 'Log your first meal today. A small, consistent habit beats a perfect one.';
  }
  if (progress != null && progress >= 1) return 'You reached your goal weight. Consider switching to maintenance in Goals.';
  if (kcalGoal && kcal > kcalGoal * 1.15) return 'Over your calorie goal today. That happens; tomorrow is a fresh start.';
  if (kcalGoal && hour >= 20 && kcal < kcalGoal * 0.6)
    return 'You are well under your calorie goal today. Eating enough helps you keep muscle and energy.';
  if (proteinGoal && protein >= proteinGoal) return 'Protein goal hit. That supports your lean muscle goal.';
  if (proteinGoal && kcalGoal && kcal >= kcalGoal * 0.5 && protein < proteinGoal * 0.5)
    return 'Protein is running low compared to calories. A lean protein serving would help.';
  if (streak >= 7) return `${streak} days in a row. Consistency like this is what makes progress.`;
  if (progress != null && progress >= 0.5) return `More than halfway to your target (${Math.round(progress * 100)}%). Keep it steady.`;
  if (progress != null && progress > 0) return `${Math.round(progress * 100)}% of the way to your target weight. Nice work.`;
  return 'Good job logging today. Every entry makes your numbers more accurate.';
}

/** Weekly change implied by a goal, in kg/week. Used to warn about aggressive targets. */
export function requiredWeeklyChange(current: number | null, target: number | null, todayIso: string, targetDate: string | null) {
  if (current == null || target == null || !targetDate) return null;
  const days = daysBetween(todayIso, targetDate);
  if (days <= 0) return null;
  return ((target - current) / days) * 7;
}
