import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Check, ChevronLeft, ChevronRight, Copy, Pencil, Plus, Trash2, X } from 'lucide-react';
import { addEntry, copyEntries, deleteEntry, frequentFoods, getGoals, listEntries, listFoods, updateEntry } from '../lib/api';
import { formatEur, formatNum, portionMacros, sumMacros, sumMoney } from '../lib/calc';
import { addDays, defaultMealForNow, formatDay, isValidISODate, today } from '../lib/dates';
import { MEALS, type Food, type FoodEntry, type Meal } from '../lib/types';
import { useLoad } from '../lib/useLoad';
import { parseNum, rules } from '../lib/validation';
import { FoodPicker } from '../components/FoodPicker';
import { Card, ErrorBox, PageHeader, Progress, Spinner, StateBadge } from '../components/ui';

export default function Tracker() {
  const [params, setParams] = useSearchParams();
  const paramDate = params.get('date');
  const date = paramDate && isValidISODate(paramDate) ? paramDate : today();
  const setDate = (d: string) => setParams(d === today() ? {} : { date: d }, { replace: true });

  const foods = useLoad(listFoods, []);
  const goals = useLoad(getGoals, []);
  const entries = useLoad(() => listEntries(date, date), [date]);
  const frequent = useLoad(() => frequentFoods(addDays(today(), -60)), []);

  const foodById = useMemo(() => new Map((foods.data ?? []).map((f) => [f.id, f])), [foods.data]);
  const list = entries.data ?? [];
  const totals = sumMacros(list);
  const cost = sumMoney(list.map((e) => e.cost_eur));
  const g = goals.data;

  return (
    <div className="space-y-4">
      <PageHeader title="Food Tracker" subtitle="Log what you eat in grams" />

      <div className="flex items-center gap-2">
        <button className="btn-secondary px-3" onClick={() => setDate(addDays(date, -1))} aria-label="Previous day">
          <ChevronLeft className="h-4 w-4" />
        </button>
        <input type="date" className="input max-w-[11rem]" value={date} max={today()} onChange={(e) => isValidISODate(e.target.value) && setDate(e.target.value)} aria-label="Date" />
        <button className="btn-secondary px-3" onClick={() => setDate(addDays(date, 1))} aria-label="Next day" disabled={date >= today()}>
          <ChevronRight className="h-4 w-4" />
        </button>
        <span className="muted hidden text-sm sm:inline">{date === today() ? 'Today' : formatDay(date)}</span>
        {date !== today() && (
          <button className="btn-ghost ml-auto text-sm" onClick={() => setDate(today())}>
            Today
          </button>
        )}
      </div>

      <Card>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
          <Total label="Calories" value={totals.kcal} goal={g?.kcal_goal} unit="kcal" />
          <Total label="Protein" value={totals.protein} goal={g?.protein_goal_g} unit="g" />
          <Total label="Carbs" value={totals.carbs} goal={g?.carbs_goal_g} unit="g" />
          <Total label="Fat" value={totals.fat} goal={g?.fat_goal_g} unit="g" />
          <div>
            <div className="muted text-xs font-medium uppercase tracking-wide">Est. cost</div>
            <div className="mt-1 text-lg font-semibold tabular-nums">{formatEur(cost)}</div>
            <div className="muted text-xs">from purchase prices</div>
          </div>
        </div>
      </Card>

      {foods.error && <ErrorBox message={foods.error} onRetry={foods.reload} />}
      {foods.data && (
        <AddEntry
          foods={foods.data}
          date={date}
          frequent={(frequent.data ?? []).map((f) => ({ food: foodById.get(f.food_id), qty: f.lastQty })).filter((x): x is { food: Food; qty: number } => !!x.food)}
          onAdded={() => {
            entries.reload();
            frequent.reload();
          }}
        />
      )}

      {entries.error && <ErrorBox message={entries.error} onRetry={entries.reload} />}
      {entries.loading && !entries.data ? (
        <Spinner />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {MEALS.map((m) => (
            <MealSection key={m.id} meal={m.id} label={m.label} entries={list.filter((e) => e.meal === m.id)} onChange={entries.reload} />
          ))}
        </div>
      )}

      <CopyMeals key={date} date={date} onCopied={entries.reload} />
    </div>
  );
}

function Total({ label, value, goal, unit }: { label: string; value: number; goal: number | null | undefined; unit: string }) {
  return (
    <div>
      <div className="muted text-xs font-medium uppercase tracking-wide">{label}</div>
      <div className="mt-1 text-lg font-semibold tabular-nums">
        {formatNum(value)}
        <span className="muted text-sm font-normal">{goal ? ` / ${goal}` : ''} {unit}</span>
      </div>
      {goal ? <Progress value={value} max={goal} label={`${label} progress`} /> : <div className="muted text-xs">No goal set</div>}
    </div>
  );
}

