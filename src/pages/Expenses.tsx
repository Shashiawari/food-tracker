import { useMemo, useState, type FormEvent } from 'react';
import { ChevronLeft, ChevronRight, Link2, Pencil, Plus, ShoppingCart, Trash2, X } from 'lucide-react';
import { dailyTotals, deletePurchase, getGoals, listFoods, listPurchases, savePurchase } from '../lib/api';
import { costPer100g, formatEur, pricePerKg, sumMoney } from '../lib/calc';
import { formatDay, isValidISODate, parseISODate, startOfMonth, startOfWeek, toISODate, today } from '../lib/dates';
import { CATEGORIES, type Food, type Purchase } from '../lib/types';
import { useLoad } from '../lib/useLoad';
import { parseNum, req, rules, type Errors } from '../lib/validation';
import { FoodPicker } from '../components/FoodPicker';
import { Card, Empty, ErrorBox, Field, PageHeader, Progress, Spinner, Stat } from '../components/ui';

function endOfMonth(iso: string) {
  const d = parseISODate(startOfMonth(iso));
  d.setMonth(d.getMonth() + 1);
  d.setDate(0);
  return toISODate(d);
}
function shiftMonth(iso: string, n: number) {
  const d = parseISODate(startOfMonth(iso));
  d.setMonth(d.getMonth() + n);
  return toISODate(d);
}

