import { Bar, BarChart, CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

// Single-series charts: one hue per chart, thin marks, recessive grid, hover tooltip.
// Colors come from CSS variables so light and dark mode each use validated steps.

import type { Point } from '../lib/series';

const axis = { stroke: 'var(--chart-grid)', tick: { fill: 'var(--chart-text)', fontSize: 11 }, tickLine: false };

function Tip({ active, payload, label, unit, format }: { active?: boolean; payload?: { value: number }[]; label?: string; unit: string; format?: (v: number) => string }) {
  if (!active || !payload?.length || payload[0].value == null) return null;
  const v = payload[0].value;
  return (
    <div className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs shadow-sm dark:border-zinc-700 dark:bg-zinc-900">
      <div className="muted">{label}</div>
      <div className="font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">{format ? format(v) : `${Math.round(v * 10) / 10} ${unit}`}</div>
    </div>
  );
}

export function TrendBar({ data, unit, goal, color = 'var(--chart-1)', format, height = 200 }: { data: Point[]; unit: string; goal?: number | null; color?: string; format?: (v: number) => string; height?: number }) {
  return (
    <div style={{ height }} role="img" aria-label={`Bar chart in ${unit}`}>
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 8, right: 4, left: -16, bottom: 0 }} barCategoryGap={2}>
          <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
          <XAxis dataKey="label" {...axis} axisLine={false} interval="preserveStartEnd" minTickGap={16} />
          <YAxis {...axis} axisLine={false} width={48} />
          <Tooltip cursor={{ fill: 'var(--chart-grid)', opacity: 0.5 }} content={<Tip unit={unit} format={format} />} />
          {goal ? <ReferenceLine y={goal} stroke="var(--chart-text)" strokeDasharray="4 4" label={{ value: 'Goal', position: 'insideTopRight', fill: 'var(--chart-text)', fontSize: 11 }} /> : null}
          <Bar dataKey="value" fill={color} radius={[4, 4, 0, 0]} maxBarSize={28} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function TrendLine({ data, unit, target, color = 'var(--chart-2)', height = 200 }: { data: Point[]; unit: string; target?: number | null; color?: string; height?: number }) {
  const values = data.map((d) => d.value).filter((v): v is number => v != null);
  if (target != null) values.push(target);
  const min = Math.floor(Math.min(...values) - 1);
  const max = Math.ceil(Math.max(...values) + 1);
  return (
    <div style={{ height }} role="img" aria-label={`Line chart in ${unit}`}>
      <ResponsiveContainer>
        <LineChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
          <XAxis dataKey="label" {...axis} axisLine={false} interval="preserveStartEnd" minTickGap={24} />
          <YAxis {...axis} axisLine={false} width={48} domain={[min, max]} />
          <Tooltip cursor={{ stroke: 'var(--chart-text)', strokeDasharray: '3 3' }} content={<Tip unit={unit} />} />
          {target != null && (
            <ReferenceLine y={target} stroke="var(--chart-text)" strokeDasharray="4 4" label={{ value: `Target ${target}`, position: 'insideBottomRight', fill: 'var(--chart-text)', fontSize: 11 }} />
          )}
          <Line type="monotone" dataKey="value" stroke={color} strokeWidth={2} dot={{ r: 3, strokeWidth: 0, fill: color }} activeDot={{ r: 5, stroke: 'var(--chart-surface, #fff)', strokeWidth: 2 }} connectNulls />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