function AddEntry({ foods, date, frequent, onAdded }: { foods: Food[]; date: string; frequent: { food: Food; qty: number }[]; onAdded: () => void }) {
  const [meal, setMeal] = useState<Meal>(defaultMealForNow());
  const [food, setFood] = useState<Food | null>(null);
  const [qty, setQty] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);

  const grams = parseNum(qty);
  const valid = !!food && rules.grams(grams);
  const preview = food && valid ? portionMacros(food, grams) : null;

  function pick(f: Food, q?: number) {
    setFood(f);
    setQty(String(q ?? f.serving_g));
    setError(null);
  }

  async function add() {
    if (!food) return;
    if (!rules.grams(grams)) return setError('Enter a quantity between 1 and 5000 g.');
    setBusy(true);
    setError(null);
    try {
      await addEntry(food, date, meal, grams);
      setFlash(`Added ${grams} g ${food.name}`);
      setTimeout(() => setFlash(null), 2500);
      setFood(null);
      setQty('');
      onAdded();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not add entry');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="Add food">
      <div className="mb-3 flex flex-wrap gap-1.5" role="radiogroup" aria-label="Meal">
        {MEALS.map((m) => (
          <button
            key={m.id}
            role="radio"
            aria-checked={meal === m.id}
            onClick={() => setMeal(m.id)}
            className={`rounded-full px-3 py-1.5 text-sm font-medium transition ${
              meal === m.id ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900' : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300'
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>

      {!food ? (
        <>
          <FoodPicker foods={foods} onSelect={(f) => pick(f)} />
          {frequent.length > 0 && (
            <div className="mt-3">
              <div className="muted mb-1.5 text-xs font-medium">Frequent</div>
              <div className="flex flex-wrap gap-1.5">
                {frequent.map(({ food: f, qty: q }) => (
                  <button key={f.id} className="chip" onClick={() => pick(f, q)}>
                    {f.name}
                    {f.state !== 'na' && <span className="muted text-xs">({f.state})</span>}
                    <span className="muted text-xs">{q} g</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void add();
          }}
          className="space-y-3"
        >
          <div className="flex items-start justify-between gap-2 rounded-xl bg-zinc-50 p-3 dark:bg-zinc-800/60">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 font-medium">
                <span className="truncate">{food.name}</span> <StateBadge state={food.state} />
              </div>
              <div className="muted text-xs">
                Per 100 g: {food.kcal_100g} kcal · P {food.protein_100g} · C {food.carbs_100g} · F {food.fat_100g}
              </div>
            </div>
            <button type="button" className="btn-ghost p-1.5" onClick={() => setFood(null)} aria-label="Change food">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <label className="w-32">
              <span className="label">Quantity (g)</span>
              <input className="input" inputMode="decimal" autoFocus value={qty} onChange={(e) => setQty(e.target.value)} aria-invalid={qty !== '' && !rules.grams(grams)} />
            </label>
            {[...new Set([food.serving_g, 100, food.serving_g * 2])].map((s) => (
              <button type="button" key={s} className="chip mb-1" onClick={() => setQty(String(s))}>
                {s} g
              </button>
            ))}
          </div>
          {preview && (
            <div className="grid grid-cols-4 gap-2 text-center text-sm" aria-live="polite">
              <Mini label="kcal" value={preview.kcal} />
              <Mini label="Protein" value={preview.protein} unit="g" />
              <Mini label="Carbs" value={preview.carbs} unit="g" />
              <Mini label="Fat" value={preview.fat} unit="g" />
            </div>
          )}
          {error && <ErrorBox message={error} />}
          <button className="btn-primary w-full sm:w-auto" disabled={!valid || busy}>
            <Plus className="h-4 w-4" /> {busy ? 'Adding…' : `Add to ${MEALS.find((m) => m.id === meal)?.label}`}
          </button>
        </form>
      )}
      {flash && (
        <p className="mt-2 text-sm text-accent-700 dark:text-accent-500" role="status">
          {flash}
        </p>
      )}
    </Card>
  );
}

function Mini({ label, value, unit = '' }: { label: string; value: number; unit?: string }) {
  return (
    <div className="rounded-xl bg-zinc-50 py-2 dark:bg-zinc-800/60">
      <div className="font-semibold tabular-nums">
        {formatNum(value, 1)}
        {unit}
      </div>
      <div className="muted text-xs">{label}</div>
    </div>
  );
}

function MealSection({ meal, label, entries, onChange }: { meal: Meal; label: string; entries: FoodEntry[]; onChange: () => void }) {
  const t = sumMacros(entries);
  return (
    <Card title={label} action={entries.length > 0 && <span className="muted text-xs tabular-nums">{formatNum(t.kcal)} kcal · {formatNum(t.protein)} g P</span>}>
      {entries.length === 0 ? (
        <p className="muted text-sm">Nothing logged for {label.toLowerCase()}.</p>
      ) : (
        <ul className="-mx-1 divide-y divide-zinc-100 dark:divide-zinc-800">
          {entries.map((e) => (
            <EntryRow key={e.id} entry={e} meal={meal} onChange={onChange} />
          ))}
        </ul>
      )}
    </Card>
  );
}

function EntryRow({ entry, meal, onChange }: { entry: FoodEntry; meal: Meal; onChange: () => void }) {
  const [editing, setEditing] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  const [qty, setQty] = useState(String(entry.quantity_g));
  const [m, setM] = useState<Meal>(meal);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const grams = parseNum(qty);

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
      onChange();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed');
      setBusy(false);
    }
  }

  if (editing) {
    const preview = rules.grams(grams) ? portionMacros(entry, grams) : null;
    return (
      <li className="space-y-2 px-1 py-2.5">
        <div className="text-sm font-medium">{entry.food_name}</div>
        <div className="flex flex-wrap items-center gap-2">
          <input className="input w-24" inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} aria-label="Quantity in grams" />
          <span className="muted text-sm">g</span>
          <select className="input w-auto" value={m} onChange={(e) => setM(e.target.value as Meal)} aria-label="Meal">
            {MEALS.map((x) => (
              <option key={x.id} value={x.id}>
                {x.label}
              </option>
            ))}
          </select>
          <button className="btn-primary px-3" disabled={busy || !preview} onClick={() => run(() => updateEntry(entry.id, { quantity_g: grams, meal: m }))} aria-label="Save">
            <Check className="h-4 w-4" />
          </button>
          <button className="btn-ghost" onClick={() => setEditing(false)} aria-label="Cancel">
            <X className="h-4 w-4" />
          </button>
        </div>
        {preview && <div className="muted text-xs tabular-nums">{preview.kcal} kcal · P {preview.protein} g · C {preview.carbs} g · F {preview.fat} g</div>}
        {error && <ErrorBox message={error} />}
      </li>
    );
  }

  return (
    <li className="flex items-center gap-2 px-1 py-2.5">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5 text-sm font-medium">
          <span className="truncate">{entry.food_name}</span> <StateBadge state={entry.state} />
        </div>
        <div className="muted text-xs tabular-nums">
          {entry.quantity_g} g · P {formatNum(entry.protein_g, 1)} · C {formatNum(entry.carbs_g, 1)} · F {formatNum(entry.fat_g, 1)}
          {entry.cost_eur != null && ` · ${formatEur(entry.cost_eur)}`}
        </div>
      </div>
      <div className="text-sm font-semibold tabular-nums">{formatNum(entry.kcal)}</div>
      {confirmDel ? (
        <>
          <button className="btn-danger text-xs" disabled={busy} onClick={() => run(() => deleteEntry(entry.id))}>
            Delete
          </button>
          <button className="btn-ghost p-1.5" onClick={() => setConfirmDel(false)} aria-label="Keep entry">
            <X className="h-4 w-4" />
          </button>
        </>
      ) : (
        <>
          <button className="btn-ghost p-1.5" onClick={() => setEditing(true)} aria-label={`Edit ${entry.food_name}`}>
            <Pencil className="h-4 w-4" />
          </button>
          <button className="btn-ghost p-1.5" onClick={() => setConfirmDel(true)} aria-label={`Delete ${entry.food_name}`}>
            <Trash2 className="h-4 w-4" />
          </button>
        </>
      )}
      {error && (
        <span className="text-xs text-red-700 dark:text-red-400" role="alert">
          {error}
        </span>
      )}
    </li>
  );
}

function CopyMeals({ date, onCopied }: { date: string; onCopied: () => void }) {
  const [from, setFrom] = useState(addDays(date, -1));
  const [meal, setMeal] = useState<Meal | 'all'>('all');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  async function copy() {
    if (!isValidISODate(from) || from === date) return setMsg({ tone: 'err', text: 'Pick a different day to copy from.' });
    setBusy(true);
    setMsg(null);
    try {
      const n = await copyEntries(from, date, meal);
      setMsg(n ? { tone: 'ok', text: `Copied ${n} item${n === 1 ? '' : 's'} from ${formatDay(from)}.` } : { tone: 'err', text: `Nothing logged on ${formatDay(from)}.` });
      if (n) onCopied();
    } catch (e) {
      setMsg({ tone: 'err', text: e instanceof Error ? e.message : 'Copy failed' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="Copy meals from another day">
      <div className="grid grid-cols-2 items-end gap-2 sm:flex sm:flex-wrap">
        <label className="min-w-0 sm:w-44">
          <span className="label">From</span>
          <input type="date" className="input" value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label className="min-w-0 sm:w-40">
          <span className="label">Meal</span>
          <select className="input" value={meal} onChange={(e) => setMeal(e.target.value as Meal | 'all')}>
            <option value="all">All meals</option>
            {MEALS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </label>
        <button className="btn-secondary col-span-2 sm:col-span-1" onClick={copy} disabled={busy}>
          <Copy className="h-4 w-4" /> {busy ? 'Copying…' : `Copy to ${date === today() ? 'today' : formatDay(date)}`}
        </button>
      </div>
      {msg && <p className={`mt-2 text-sm ${msg.tone === 'ok' ? 'text-accent-700 dark:text-accent-500' : 'text-red-700 dark:text-red-400'}`}>{msg.text}</p>}
    </Card>
  );
}
