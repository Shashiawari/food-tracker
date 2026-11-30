import { useState, type FormEvent } from 'react';
import { Award, Check, Scale, Trash2, X } from 'lucide-react';
import { dailyTotals, deleteWeight, getGoals, listPurchases, listWeights, loggedDates, saveGoals, saveWeight } from '../lib/api';
import { formatEur, formatNum, round, sumMoney } from '../lib/calc';
import { formatDay, isValidISODate, startOfMonth, startOfWeek, today } from '../lib/dates';
import { longestStreak, milestones, requiredWeeklyChange, trackingStreak, weeklyConsistency, weightProgress } from '../lib/stats';
import type { GoalType, Goals as GoalsT, WeightLog } from '../lib/types';
import { ACTIVITY, PACES, ageFromBirthYear, calcTargets, parseHeight, targetsFromGoals, targetsPatch, type Activity, type Sex } from '../lib/targets';
import { useLoad } from '../lib/useLoad';
import { parseNum, parseOptNum, rules, type Errors } from '../lib/validation';
import { TrendLine } from '../components/Charts';
import { Card, Empty, ErrorBox, Field, PageHeader, Progress, Segmented, Spinner, Stat } from '../components/ui';

export default function Goals() {
  const goals = useLoad(getGoals, []);
  const weights = useLoad(listWeights, []);
  const dates = useLoad(loggedDates, []);
  const t = today();
  const todayTotals = useLoad(() => dailyTotals(t, t), [t]);
  const monthFrom = [startOfWeek(t), startOfMonth(t)].sort()[0];
  const spend = useLoad(() => listPurchases(monthFrom, t), [monthFrom, t]);

  if (goals.loading && !goals.data) return <Spinner />;
  if (goals.error) return <ErrorBox message={goals.error} onRetry={goals.reload} />;
  const g = goals.data!;
  const w = weights.data ?? [];
  const current = w.length ? w[w.length - 1].weight_kg : g.start_weight_kg;
  const start = g.start_weight_kg ?? (w.length ? w[0].weight_kg : null);
  const progress = weightProgress(g.goal_type, start, current, g.target_weight_kg);
  const logged = dates.data ?? [];
  const streak = trackingStreak(logged, t);
  const best = longestStreak(logged);
  const weeks = weeklyConsistency(logged, t, 4);
  const ms = milestones({ totalDaysLogged: logged.length, longestStreak: best, progress, goal: g.goal_type });
  const td = todayTotals.data?.[0];
  const p = spend.data ?? [];
  const weekSpend = sumMoney(p.filter((x) => x.purchase_date >= startOfWeek(t)).map((x) => x.price_eur));
  const monthSpend = sumMoney(p.filter((x) => x.purchase_date >= startOfMonth(t)).map((x) => x.price_eur));
  const remaining = current != null && g.target_weight_kg != null ? round(Math.abs(current - g.target_weight_kg), 1) : null;
  const needsSetup = g.kcal_goal == null && g.sex == null;
  const form = <GoalForm key={`${g.user_id}-${g.kcal_goal}-${g.target_date}`} goals={g} currentWeight={w.length ? current : null} hasWeighIns={w.length > 0} onSaved={goals.reload} />;

  return (
    <div className="space-y-4">
      <PageHeader title="Goals" subtitle="Set targets and follow your progress" />
      {needsSetup && form}

      <div className="grid gap-4 md:grid-cols-3">
        <Card title="Weight goal">
          <div className="grid grid-cols-2 gap-3">
            <Stat label="Current" value={current != null ? `${current} kg` : '–'} />
            <Stat label="Target" value={g.target_weight_kg != null ? `${g.target_weight_kg} kg` : '–'} />
          </div>
          {progress != null ? (
            <div className="mt-4">
              <div className="mb-1 flex justify-between text-xs">
                <span className="muted">{g.goal_type === 'maintain' ? 'Within range' : 'Progress'}</span>
                <span className="tabular-nums">{Math.round(progress * 100)}%</span>
              </div>
              <Progress value={progress} max={1} label="Goal progress" />
              {remaining != null && g.goal_type !== 'maintain' && (
                <p className="muted mt-2 text-xs">{remaining === 0 ? 'Target reached.' : `${remaining} kg to go${g.target_date ? ` · target ${formatDay(g.target_date, { day: 'numeric', month: 'short', year: 'numeric' })}` : ''}`}</p>
              )}
            </div>
          ) : (
            <p className="muted mt-3 text-xs">Set a start and target weight below to see progress.</p>
          )}
        </Card>

        <Card title="Today">
          <div className="space-y-3">
            <Line label="Calories" value={td?.kcal ?? 0} goal={g.kcal_goal} unit="kcal" />
            <Line label="Protein" value={td?.protein_g ?? 0} goal={g.protein_goal_g} unit="g" />
            <Line label="Weekly budget" value={weekSpend} goal={g.weekly_budget_eur} money />
            <Line label="Monthly budget" value={monthSpend} goal={g.monthly_budget_eur} money />
          </div>
        </Card>

        <Card title="Consistency">
          <div className="grid grid-cols-2 gap-3">
            <Stat label="Streak" value={`${streak} d`} />
            <Stat label="Best streak" value={`${best} d`} />
          </div>
          <div className="mt-4 space-y-1.5">
            {weeks.map((wk) => (
              <div key={wk.weekStart} className="flex items-center gap-2 text-xs">
                <span className="muted w-16 shrink-0">{formatDay(wk.weekStart, { day: 'numeric', month: 'short' })}</span>
                <div className="flex-1">
                  <Progress value={wk.days} max={7} label={`Week of ${wk.weekStart}`} />
                </div>
                <span className="w-8 text-right tabular-nums">{wk.days}/7</span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <WeightSection
        weights={w}
        goals={g}
        loading={weights.loading && !weights.data}
        error={weights.error}
        onChange={() => {
          weights.reload();
          goals.reload();
        }}
      />

      <Card title="Milestones">
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {ms.map((m) => (
            <li key={m.id} className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-sm ${m.achieved ? 'border-accent-600/40 bg-accent-50 dark:bg-accent-700/10' : 'border-zinc-200 dark:border-zinc-800'}`}>
              <Award className={`h-4 w-4 ${m.achieved ? 'text-accent-700 dark:text-accent-500' : 'text-zinc-400'}`} aria-hidden />
              <span className={m.achieved ? '' : 'muted'}>{m.label}</span>
              {m.achieved && <span className="sr-only">(achieved)</span>}
            </li>
          ))}
        </ul>
      </Card>

      {!needsSetup && form}
    </div>
  );
}

function Line({ label, value, goal, unit = '', money }: { label: string; value: number; goal: number | null; unit?: string; money?: boolean }) {
  return (
    <div>
      <div className="mb-1 flex justify-between text-xs">
        <span className="muted">{label}</span>
        <span className="tabular-nums">
          {money ? formatEur(value) : `${formatNum(value)} ${unit}`}
          {goal ? ` / ${money ? formatEur(goal) : `${goal} ${unit}`}` : ' · no goal'}
        </span>
      </div>
      <Progress value={value} max={goal} label={label} />
    </div>
  );
}

function WeightSection({ weights, goals, loading, error, onChange }: { weights: WeightLog[]; goals: GoalsT; loading: boolean; error: string | null; onChange: () => void }) {
  const target = goals.target_weight_kg;
  const [date, setDate] = useState(today());
  const [kg, setKg] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  async function add(e: FormEvent) {
    e.preventDefault();
    const v = parseNum(kg);
    if (!rules.weight(v)) return setErr('Enter a weight between 20 and 400 kg.');
    if (!isValidISODate(date) || date > today()) return setErr('Pick a valid date, not in the future.');
    setBusy(true);
    setErr(null);
    setNote(null);
    try {
      const kgNow = round(v, 1);
      await saveWeight(date, kgNow);
      // Automatic targets follow the newest weigh-in.
      const latest = weights.length ? weights[weights.length - 1].log_date : '';
      if (goals.auto_targets && date >= latest) {
        const tg = targetsFromGoals(goals, kgNow);
        if (tg && tg.kcal !== goals.kcal_goal) {
          await saveGoals(targetsPatch(tg));
          setNote(`Daily target updated to ${formatNum(tg.kcal)} kcal for your new weight.`);
        }
      }
      setKg('');
      onChange();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Could not save');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="Weight">
      <form onSubmit={add} className="mb-4 flex flex-wrap items-end gap-2">
        <label className="w-40 min-w-0">
          <span className="label">Date</span>
          <input type="date" className="input" value={date} max={today()} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label className="w-28">
          <span className="label">Weight (kg)</span>
          <input className="input" inputMode="decimal" value={kg} onChange={(e) => setKg(e.target.value)} placeholder="e.g. 85.4" />
        </label>
        <button className="btn-primary" disabled={busy}>
          <Scale className="h-4 w-4" /> Log weight
        </button>
      </form>
      {err && <ErrorBox message={err} />}
      {note && (
        <p className="mb-3 flex items-center gap-1 text-sm text-accent-700 dark:text-accent-500" role="status">
          <Check className="h-4 w-4" /> {note}
        </p>
      )}
      {error && <ErrorBox message={error} onRetry={onChange} />}
      {loading ? (
        <Spinner />
      ) : weights.length === 0 ? (
        <Empty title="No weigh-ins yet" text="Weigh yourself in the morning, a few times a week, for the clearest trend." />
      ) : (
        <>
          {weights.length >= 2 ? (
            <TrendLine data={weights.map((x) => ({ label: formatDay(x.log_date, { day: 'numeric', month: 'short' }), value: x.weight_kg }))} unit="kg" target={target} />
          ) : (
            <p className="muted text-sm">Log one more weigh-in to see the chart.</p>
          )}
          <details className="mt-3">
            <summary className="muted cursor-pointer text-sm">All entries ({weights.length})</summary>
            <ul className="mt-2 max-h-64 divide-y divide-zinc-100 overflow-auto dark:divide-zinc-800">
              {[...weights].reverse().map((x) => (
                <WeightRow key={x.id} w={x} onDeleted={onChange} />
              ))}
            </ul>
          </details>
        </>
      )}
    </Card>
  );
}

function WeightRow({ w, onDeleted }: { w: WeightLog; onDeleted: () => void }) {
  const [confirm, setConfirm] = useState(false);
  return (
    <li className="flex items-center justify-between py-1.5 text-sm">
      <span>{formatDay(w.log_date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</span>
      <span className="flex items-center gap-2">
        <span className="tabular-nums">{w.weight_kg} kg</span>
        {confirm ? (
          <>
            <button className="btn-danger text-xs" onClick={() => deleteWeight(w.id).then(onDeleted)}>
              Delete
            </button>
            <button className="btn-ghost p-1" onClick={() => setConfirm(false)} aria-label="Cancel">
              <X className="h-4 w-4" />
            </button>
          </>
        ) : (
          <button className="btn-ghost p-1" onClick={() => setConfirm(true)} aria-label="Delete weigh-in">
            <Trash2 className="h-4 w-4" />
          </button>
        )}
      </span>
    </li>
  );
}

const s = (v: number | null) => (v == null ? '' : String(v));

function GoalForm({ goals: g, currentWeight, hasWeighIns, onSaved }: { goals: GoalsT; currentWeight: number | null; hasWeighIns: boolean; onSaved: () => void }) {
  const t = today();
  const [type, setType] = useState<GoalType>(g.goal_type);
  const [sex, setSex] = useState<Sex | null>(g.sex);
  const [activity, setActivity] = useState<Activity | ''>(g.activity ?? '');
  const [pace, setPace] = useState(g.pace_kg_week || 0.5);
  const [auto, setAuto] = useState(g.auto_targets);
  const [v, setV] = useState({
    age: s(ageFromBirthYear(g.birth_year, t)),
    height: s(g.height_cm),
    start: s(g.start_weight_kg ?? currentWeight),
    target: s(g.target_weight_kg),
    date: g.target_date ?? '',
    kcal: s(g.kcal_goal),
    protein: s(g.protein_goal_g),
    carbs: s(g.carbs_goal_g),
    fat: s(g.fat_goal_g),
    week: s(g.weekly_budget_eur),
    month: s(g.monthly_budget_eur),
  });
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveErr, setSaveErr] = useState<string | null>(null);
  const dirty = () => setSaved(false);
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => {
    dirty();
    setV((x) => ({ ...x, [k]: e.target.value }));
  };

  const n = {
    age: parseOptNum(v.age),
    height: v.height.trim() ? parseHeight(v.height) : null,
    start: parseOptNum(v.start),
    target: parseOptNum(v.target),
    kcal: parseOptNum(v.kcal),
    protein: parseOptNum(v.protein),
    carbs: parseOptNum(v.carbs),
    fat: parseOptNum(v.fat),
    week: parseOptNum(v.week),
    month: parseOptNum(v.month),
  };
  const weight = currentWeight ?? n.start;
  const bodyOk =
    sex != null && activity !== '' && n.age != null && n.age >= 15 && n.age <= 100 && n.height != null && n.height >= 100 && n.height <= 250 && weight != null && weight >= 20 && weight <= 400;
  const calc = bodyOk
    ? calcTargets({ sex: sex!, age: n.age!, heightCm: n.height!, weightKg: weight!, activity: activity as Activity, goal: type, targetKg: n.target != null && Number.isFinite(n.target) ? n.target : null, paceKgWeek: pace }, t)
    : null;
  const missing = [!sex && 'sex', (n.age == null || !Number.isFinite(n.age)) && 'age', (n.height == null || !Number.isFinite(n.height)) && 'height', !activity && 'activity level', weight == null && 'current weight'].filter(Boolean) as string[];

  const warnings: string[] = [];
  if (!auto) {
    const weekly = requiredWeeklyChange(weight, n.target, t, v.date || null);
    if (n.kcal != null && n.kcal > 0 && n.kcal < 1200) warnings.push('A calorie goal under 1,200 kcal is very low for most adults. Consider a moderate deficit and check with a professional.');
    if (weekly != null && weight && Math.abs(weekly) > weight * 0.01)
      warnings.push(`This target date needs about ${Math.abs(round(weekly, 2))} kg per week, which is faster than the usual safe pace of 0.5–1% of body weight per week. A later date is easier to sustain.`);
    if (n.kcal && n.protein != null && n.carbs != null && n.fat != null) {
      const macroKcal = n.protein * 4 + n.carbs * 4 + n.fat * 9;
      if (Math.abs(macroKcal - n.kcal) > n.kcal * 0.1) warnings.push(`Your macro goals add up to about ${Math.round(macroKcal)} kcal, which differs from your calorie goal.`);
    }
    if (calc && n.kcal) warnings.push(`For reference, the calculated target for you is ${formatNum(calc.kcal)} kcal/day.`);
  }

  function fillCalculated() {
    if (!calc) return;
    dirty();
    setV((x) => ({ ...x, kcal: String(calc.kcal), protein: String(calc.protein), carbs: String(calc.carbs), fat: String(calc.fat), date: calc.reachBy ?? x.date }));
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const errs: Errors = {};
    const intIn = (x: number | null, lo: number, hi: number) => x == null || (Number.isFinite(x) && x >= lo && x <= hi);
    if (!intIn(n.age, 15, 100)) errs.age = '15–100 years';
    if (!intIn(n.height, 100, 250)) errs.height = 'e.g. 173 or 5\'8"';
    if (!intIn(n.start, 20, 400)) errs.start = '20–400 kg';
    if (!intIn(n.target, 20, 400)) errs.target = '20–400 kg';
    if (type === 'loss' && weight != null && n.target != null && n.target >= weight) errs.target = 'For weight loss, target must be below your current weight';
    if (type === 'gain' && weight != null && n.target != null && n.target <= weight) errs.target = 'For weight gain, target must be above your current weight';
    if (auto) {
      if (!calc) errs.auto = `To calculate your targets, fill in: ${missing.join(', ') || 'valid values above'}.`;
    } else {
      if (v.date && (!isValidISODate(v.date) || v.date <= t)) errs.date = 'Pick a future date';
      if (!intIn(n.kcal, 800, 8000)) errs.kcal = '800–8000 kcal';
      if (!intIn(n.protein, 0, 600)) errs.protein = '0–600 g';
      if (!intIn(n.carbs, 0, 1200)) errs.carbs = '0–1200 g';
      if (!intIn(n.fat, 0, 500)) errs.fat = '0–500 g';
    }
    if (!intIn(n.week, 0, 100000)) errs.week = '0 € or more';
    if (!intIn(n.month, 0, 100000)) errs.month = '0 € or more';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    setSaveErr(null);
    try {
      const int = (x: number | null) => (x == null ? null : Math.round(x));
      const r1 = (x: number | null) => (x == null ? null : round(x, 1));
      const r2 = (x: number | null) => (x == null ? null : round(x, 2));
      await saveGoals({
        goal_type: type,
        sex,
        birth_year: n.age != null ? Number(t.slice(0, 4)) - Math.round(n.age) : null,
        height_cm: r1(n.height),
        activity: activity || null,
        pace_kg_week: pace,
        auto_targets: auto,
        start_weight_kg: r1(n.start),
        target_weight_kg: r1(n.target),
        weekly_budget_eur: r2(n.week),
        monthly_budget_eur: r2(n.month),
        ...(auto && calc
          ? targetsPatch(calc)
          : { target_date: v.date || null, kcal_goal: int(n.kcal), protein_goal_g: int(n.protein), carbs_goal_g: int(n.carbs), fat_goal_g: int(n.fat) }),
      });
      setSaved(true);
      onSaved();
    } catch (err) {
      setSaveErr(err instanceof Error ? err.message : 'Could not save');
    } finally {
      setBusy(false);
    }
  }

  const heightHint = n.height != null && Number.isFinite(n.height) && /['"’ ]|ft/i.test(v.height) ? `≈ ${n.height} cm` : 'cm, or feet like 5\'8"';

  return (
    <Card title="Your goals">
      <form onSubmit={submit} className="space-y-6" noValidate>
        <section className="space-y-3">
          <h3 className="text-sm font-semibold">About you</h3>
          <Segmented
            label="Sex"
            value={sex ?? ('' as Sex)}
            onChange={(x) => {
              dirty();
              setSex(x);
            }}
            options={[
              { id: 'male', label: 'Male' },
              { id: 'female', label: 'Female' },
            ]}
          />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Field label="Age" error={errors.age}>
              <input className="input" inputMode="numeric" value={v.age} onChange={set('age')} placeholder="e.g. 25" />
            </Field>
            <Field label="Height" error={errors.height} hint={heightHint}>
              <input className="input" value={v.height} onChange={set('height')} placeholder="e.g. 173" />
            </Field>
            <div className="col-span-2">
            <Field label="Activity level">
              <select
                className="input"
                value={activity}
                onChange={(e) => {
                  dirty();
                  setActivity(e.target.value as Activity);
                }}
              >
                <option value="" disabled>
                  Choose…
                </option>
                {ACTIVITY.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.label}: {a.hint}
                  </option>
                ))}
              </select>
            </Field>
            </div>
          </div>
        </section>

        <section className="space-y-3">
          <h3 className="text-sm font-semibold">Weight goal</h3>
          <Segmented
            label="Goal type"
            value={type}
            onChange={(x) => {
              dirty();
              setType(x);
            }}
            options={[
              { id: 'loss', label: 'Lose weight' },
              { id: 'maintain', label: 'Maintain' },
              { id: 'gain', label: 'Gain weight' },
            ]}
          />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Field label={hasWeighIns ? 'Start weight (kg)' : 'Current weight (kg)'} error={errors.start} hint={hasWeighIns && currentWeight != null ? `Latest weigh-in: ${currentWeight} kg` : undefined}>
              <input className="input" inputMode="decimal" value={v.start} onChange={set('start')} placeholder="e.g. 86" />
            </Field>
            {type !== 'maintain' && (
              <>
                <Field label="Target weight (kg)" error={errors.target}>
                  <input className="input" inputMode="decimal" value={v.target} onChange={set('target')} placeholder="e.g. 75" />
                </Field>
                <div className="col-span-2">
                <Field label="Pace">
                  <select
                    className="input"
                    value={String(pace)}
                    onChange={(e) => {
                      dirty();
                      setPace(Number(e.target.value));
                    }}
                  >
                    {PACES.map((p) => (
                      <option key={p.value} value={String(p.value)}>
                        {type === 'gain' ? p.label.replace(' (recommended)', '').replace('0.25 kg / week (easy)', '0.25 kg / week (recommended)') : p.label}
                      </option>
                    ))}
                  </select>
                </Field>
                </div>
              </>
            )}
          </div>
        </section>

        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">Daily targets</h3>
            <label className="flex cursor-pointer items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="h-4 w-4 accent-emerald-600"
                checked={auto}
                onChange={(e) => {
                  dirty();
                  setAuto(e.target.checked);
                  if (!e.target.checked) fillCalculated();
                }}
              />
              Calculate automatically
            </label>
          </div>

          {auto ? (
            calc ? (
              <div className="rounded-xl border border-zinc-200 p-4 dark:border-zinc-800">
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                  <Stat label="Eat per day" value={`${formatNum(calc.kcal)} kcal`} />
                  <Stat label="Protein" value={`${calc.protein} g`} />
                  <Stat label="Carbs" value={`${calc.carbs} g`} />
                  <Stat label="Fat" value={`${calc.fat} g`} />
                </div>
                <dl className="mt-4 grid gap-1 text-sm sm:grid-cols-2">
                  <div className="flex justify-between gap-2 sm:block">
                    <dt className="muted inline">Resting burn (BMR): </dt>
                    <dd className="inline tabular-nums">{formatNum(calc.bmr)} kcal</dd>
                  </div>
                  <div className="flex justify-between gap-2 sm:block">
                    <dt className="muted inline">Maintenance with activity: </dt>
                    <dd className="inline tabular-nums">{formatNum(calc.maintenance)} kcal</dd>
                  </div>
                  {calc.weeklyChange !== 0 && (
                    <div className="flex justify-between gap-2 sm:block">
                      <dt className="muted inline">{calc.weeklyChange < 0 ? 'Daily deficit: ' : 'Daily surplus: '}</dt>
                      <dd className="inline tabular-nums">{formatNum(Math.abs(calc.maintenance - calc.kcal))} kcal ({Math.abs(calc.weeklyChange)} kg/week)</dd>
                    </div>
                  )}
                  {calc.reachBy && (
                    <div className="flex justify-between gap-2 sm:block">
                      <dt className="muted inline">Estimated to reach {n.target} kg: </dt>
                      <dd className="inline">{formatDay(calc.reachBy, { day: 'numeric', month: 'short', year: 'numeric' })}</dd>
                    </div>
                  )}
                </dl>
                {calc.notes.length > 0 && (
                  <ul className="mt-3 space-y-1 rounded-lg bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                    {calc.notes.map((x) => (
                      <li key={x}>{x}</li>
                    ))}
                  </ul>
                )}
                <p className="muted mt-3 text-xs">
                  Mifflin-St Jeor equation × activity level; 7,700 kcal per kg. Protein {type === 'loss' ? '2 g per kg of goal weight to protect muscle' : type === 'gain' ? '1.8 g per kg' : '1.6 g per kg'}, fat 25% of calories, carbs the rest. Updates automatically when you log a new weight. It's an estimate: if your weight doesn't move as expected after 2–3 weeks, adjust the activity level.
                </p>
              </div>
            ) : (
              <p className={`rounded-xl border border-dashed p-4 text-sm ${errors.auto ? 'border-red-400 text-red-700 dark:text-red-400' : 'muted border-zinc-300 dark:border-zinc-700'}`}>
                {errors.auto ?? `Fill in ${missing.join(', ') || 'valid values'} above and your daily calories and macros will be calculated for you.`}
              </p>
            )
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Field label="Calories / day" error={errors.kcal}>
                  <input className="input" inputMode="numeric" value={v.kcal} onChange={set('kcal')} />
                </Field>
                <Field label="Protein (g)" error={errors.protein}>
                  <input className="input" inputMode="numeric" value={v.protein} onChange={set('protein')} />
                </Field>
                <Field label="Carbs (g)" error={errors.carbs}>
                  <input className="input" inputMode="numeric" value={v.carbs} onChange={set('carbs')} />
                </Field>
                <Field label="Fat (g)" error={errors.fat}>
                  <input className="input" inputMode="numeric" value={v.fat} onChange={set('fat')} />
                </Field>
              </div>
              {type !== 'maintain' && (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <Field label="Target date" error={errors.date}>
                    <input type="date" className="input" value={v.date} onChange={set('date')} />
                  </Field>
                </div>
              )}
              {calc && (
                <button type="button" className="btn-secondary" onClick={fillCalculated}>
                  Fill in calculated values
                </button>
              )}
            </>
          )}
        </section>

        <section className="space-y-3">
          <h3 className="text-sm font-semibold">Food budget</h3>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Field label="Weekly budget (€)" error={errors.week}>
            <input className="input" inputMode="decimal" value={v.week} onChange={set('week')} />
          </Field>
          <Field label="Monthly budget (€)" error={errors.month}>
            <input className="input" inputMode="decimal" value={v.month} onChange={set('month')} />
          </Field>
        </div>
        </section>
        {warnings.length > 0 && (
          <ul className="space-y-1 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
            {warnings.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        )}
        {saveErr && <ErrorBox message={saveErr} />}
        <div className="flex items-center gap-3">
          <button className="btn-primary" disabled={busy}>
            {busy ? 'Saving…' : 'Save goals'}
          </button>
          {saved && (
            <span className="flex items-center gap-1 text-sm text-accent-700 dark:text-accent-500" role="status">
              <Check className="h-4 w-4" /> Saved
            </span>
          )}
        </div>
      </form>
    </Card>
  );
}
