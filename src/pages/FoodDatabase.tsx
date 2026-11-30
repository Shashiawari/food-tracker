import { useMemo, useState } from 'react';
import { Database, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { createFood, deleteFood, listFoods, updateFood } from '../lib/api';
import { formatEur, pricePerKg } from '../lib/calc';
import { CATEGORIES, type Food } from '../lib/types';
import { useLoad } from '../lib/useLoad';
import { searchFoods } from '../components/FoodPicker';
import { FoodForm } from '../components/FoodForm';
import { Card, Empty, ErrorBox, PageHeader, Spinner, StateBadge } from '../components/ui';

export default function FoodDatabase() {
  const foods = useLoad(listFoods, []);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [mode, setMode] = useState<{ kind: 'add' } | { kind: 'edit'; food: Food } | null>(null);
  const [limit, setLimit] = useState(60);

  const results = useMemo(() => searchFoods(foods.data ?? [], query, category), [foods.data, query, category]);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Food Database"
        subtitle="Nutrition per 100 g. Raw and cooked values are listed separately."
        action={
          !mode && (
            <button className="btn-primary" onClick={() => setMode({ kind: 'add' })}>
              <Plus className="h-4 w-4" /> Add new food
            </button>
          )
        }
      />

      {mode && (
        <Card title={mode.kind === 'add' ? 'Add new food' : `Edit ${mode.food.name}`}>
          <FoodForm
            key={mode.kind === 'edit' ? mode.food.id : 'new'}
            initial={mode.kind === 'edit' ? mode.food : undefined}
            onCancel={() => setMode(null)}
            onSubmit={async (v) => {
              if (mode.kind === 'edit') await updateFood(mode.food.id, v);
              else await createFood(v);
              setMode(null);
              await foods.reload();
            }}
          />
        </Card>
      )}

      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" aria-hidden />
          <input className="input pl-9" placeholder="Search foods" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search foods" />
        </div>
        <select className="input sm:w-56" value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Category">
          <option value="all">All categories</option>
          <option value="custom">My custom foods</option>
          {CATEGORIES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </div>

      {foods.error && <ErrorBox message={foods.error} onRetry={foods.reload} />}
      {foods.loading && !foods.data ? (
        <Spinner />
      ) : results.length === 0 ? (
        <Card>
          <Empty
            icon={<Database className="h-8 w-8" />}
            title={category === 'custom' ? 'No custom foods yet' : 'No foods match'}
            text="Add foods that are missing, with values from the package label."
            action={
              <button className="btn-primary" onClick={() => setMode({ kind: 'add' })}>
                <Plus className="h-4 w-4" /> Add new food
              </button>
            }
          />
        </Card>
      ) : (
        <Card className="!p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="muted border-b border-zinc-200 text-left text-xs uppercase tracking-wide dark:border-zinc-800">
                <tr>
                  <th className="px-4 py-3 font-medium">Food</th>
                  <th className="px-2 py-3 text-right font-medium">kcal</th>
                  <th className="px-2 py-3 text-right font-medium">Protein</th>
                  <th className="px-2 py-3 text-right font-medium">Carbs</th>
                  <th className="px-2 py-3 text-right font-medium">Fat</th>
                  <th className="hidden px-2 py-3 text-right font-medium sm:table-cell">Serving</th>
                  <th className="px-2 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {results.slice(0, limit).map((f) => (
                  <FoodRow key={f.id} food={f} onEdit={() => setMode({ kind: 'edit', food: f })} onDeleted={foods.reload} />
                ))}
              </tbody>
            </table>
          </div>
          {results.length > limit && (
            <div className="border-t border-zinc-200 p-3 text-center dark:border-zinc-800">
              <button className="btn-ghost" onClick={() => setLimit((l) => l + 60)}>
                Show more ({results.length - limit} left)
              </button>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}

function FoodRow({ food: f, onEdit, onDeleted }: { food: Food; onEdit: () => void; onDeleted: () => void }) {
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const perKg = f.purchase_price_eur != null && f.purchase_qty_g ? pricePerKg(f.purchase_price_eur, f.purchase_qty_g) : null;
  return (
    <tr className="align-top">
      <td className="px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-1.5 font-medium">
          {f.name} <StateBadge state={f.state} />
        </div>
        <div className="muted text-xs">
          {f.category}
          {f.user_id ? ' · Custom' : f.source ? ` · ${f.source}` : ''}
          {perKg != null && ` · ${formatEur(perKg)}/kg`}
        </div>
        {error && <div className="text-xs text-red-700 dark:text-red-400">{error}</div>}
      </td>
      <td className="px-2 py-2.5 text-right tabular-nums">{f.kcal_100g}</td>
      <td className="px-2 py-2.5 text-right tabular-nums">{f.protein_100g}</td>
      <td className="px-2 py-2.5 text-right tabular-nums">{f.carbs_100g}</td>
      <td className="px-2 py-2.5 text-right tabular-nums">{f.fat_100g}</td>
      <td className="hidden px-2 py-2.5 text-right tabular-nums sm:table-cell">{f.serving_g} g</td>
      <td className="whitespace-nowrap px-2 py-1.5 text-right">
        {f.user_id &&
          (confirm ? (
            <>
              <button
                className="btn-danger text-xs"
                onClick={async () => {
                  try {
                    await deleteFood(f.id);
                    onDeleted();
                  } catch (e) {
                    setError(e instanceof Error ? e.message : 'Delete failed');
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
              <button className="btn-ghost p-1.5" onClick={onEdit} aria-label={`Edit ${f.name}`}>
                <Pencil className="h-4 w-4" />
              </button>
              <button className="btn-ghost p-1.5" onClick={() => setConfirm(true)} aria-label={`Delete ${f.name}`}>
                <Trash2 className="h-4 w-4" />
              </button>
            </>
          ))}
      </td>
    </tr>
  );
}
