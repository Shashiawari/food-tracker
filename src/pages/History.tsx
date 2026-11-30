import { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { dailyTotals, listEntries, listPurchases, listWeights } from '../lib/api';
import { formatEur, formatNum, round, sumMoney } from '../lib/calc';
import { downloadCsv, toCsv } from '../lib/csv';
import { addDays, daysBetween, isValidISODate, today } from '../lib/dates';
import type { FoodEntry, Purchase, WeightLog } from '../lib/types';
import { useLoad } from '../lib/useLoad';
import { buildSeries, type View } from '../lib/series';
import { TrendBar, TrendLine } from '../components/Charts';
import { Card, Empty, ErrorBox, PageHeader, Segmented, Spinner, Stat } from '../components/ui';

const PRESETS = [
  { id: '7', label: '7 days' },
  { id: '30', label: '30 days' },
  { id: '90', label: '90 days' },
  { id: '365', label: '1 year' },
];

export default function History() {
  const t = today();
  const [from, setFrom] = useState(addDays(t, -29));
  const [to, setTo] = useState(t);
  const [view, setView] = useState<View>('daily');
  const valid = isValidISODate(from) && isValidISODate(to) && from <= to;

  const data = useLoad(async () => {
    if (!valid) return null;
    const [totals, purchases, weights, entries] = await Promise.all([dailyTotals(from, to), listPurchases(from, to), listWeights(), listEntries(from, to)]);
    return { totals, purchases, weights: weights.filter((w) => w.log_date >= from && w.log_date <= to), entries };
  }, [from, to, valid]);

  const d = data.data;
  const series = useMemo(() => (d ? buildSeries(d.totals, d.purchases, d.weights, from, to, view) : null), [d, from, to, view]);

  const summary = useMemo(() => {
    if (!d) return null;
    const logged = d.totals.filter((x) => x.entries > 0);
    const n = logged.length || 1;
    const rangeDays = daysBetween(from, to) + 1;
    const foodMap = new Map<string, { name: string; count: number; grams: number }>();
    for (const e of d.entries) {
      const key = `${e.food_name}|${e.state}`;
      const f = foodMap.get(key) ?? { name: e.state === 'na' ? e.food_name : `${e.food_name} (${e.state})`, count: 0, grams: 0 };
      f.count++;
      f.grams += e.quantity_g;
      foodMap.set(key, f);
    }
    return {
      daysLogged: logged.length,
      rangeDays,
      avgKcal: logged.length ? round(logged.reduce((a, x) => a + x.kcal, 0) / n, 0) : 0,
      avgProtein: logged.length ? round(logged.reduce((a, x) => a + x.protein_g, 0) / n, 0) : 0,
      avgCost: logged.length ? round(logged.reduce((a, x) => a + x.cost_eur, 0) / n, 2) : 0,
      grocery: sumMoney(d.purchases.map((p) => p.price_eur)),
      groceryPerDay: round(sumMoney(d.purchases.map((p) => p.price_eur)) / rangeDays, 2),
      topFoods: [...foodMap.values()].sort((a, b) => b.count - a.count).slice(0, 8),
      weightChange: d.weights.length >= 2 ? round(d.weights[d.weights.length - 1].weight_kg - d.weights[0].weight_kg, 1) : null,
    };
  }, [d, from, to]);

  function exportCsv(kind: 'entries' | 'purchases' | 'weights') {
    if (!d) return;
    if (kind === 'entries') {
      downloadCsv(
        `food-log_${from}_${to}.csv`,
        toCsv(
          ['date', 'meal', 'food', 'state', 'category', 'quantity_g', 'kcal', 'protein_g', 'carbs_g', 'fat_g', 'est_cost_eur'],
          d.entries.map((e: FoodEntry) => [e.entry_date, e.meal, e.food_name, e.state, e.category, e.quantity_g, e.kcal, e.protein_g, e.carbs_g, e.fat_g, e.cost_eur]),
        ),
      );
    } else if (kind === 'purchases') {
      downloadCsv(
        `grocery-purchases_${from}_${to}.csv`,
        toCsv(
          ['date', 'item', 'category', 'quantity_g', 'price_eur', 'price_per_kg_eur', 'store', 'notes'],
          d.purchases.map((p: Purchase) => [p.purchase_date, p.item_name, p.category, p.quantity_g, p.price_eur, round(p.price_eur / (p.quantity_g / 1000), 2), p.store, p.notes]),
        ),
      );
    } else {
      downloadCsv(`weight_${from}_${to}.csv`, toCsv(['date', 'weight_kg'], d.weights.map((w: WeightLog) => [w.log_date, w.weight_kg])));
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader title="History" subtitle="Trends, averages and exports" />

      <Card>
        <div className="grid grid-cols-2 items-end gap-3 sm:flex sm:flex-wrap">
          <label className="min-w-0 sm:w-44">
            <span className="label">From</span>
            <input type="date" className="input" value={from} max={to} onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label className="min-w-0 sm:w-44">
            <span className="label">To</span>
            <input type="date" className="input" value={to} min={from} max={t} onChange={(e) => setTo(e.target.value)} />
          </label>
          <div className="col-span-2 flex flex-wrap gap-1.5">
            {PRESETS.map((p) => (
              <button
                key={p.id}
                className="chip"
                onClick={() => {
                  setTo(t);
                  setFrom(addDays(t, -(Number(p.id) - 1)));
                }}
              >
                {p.label}
              </button>
            ))}
          </div>
          <div className="col-span-2 sm:ml-auto">
            <Segmented
              label="Group by"
              value={view}
              onChange={setView}
              options={[
                { id: 'daily', label: 'Daily' },
                { id: 'weekly', label: 'Weekly' },
                { id: 'monthly', label: 'Monthly' },
              ]}
            />
          </div>
        </div>
        {!valid && <p className="mt-2 text-sm text-red-700 dark:text-red-400">Choose a start date before the end date.</p>}
      </Card>

      {data.error && <ErrorBox message={data.error} onRetry={data.reload} />}
      {data.loading && !d ? (
        <Spinner />
      ) : !d || !summary || !series ? null : (
        <>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <Card>
              <Stat label="Avg kcal / day" value={formatNum(summary.avgKcal)} hint={`${summary.daysLogged} of ${summary.rangeDays} days logged`} />
            </Card>
            <Card>
              <Stat label="Avg protein / day" value={`${formatNum(summary.avgProtein)} g`} />
            </Card>
            <Card>
              <Stat label="Avg food cost / day" value={formatEur(summary.avgCost)} hint="estimated, eaten food" />
            </Card>
            <Card>
              <Stat label="Grocery spend" value={formatEur(summary.grocery)} hint={`${formatEur(summary.groceryPerDay)} per day`} />
            </Card>
          </div>

          {summary.daysLogged === 0 && d.purchases.length === 0 && d.weights.length === 0 ? (
            <Card>
              <Empty title="No data in this range" text="Log meals, purchases or weight to see trends here." />
            </Card>
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              <Card title={view === 'daily' ? 'Calories' : 'Calories · average per logged day'}>
                <TrendBar data={series.kcal} unit="kcal" />
              </Card>
              <Card title={view === 'daily' ? 'Protein' : 'Protein · average per logged day'}>
                <TrendBar data={series.protein} unit="g" color="var(--chart-2)" />
              </Card>
              <Card title={`Body weight${summary.weightChange != null ? ` · ${summary.weightChange > 0 ? '+' : ''}${summary.weightChange} kg` : ''}`}>
                {series.weight.filter((p) => p.value != null).length >= 2 ? (
                  <TrendLine data={series.weight} unit="kg" />
                ) : (
                  <p className="muted py-8 text-center text-sm">Needs at least two weigh-ins in this range.</p>
                )}
              </Card>
              <Card title="Grocery spending">
                <TrendBar data={series.grocery} unit="€" format={(v) => formatEur(v)} />
              </Card>
              <Card title="Estimated cost of food eaten">
                <TrendBar data={series.cost} unit="€" color="var(--chart-2)" format={(v) => formatEur(v)} />
              </Card>
              <Card title="Most eaten foods">
                {summary.topFoods.length === 0 ? (
                  <p className="muted text-sm">No foods logged in this range.</p>
                ) : (
                  <ol className="space-y-1.5 text-sm">
                    {summary.topFoods.map((f, i) => (
                      <li key={f.name} className="flex justify-between gap-2">
                        <span className="truncate">
                          <span className="muted mr-2 tabular-nums">{i + 1}.</span>
                          {f.name}
                        </span>
                        <span className="muted shrink-0 tabular-nums">
                          {f.count}× · {f.grams >= 1000 ? `${round(f.grams / 1000, 1)} kg` : `${Math.round(f.grams)} g`}
                        </span>
                      </li>
                    ))}
                  </ol>
                )}
              </Card>
            </div>
          )}

          <Card title="Export CSV">
            <div className="flex flex-wrap gap-2">
              <button className="btn-secondary" onClick={() => exportCsv('entries')} disabled={!d.entries.length}>
                <Download className="h-4 w-4" /> Food log ({d.entries.length})
              </button>
              <button className="btn-secondary" onClick={() => exportCsv('purchases')} disabled={!d.purchases.length}>
                <Download className="h-4 w-4" /> Purchases ({d.purchases.length})
              </button>
              <button className="btn-secondary" onClick={() => exportCsv('weights')} disabled={!d.weights.length}>
                <Download className="h-4 w-4" /> Weight ({d.weights.length})
              </button>
            </div>
            <p className="muted mt-2 text-xs">Exports cover the selected date range.</p>
          </Card>
        </>
      )}
    </div>
  );
}
