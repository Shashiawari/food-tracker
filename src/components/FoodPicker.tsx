import { useId, useMemo, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import type { Food } from '../lib/types';
import { StateBadge } from './ui';

export function searchFoods(foods: Food[], query: string, category = 'all'): Food[] {
  const pool = category === 'all' ? foods : category === 'custom' ? foods.filter((f) => f.user_id) : foods.filter((f) => f.category === category);
  const q = query.trim().toLowerCase();
  if (!q) return pool;
  const tokens = q.split(/\s+/);
  const scored: { f: Food; s: number }[] = [];
  for (const f of pool) {
    const hay = `${f.name} ${f.category} ${f.state === 'na' ? '' : f.state}`.toLowerCase();
    if (!tokens.every((t) => hay.includes(t))) continue;
    const name = f.name.toLowerCase();
    const s = (name.startsWith(q) ? 0 : name.includes(q) ? 1 : 2) - (f.user_id ? 0.5 : 0);
    scored.push({ f, s });
  }
  return scored.sort((a, b) => a.s - b.s || a.f.name.localeCompare(b.f.name)).map((x) => x.f);
}

export function FoodPicker({ foods, onSelect, autoFocus }: { foods: Food[]; onSelect: (f: Food) => void; autoFocus?: boolean }) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const results = useMemo(() => searchFoods(foods, query).slice(0, 40), [foods, query]);

  function choose(f: Food) {
    onSelect(f);
    setQuery('');
    setOpen(false);
    inputRef.current?.blur();
  }

  return (
    <div className="relative">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" aria-hidden />
      <input
        ref={inputRef}
        autoFocus={autoFocus}
        className="input pl-9"
        placeholder="Search foods, e.g. chicken breast cooked"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-label="Search foods"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
          setActive(0);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setOpen(true);
            setActive((a) => Math.min(a + 1, results.length - 1));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActive((a) => Math.max(a - 1, 0));
          } else if (e.key === 'Enter' && open && results[active]) {
            e.preventDefault();
            choose(results[active]);
          } else if (e.key === 'Escape') setOpen(false);
        }}
      />
      {open && (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-30 mt-1 max-h-80 w-full overflow-auto rounded-xl border border-zinc-200 bg-white py-1 shadow-lg dark:border-zinc-700 dark:bg-zinc-900"
        >
          {results.length === 0 && <li className="muted px-3 py-3 text-sm">No match. Add it under Food Database → Add new food.</li>}
          {results.map((f, i) => (
            <li
              key={f.id}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => {
                e.preventDefault();
                choose(f);
              }}
              onMouseEnter={() => setActive(i)}
              className={`flex cursor-pointer items-center justify-between gap-3 px-3 py-2 text-sm ${i === active ? 'bg-zinc-100 dark:bg-zinc-800' : ''}`}
            >
              <span className="min-w-0">
                <span className="flex items-center gap-1.5">
                  <span className="truncate font-medium">{f.name}</span>
                  <StateBadge state={f.state} />
                  {f.user_id && <span className="text-[11px] font-semibold uppercase text-blue-700 dark:text-blue-400">Mine</span>}
                </span>
                <span className="muted block truncate text-xs">{f.category}</span>
              </span>
              <span className="muted shrink-0 text-xs tabular-nums">
                {Math.round(f.kcal_100g)} kcal · {f.protein_100g} g P / 100 g
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
