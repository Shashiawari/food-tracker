import { Link } from 'react-router-dom';
import { Flame, Plus, Sparkles } from 'lucide-react';
import { dailyTotals, getGoals, getProfile, listPurchases, listWeights, loggedDates } from '../lib/api';
import { formatEur, formatNum, sumMoney } from '../lib/calc';
import { addDays, formatDay, startOfMonth, startOfWeek, today } from '../lib/dates';
import { motivation, trackingStreak, weightProgress } from '../lib/stats';
import { useLoad } from '../lib/useLoad';
import { TrendBar } from '../components/Charts';
import { Card, ErrorBox, PageHeader, Progress, Spinner, Stat } from '../components/ui';

export default function Dashboard() {
  const t = today();
  const profile = useLoad(getProfile, []);
  const weekStart = startOfWeek(t);
  const monthStart = startOfMonth(t);
  const from = [weekStart, monthStart, addDays(t, -6)].sort()[0];

  const goals = useLoad(getGoals, []);
  const totals = useLoad(() => dailyTotals(from, t), [from, t]);
  const purchases = useLoad(() => listPurchases(from, t), [from, t]);
  const weights = useLoad(listWeights, []);
  const dates = useLoad(loggedDates, []);

  const loading = [goals, totals, purchases, weights, dates].some((x) => x.loading && !x.data);
  const error = [goals, totals, purchases, weights, dates].find((x) => x.error)?.error;
  if (loading) return <Spinner />;

  const g = goals.data;
  const days = totals.data ?? [];
  const td = days.find((d) => d.entry_date === t);
  const kcal = td?.kcal ?? 0;
  const protein = td?.protein_g ?? 0;
  const p = purchases.data ?? [];
  const spentToday = sumMoney(p.filter((x) => x.purchase_date === t).map((x) => x.price_eur));
  const spentWeek = sumMoney(p.filter((x) => x.purchase_date >= weekStart).map((x) => x.price_eur));
  const spentMonth = sumMoney(p.filter((x) => x.purchase_date >= monthStart).map((x) => x.price_eur));
  const w = weights.data ?? [];
  const current = w.length ? w[w.length - 1].weight_kg : g?.start_weight_kg ?? null;
  const start = g?.start_weight_kg ?? (w.length ? w[0].weight_kg : null);
  const progress = g ? weightProgress(g.goal_type, start, current, g.target_weight_kg) : null;
  const streak = trackingStreak(dates.data ?? [], t);
  const remainingKcal = g?.kcal_goal ? g.kcal_goal - kcal : null;
  const last7 = Array.from({ length: 7 }, (_, i) => addDays(t, i - 6)).map((d) => ({
    label: formatDay(d, { weekday: 'short' }),
    value: days.find((x) => x.entry_date === d)?.kcal ?? 0,
  }));

  const message = motivation({
    kcal,
    kcalGoal: g?.kcal_goal ?? null,
    protein,
    proteinGoal: g?.protein_goal_g ?? null,
    streak,
    progress: g?.goal_type === 'maintain' ? null : progress,
    entriesToday: td?.entries ?? 0,
    hour: new Date().getHours(),
  });
  const noGoals = g && !g.kcal_goal && !g.target_weight_kg;
  const name = profile.data?.display_name;

  return (
    <div className="space-y-4">
      <PageHeader
        title={`Hi${name ? `, ${name}` : ''}`}
        subtitle={formatDay(t, { weekday: 'long', day: 'numeric', month: 'long' })}
        action={
          <Link to="/tracker" className="btn-primary">
            <Plus className="h-4 w-4" /> Log food
          </Link>
        }
      />
      {error && <ErrorBox message={error} />}

      <div className="flex items-start gap-3 rounded-2xl bg-accent-50 p-4 text-sm text-accent-700 dark:bg-accent-700/15 dark:text-accent-500">
        <Sparkles className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        <p className="text-zinc-800 dark:text-zinc-200">{message}</p>
      </div>

      {noGoals && (
        <Card>
          <p className="text-sm">
            Enter your age, height, weight and target, and your daily calories and macros are calculated for you.{' '}
            <Link to="/goals" className="font-semibold text-accent-700 dark:text-accent-500">
              Set up goals →
            </Link>
          </p>
        </Card>
      )}

      <div className="grid gap-4 md:grid-cols-3">
        <Card title="Calories today" className="md:col-span-2">
          <div className="flex flex-wrap items-end gap-x-8 gap-y-3">
            <Stat label="Eaten" value={`${formatNum(kcal)} kcal`} />
            <Stat
              label={remainingKcal != null && remainingKcal < 0 ? 'Over goal' : 'Remaining'}
              value={remainingKcal != null ? `${formatNum(Math.abs(remainingKcal))} kcal` : '–'}
              hint={g?.kcal_goal ? `Goal ${g.kcal_goal} kcal` : 'No goal set'}
            />
          </div>
          <div className="mt-3">
            <Progress value={kcal} max={g?.kcal_goal} label="Calories" />
          </div>
          <div className="mt-5 grid grid-cols-3 gap-4">
            <Macro label="Protein" value={protein} goal={g?.protein_goal_g} />
            <Macro label="Carbs" value={td?.carbs_g ?? 0} goal={g?.carbs_goal_g} />
            <Macro label="Fat" value={td?.fat_g ?? 0} goal={g?.fat_goal_g} />
          </div>
        </Card>

        <Card title="Streak">
          <div className="flex items-center gap-3">
            <Flame className={`h-9 w-9 ${streak > 0 ? 'text-amber-500' : 'text-zinc-300 dark:text-zinc-700'}`} aria-hidden />
            <Stat label="Days in a row" value={streak} hint={streak === 0 ? 'Log a meal to start' : td ? 'Today logged' : 'Log today to keep it'} />
          </div>
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card title="Food spending">
          <div className="grid grid-cols-3 gap-2">
            <Stat label="Today" value={<span className="text-lg">{formatEur(spentToday)}</span>} />
            <Stat label="Week" value={<span className="text-lg">{formatEur(spentWeek)}</span>} />
            <Stat label="Month" value={<span className="text-lg">{formatEur(spentMonth)}</span>} />
          </div>
          {g?.weekly_budget_eur ? (
            <div className="mt-3">
              <div className="muted mb-1 text-xs">Weekly budget {formatEur(g.weekly_budget_eur)}</div>
              <Progress value={spentWeek} max={g.weekly_budget_eur} label="Weekly budget" />
            </div>
          ) : null}
          <p className="muted mt-3 text-xs">Est. cost of food eaten today: {formatEur(td?.cost_eur ?? 0)}</p>
        </Card>

        <Card title="Weight">
          <div className="grid grid-cols-2 gap-3">
            <Stat label="Current" value={current != null ? `${current} kg` : '–'} />
            <Stat label="Target" value={g?.target_weight_kg != null ? `${g.target_weight_kg} kg` : '–'} />
          </div>
          {progress != null && g?.goal_type !== 'maintain' && (
            <div className="mt-3">
              <div className="mb-1 flex justify-between text-xs">
                <span className="muted">Goal progress</span>
                <span className="tabular-nums">{Math.round(progress * 100)}%</span>
              </div>
              <Progress value={progress} max={1} label="Goal progress" tone="blue" />
            </div>
          )}
          <Link to="/goals" className="mt-3 inline-block text-xs font-semibold text-accent-700 dark:text-accent-500">
            Log weight →
          </Link>
        </Card>

        <Card title="Last 7 days · kcal">
          <TrendBar data={last7} unit="kcal" goal={g?.kcal_goal} height={150} />
        </Card>
      </div>
    </div>
  );
}

function Macro({ label, value, goal }: { label: string; value: number; goal: number | null | undefined }) {
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between gap-1">
        <span className="muted text-xs">{label}</span>
        <span className="text-sm font-semibold tabular-nums">
          {formatNum(value)}
          <span className="muted font-normal">{goal ? `/${goal}` : ''} g</span>
        </span>
      </div>
      <Progress value={value} max={goal} tone="blue" label={label} />
    </div>
  );
}