export default function Expenses() {
  const [month, setMonth] = useState(startOfMonth(today()));
  const [editing, setEditing] = useState<Purchase | 'new' | null>(null);
  const t = today();
  const weekStart = startOfWeek(t);
  const monthEnd = endOfMonth(month);
  // One query covers the selected month plus the current week and month for the summary cards.
  const from = [month, weekStart, startOfMonth(t)].sort()[0];
  const to = monthEnd > t ? monthEnd : t;
  const summaryFrom = [weekStart, startOfMonth(t)].sort()[0];

  const purchases = useLoad(() => listPurchases(from, to), [from, to]);
  const consumed = useLoad(() => dailyTotals(summaryFrom, t), [summaryFrom, t]);
  const goals = useLoad(getGoals, []);
  const foods = useLoad(listFoods, []);

  const all = purchases.data ?? [];
  const inMonth = all.filter((p) => p.purchase_date >= month && p.purchase_date <= monthEnd);
  const thisWeek = sumMoney(all.filter((p) => p.purchase_date >= weekStart && p.purchase_date <= t).map((p) => p.price_eur));
  const thisMonth = sumMoney(all.filter((p) => p.purchase_date >= startOfMonth(t) && p.purchase_date <= t).map((p) => p.price_eur));
  const today_ = sumMoney(all.filter((p) => p.purchase_date === t).map((p) => p.price_eur));

  const days = consumed.data ?? [];
  const consToday = sumMoney(days.filter((d) => d.entry_date === t).map((d) => d.cost_eur));
  const consWeek = sumMoney(days.filter((d) => d.entry_date >= weekStart).map((d) => d.cost_eur));
  const consMonth = sumMoney(days.filter((d) => d.entry_date >= startOfMonth(t)).map((d) => d.cost_eur));

  const byCategory = useMemo(() => {
    const m = new Map<string, number>();
    for (const p of inMonth) m.set(p.category, (m.get(p.category) ?? 0) + p.price_eur);
    const total = sumMoney([...m.values()]);
    return { total, rows: [...m.entries()].map(([c, v]) => ({ c, v: sumMoney([v]) })).sort((a, b) => b.v - a.v) };
  }, [inMonth]);

  const g = goals.data;
  const monthLabel = parseISODate(month).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });

  return (
    <div className="space-y-4">
      <PageHeader
        title="Expenses"
        subtitle="Grocery spending and estimated cost of what you eat"
        action={
          !editing && (
            <button className="btn-primary" onClick={() => setEditing('new')}>
              <Plus className="h-4 w-4" /> Add purchase
            </button>
          )
        }
      />

      {editing && foods.data && (
        <Card title={editing === 'new' ? 'New grocery purchase' : 'Edit purchase'}>
          <PurchaseForm
            key={editing === 'new' ? 'new' : editing.id}
            foods={foods.data}
            initial={editing === 'new' ? undefined : editing}
            onCancel={() => setEditing(null)}
            onSaved={() => {
              setEditing(null);
              purchases.reload();
            }}
          />
        </Card>
      )}

      {purchases.error && <ErrorBox message={purchases.error} onRetry={purchases.reload} />}

      <div className="grid gap-4 md:grid-cols-2">
        <Card title="Grocery spending (actual)">
          <div className="grid grid-cols-3 gap-3">
            <Stat label="Today" value={formatEur(today_)} />
            <Stat label="This week" value={formatEur(thisWeek)} hint={g?.weekly_budget_eur ? `of ${formatEur(g.weekly_budget_eur)}` : undefined} />
            <Stat label="This month" value={formatEur(thisMonth)} hint={g?.monthly_budget_eur ? `of ${formatEur(g.monthly_budget_eur)}` : undefined} />
          </div>
          {(g?.weekly_budget_eur || g?.monthly_budget_eur) && (
            <div className="mt-4 space-y-2">
              {g?.weekly_budget_eur ? <Budget label="Weekly budget" spent={thisWeek} budget={g.weekly_budget_eur} /> : null}
              {g?.monthly_budget_eur ? <Budget label="Monthly budget" spent={thisMonth} budget={g.monthly_budget_eur} /> : null}
            </div>
          )}
        </Card>
        <Card title="Food eaten (estimated cost)">
          <div className="grid grid-cols-3 gap-3">
            <Stat label="Today" value={formatEur(consToday)} />
            <Stat label="This week" value={formatEur(consWeek)} />
            <Stat label="This month" value={formatEur(consMonth)} />
          </div>
          <p className="muted mt-3 text-xs">
            Based on the €/kg of your latest purchase of each food. This is kept separate from grocery spending so nothing is counted twice.
          </p>
        </Card>
      </div>

      <div className="flex items-center gap-2">
        <button className="btn-secondary px-3" onClick={() => setMonth(shiftMonth(month, -1))} aria-label="Previous month">
          <ChevronLeft className="h-4 w-4" />
        </button>
        <span className="min-w-[9rem] text-center font-medium">{monthLabel}</span>
        <button className="btn-secondary px-3" onClick={() => setMonth(shiftMonth(month, 1))} disabled={month >= startOfMonth(t)} aria-label="Next month">
          <ChevronRight className="h-4 w-4" />
        </button>
        <span className="muted ml-auto text-sm tabular-nums">Total {formatEur(byCategory.total)}</span>
      </div>

      {byCategory.rows.length > 0 && (
        <Card title={`By category · ${monthLabel}`}>
          <ul className="space-y-2.5">
            {byCategory.rows.map((r) => (
              <li key={r.c}>
                <div className="mb-1 flex justify-between text-sm">
                  <span>{r.c}</span>
                  <span className="tabular-nums">
                    {formatEur(r.v)} <span className="muted text-xs">({Math.round((r.v / (byCategory.total || 1)) * 100)}%)</span>
                  </span>
                </div>
                <Progress value={r.v} max={byCategory.total} label={r.c} />
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card title={`Purchases · ${monthLabel}`}>
        {purchases.loading && !purchases.data ? (
          <Spinner />
        ) : inMonth.length === 0 ? (
          <Empty icon={<ShoppingCart className="h-8 w-8" />} title="No purchases this month" text="Add what you buy to track spending and get cost estimates for meals." />
        ) : (
          <ul className="-mx-1 divide-y divide-zinc-100 dark:divide-zinc-800">
            {inMonth.map((p) => (
              <PurchaseRow key={p.id} p={p} onEdit={() => setEditing(p)} onDeleted={purchases.reload} />
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

function Budget({ label, spent, budget }: { label: string; spent: number; budget: number }) {
  const left = budget - spent;
  return (
    <div>
      <div className="mb-1 flex justify-between text-xs">
        <span className="muted">{label}</span>
        <span className="tabular-nums">{left >= 0 ? `${formatEur(left)} left` : `${formatEur(-left)} over`}</span>
      </div>
      <Progress value={spent} max={budget} label={label} />
    </div>
  );
}

function PurchaseRow({ p, onEdit, onDeleted }: { p: Purchase; onEdit: () => void; onDeleted: () => void }) {
  const [confirm, setConfirm] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const perKg = pricePerKg(p.price_eur, p.quantity_g);
  return (
    <li className="flex items-center gap-2 px-1 py-2.5">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5 truncate text-sm font-medium">
          {p.item_name}
          {p.food_id && <Link2 className="h-3.5 w-3.5 text-zinc-400" aria-label="Linked to a food" />}
        </div>
        <div className="muted truncate text-xs tabular-nums">
          {formatDay(p.purchase_date)} · {p.quantity_g >= 1000 ? `${p.quantity_g / 1000} kg` : `${p.quantity_g} g`} · {formatEur(perKg)}/kg · {formatEur(costPer100g(p.price_eur, p.quantity_g))}/100 g
          {p.store && ` · ${p.store}`}
        </div>
        {p.notes && <div className="muted truncate text-xs italic">{p.notes}</div>}
        {err && <div className="text-xs text-red-700 dark:text-red-400">{err}</div>}
      </div>
      <div className="text-sm font-semibold tabular-nums">{formatEur(p.price_eur)}</div>
      {confirm ? (
        <>
          <button
            className="btn-danger text-xs"
            onClick={async () => {
              try {
                await deletePurchase(p.id);
                onDeleted();
              } catch (e) {
                setErr(e instanceof Error ? e.message : 'Delete failed');
              }
            }}
          >
            Delete
          </button>
          <button className="btn-ghost p-1.5" onClick={() => setConfirm(false)} aria-label="Cancel delete">
            <X className="h-4 w-4" />
          </button>
        </>
      ) : (
        <>
          <button className="btn-ghost p-1.5" onClick={onEdit} aria-label={`Edit ${p.item_name}`}>
            <Pencil className="h-4 w-4" />
          </button>
          <button className="btn-ghost p-1.5" onClick={() => setConfirm(true)} aria-label={`Delete ${p.item_name}`}>
            <Trash2 className="h-4 w-4" />
          </button>
        </>
      )}
    </li>
  );
}

function PurchaseForm({ foods, initial, onCancel, onSaved }: { foods: Food[]; initial?: Purchase; onCancel: () => void; onSaved: () => void }) {
  const [food, setFood] = useState<Food | null>(() => (initial?.food_id ? foods.find((f) => f.id === initial.food_id) ?? null : null));
  const [name, setName] = useState(initial?.item_name ?? '');
  const [category, setCategory] = useState(initial?.category ?? 'Other');
  const [unit, setUnit] = useState<'g' | 'kg'>(initial && initial.quantity_g % 1000 !== 0 ? 'g' : 'kg');
  const [qty, setQty] = useState(initial ? String(initial.quantity_g % 1000 !== 0 ? initial.quantity_g : initial.quantity_g / 1000) : '');
  const [price, setPrice] = useState(initial ? String(initial.price_eur) : '');
  const [date, setDate] = useState(initial?.purchase_date ?? today());
  const [store, setStore] = useState(initial?.store ?? '');
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const [saveErr, setSaveErr] = useState<string | null>(null);

  const grams = parseNum(qty) * (unit === 'kg' ? 1000 : 1);
  const priceN = parseNum(price);
  const perKg = rules.bigGrams(grams) && rules.price(priceN) ? pricePerKg(priceN, grams) : null;

  async function submit(e: FormEvent) {
    e.preventDefault();
    const errs: Errors = {};
    req(errs, 'name', rules.name(name), 'Enter what you bought');
    req(errs, 'qty', rules.bigGrams(grams), 'Enter a quantity greater than 0');
    req(errs, 'price', rules.price(priceN), 'Enter a price of 0 € or more');
    req(errs, 'date', isValidISODate(date) && date <= today(), 'Enter a valid date (not in the future)');
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    setSaveErr(null);
    try {
      await savePurchase(
        {
          purchase_date: date,
          food_id: food?.id ?? null,
          item_name: name.trim(),
          category,
          quantity_g: Math.round(grams * 10) / 10,
          price_eur: Math.round(priceN * 100) / 100,
          store: store.trim() || null,
          notes: notes.trim() || null,
        },
        initial?.id,
      );
      onSaved();
    } catch (err) {
      setSaveErr(err instanceof Error ? err.message : 'Could not save');
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <div>
        <span className="label">Food (link for meal cost estimates)</span>
        {food ? (
          <div className="flex items-center justify-between rounded-xl bg-zinc-50 p-2.5 text-sm dark:bg-zinc-800/60">
            <span>
              Linked to <b>{food.name}</b> {food.state !== 'na' && `(${food.state})`}
            </span>
            <button type="button" className="btn-ghost p-1" onClick={() => setFood(null)} aria-label="Unlink food">
              <X className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <FoodPicker
            foods={foods}
            onSelect={(f) => {
              setFood(f);
              if (!name.trim()) setName(f.name);
              setCategory(f.category);
            }}
          />
        )}
        <p className="muted mt-1 text-xs">Optional. Link to the form you weigh when logging (usually raw) so portion costs are accurate.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Item name" error={errors.name}>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} />
        </Field>
        <Field label="Category">
          <select className="input" value={category} onChange={(e) => setCategory(e.target.value)}>
            {CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Field label="Quantity" error={errors.qty}>
          <div className="flex gap-1">
            <input className="input" inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} />
            <select className="input w-20" value={unit} onChange={(e) => setUnit(e.target.value as 'g' | 'kg')} aria-label="Unit">
              <option value="kg">kg</option>
              <option value="g">g</option>
            </select>
          </div>
        </Field>
        <Field label="Total price (€)" error={errors.price}>
          <input className="input" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} />
        </Field>
        <Field label="Date" error={errors.date}>
          <input type="date" className="input" value={date} max={today()} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label="Store" hint="Optional">
          <input className="input" value={store} onChange={(e) => setStore(e.target.value)} maxLength={80} placeholder="e.g. Lidl" />
        </Field>
      </div>
      <Field label="Notes" hint="Optional">
        <input className="input" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} />
      </Field>
      {perKg != null && (
        <p className="text-sm tabular-nums" aria-live="polite">
          <b>{formatEur(perKg)}</b>/kg · <b>{formatEur(costPer100g(priceN, grams))}</b>/100 g
        </p>
      )}
      {saveErr && <ErrorBox message={saveErr} />}
      <div className="flex gap-2">
        <button className="btn-primary" disabled={busy}>
          {busy ? 'Saving…' : initial ? 'Save changes' : 'Add purchase'}
        </button>
        <button type="button" className="btn-secondary" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
