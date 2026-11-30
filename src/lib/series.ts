import { round } from './calc';
import { eachDay, formatDay, startOfMonth, startOfWeek } from './dates';
import type { DailyTotal, Purchase, WeightLog } from './types';

export type View = 'daily' | 'weekly' | 'monthly';

export interface Point {
  label: string;
  value: number | null;
}

/**
 * Bucket daily data by day, week (Mon) or month.
 * Calories/protein: per-day value in daily view, average per *logged* day otherwise.
 * Costs: totals per bucket. Weight: last reading in the bucket.
 */
export function buildSeries(totals: DailyTotal[], purchases: Purchase[], weights: WeightLog[], from: string, to: string, view: View) {
  const bucketOf = (d: string) => (view === 'daily' ? d : view === 'weekly' ? startOfWeek(d) : startOfMonth(d));
  const keys = [...new Set(eachDay(from, to).map(bucketOf))];
  const label = (k: string) =>
    view === 'monthly'
      ? formatDay(k, { month: 'short', year: '2-digit' })
      : view === 'weekly'
        ? `Wk ${formatDay(k, { day: 'numeric', month: 'short' })}`
        : formatDay(k, { day: 'numeric', month: 'short' });

  type Agg = { kcal: number; protein: number; cost: number; days: number; grocery: number; weight: number | null };
  const agg = new Map<string, Agg>(keys.map((k) => [k, { kcal: 0, protein: 0, cost: 0, days: 0, grocery: 0, weight: null }]));
  for (const t of totals) {
    const a = agg.get(bucketOf(t.entry_date));
    if (!a || t.entries === 0) continue;
    a.kcal += t.kcal;
    a.protein += t.protein_g;
    a.cost += t.cost_eur;
    a.days++;
  }
  for (const p of purchases) {
    const a = agg.get(bucketOf(p.purchase_date));
    if (a) a.grocery += p.price_eur;
  }
  for (const w of [...weights].sort((x, y) => x.log_date.localeCompare(y.log_date))) {
    const a = agg.get(bucketOf(w.log_date));
    if (a) a.weight = w.weight_kg;
  }
  const pts = (fn: (a: Agg) => number | null): Point[] => keys.map((k) => ({ label: label(k), value: fn(agg.get(k)!) }));
  const avg = (v: number, n: number) => (view === 'daily' ? round(v, 1) : n ? round(v / n, 1) : 0);
  return {
    kcal: pts((a) => avg(a.kcal, a.days)),
    protein: pts((a) => avg(a.protein, a.days)),
    cost: pts((a) => round(a.cost, 2)),
    grocery: pts((a) => round(a.grocery, 2)),
    weight: pts((a) => a.weight),
  };
}
