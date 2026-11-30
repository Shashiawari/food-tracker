import { useState, type FormEvent } from 'react';
import type { FoodInput } from '../lib/api';
import { costPer100g, formatEur, pricePerKg } from '../lib/calc';
import { CATEGORIES, type Food, type FoodState } from '../lib/types';
import { parseNum, parseOptNum, req, rules, validateFoodValues, type Errors } from '../lib/validation';
import { ErrorBox, Field } from './ui';

const str = (v: number | null | undefined) => (v == null ? '' : String(v));

export function FoodForm({ initial, onSubmit, onCancel }: { initial?: Food; onSubmit: (v: FoodInput) => Promise<void>; onCancel: () => void }) {
  const [v, setV] = useState({
    name: initial?.name ?? '',
    category: initial?.category ?? 'Other',
    state: (initial?.state ?? 'na') as FoodState,
    kcal: str(initial?.kcal_100g),
    protein: initial ? str(initial.protein_100g) : '',
    carbs: initial ? str(initial.carbs_100g) : '',
    fat: initial ? str(initial.fat_100g) : '',
    serving: str(initial?.serving_g ?? 100),
    price: str(initial?.purchase_price_eur),
    qty: str(initial?.purchase_qty_g),
  });
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV((s) => ({ ...s, [k]: e.target.value }));

  const price = parseOptNum(v.price);
  const qty = parseOptNum(v.qty);
  const perKg = price != null && qty != null ? pricePerKg(price, qty) : null;

  async function submit(e: FormEvent) {
    e.preventDefault();
    const n = {
      kcal: parseNum(v.kcal),
      protein: v.protein.trim() === '' ? 0 : parseNum(v.protein),
      carbs: v.carbs.trim() === '' ? 0 : parseNum(v.carbs),
      fat: v.fat.trim() === '' ? 0 : parseNum(v.fat),
      serving: parseNum(v.serving),
    };
    const errs: Errors = {};
    req(errs, 'name', rules.name(v.name), 'Enter a name (max 120 characters)');
    validateFoodValues(n, errs);
    req(errs, 'serving', rules.grams(n.serving), 'Serving must be 1–5000 g');
    if ((price == null) !== (qty == null)) errs.price = 'Enter both price and quantity, or leave both empty';
    if (price != null && !rules.price(price)) errs.price = 'Price must be 0 € or more';
    if (qty != null && !rules.bigGrams(qty)) errs.qty = 'Quantity must be more than 0 g';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    setSaveError(null);
    try {
      await onSubmit({
        name: v.name.trim(),
        category: v.category,
        state: v.state,
        kcal_100g: n.kcal,
        protein_100g: n.protein,
        carbs_100g: n.carbs,
        fat_100g: n.fat,
        serving_g: n.serving,
        purchase_price_eur: price,
        purchase_qty_g: qty,
      });
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Could not save');
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Food name" error={errors.name}>
          <input className="input" value={v.name} onChange={set('name')} maxLength={120} autoFocus />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Category">
            <select className="input" value={v.category} onChange={set('category')}>
              {CATEGORIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </Field>
          <Field label="Values are for">
            <select className="input" value={v.state} onChange={set('state')}>
              <option value="raw">Raw weight</option>
              <option value="cooked">Cooked weight</option>
              <option value="na">Not applicable</option>
            </select>
          </Field>
        </div>
      </div>

      <div>
        <div className="label">Per 100 g</div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Field label="Calories (kcal)" error={errors.kcal}>
            <input className="input" inputMode="decimal" value={v.kcal} onChange={set('kcal')} />
          </Field>
          <Field label="Protein (g)" error={errors.protein} hint="Optional">
            <input className="input" inputMode="decimal" value={v.protein} onChange={set('protein')} />
          </Field>
          <Field label="Carbs (g)" error={errors.carbs} hint="Optional">
            <input className="input" inputMode="decimal" value={v.carbs} onChange={set('carbs')} />
          </Field>
          <Field label="Fat (g)" error={errors.fat} hint="Optional">
            <input className="input" inputMode="decimal" value={v.fat} onChange={set('fat')} />
          </Field>
        </div>
        {errors.macros && <p className="mt-1 text-xs text-red-700 dark:text-red-400">{errors.macros}</p>}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Field label="Default serving (g)" error={errors.serving}>
          <input className="input" inputMode="decimal" value={v.serving} onChange={set('serving')} />
        </Field>
        <Field label="Purchase price (€)" error={errors.price} hint="Optional, for cost estimates">
          <input className="input" inputMode="decimal" value={v.price} onChange={set('price')} />
        </Field>
        <Field label="Purchase quantity (g)" error={errors.qty} hint={perKg != null ? `${formatEur(perKg)}/kg · ${formatEur(costPer100g(price!, qty!))}/100 g` : 'e.g. 1000 for 1 kg'}>
          <input className="input" inputMode="decimal" value={v.qty} onChange={set('qty')} />
        </Field>
      </div>

      {saveError && <ErrorBox message={saveError} />}
      <div className="flex gap-2">
        <button className="btn-primary" disabled={busy}>
          {busy ? 'Saving…' : initial ? 'Save changes' : 'Add food'}
        </button>
        <button type="button" className="btn-secondary" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
