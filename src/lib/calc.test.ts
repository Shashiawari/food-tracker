import { describe, expect, it } from 'vitest';
import { costPer100g, fraction, portionCost, portionMacros, pricePerKg, round, sumMacros, sumMoney } from './calc';
import { addDays, eachDay, isValidISODate, startOfMonth, startOfWeek } from './dates';
import { longestStreak, milestones, motivation, requiredWeeklyChange, trackingStreak, weeklyConsistency, weightProgress } from './stats';
import { parseNum } from './validation';
import { toCsv } from './csv';
import { buildSeries } from './series';

const breastCooked = { kcal_100g: 165, protein_100g: 31, carbs_100g: 0, fat_100g: 3.6 };

describe('nutrition', () => {
  it('scales per-100 g values by quantity (spec example)', () => {
    expect(portionMacros(breastCooked, 200)).toEqual({ kcal: 330, protein: 62, carbs: 0, fat: 7.2 });
  });
  it('handles fractional grams and rounding', () => {
    expect(portionMacros({ kcal_100g: 130, protein_100g: 2.7, carbs_100g: 28.2, fat_100g: 0.3 }, 175)).toEqual({ kcal: 227.5, protein: 4.7, carbs: 49.4, fat: 0.5 });
  });
  it('returns zeros for invalid quantities', () => {
    expect(portionMacros(breastCooked, -5).kcal).toBe(0);
    expect(portionMacros(breastCooked, NaN).kcal).toBe(0);
  });
  it('sums entries without float drift', () => {
    const e = { kcal: 0.1, protein_g: 0.2, carbs_g: 0.3, fat_g: 0 };
    expect(sumMacros([e, e, e])).toEqual({ kcal: 0.3, protein: 0.6, carbs: 0.9, fat: 0 });
  });
  it('round handles .5 edge cases', () => {
    expect(round(1.005, 2)).toBe(1.01);
    expect(round(2.675, 2)).toBe(2.68);
  });
});

describe('money', () => {
  it('price per kg and per 100 g', () => {
    expect(pricePerKg(7.5, 1000)).toBe(7.5);
    expect(pricePerKg(3.99, 600)).toBe(6.65);
    expect(costPer100g(7.5, 1000)).toBe(0.75);
    expect(pricePerKg(5, 0)).toBeNull();
    expect(pricePerKg(-1, 100)).toBeNull();
  });
  it('portion cost', () => {
    expect(portionCost(7.5, 200)).toBe(1.5);
    expect(portionCost(null, 200)).toBeNull();
  });
  it('sums money', () => {
    expect(sumMoney([0.1, 0.2, null, 1.005])).toBe(1.31);
  });
  it('fraction is clamped and safe', () => {
    expect(fraction(50, 100)).toBe(0.5);
    expect(fraction(150, 100)).toBe(1);
    expect(fraction(10, null)).toBe(0);
  });
});

describe('dates', () => {
  it('weeks start Monday', () => {
    expect(startOfWeek('2026-11-29')).toBe('2026-11-23'); // Sunday -> Monday
    expect(startOfWeek('2026-11-23')).toBe('2026-11-23');
    expect(startOfMonth('2026-11-29')).toBe('2026-11-01');
  });
  it('adds days across month/year and DST', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-29', 1)).toBe('2026-03-30');
    expect(eachDay('2026-10-24', '2026-10-27')).toHaveLength(4);
  });
  it('validates dates', () => {
    expect(isValidISODate('2026-02-30')).toBe(false);
    expect(isValidISODate('2026-02-28')).toBe(true);
  });
});

describe('stats', () => {
  it('streak counts back from today or yesterday', () => {
    expect(trackingStreak(['2026-11-27', '2026-11-28', '2026-11-29'], '2026-11-29')).toBe(3);
    expect(trackingStreak(['2026-11-27', '2026-11-28'], '2026-11-29')).toBe(2);
    expect(trackingStreak(['2026-11-26'], '2026-11-29')).toBe(0);
    expect(longestStreak(['2026-11-01', '2026-11-02', '2026-11-05', '2026-11-06', '2026-11-07'])).toBe(3);
  });
  it('weight progress for loss and gain', () => {
    expect(weightProgress('loss', 86, 80.5, 75)).toBe(0.5);
    expect(weightProgress('loss', 86, 87, 75)).toBe(0);
    expect(weightProgress('gain', 60, 65, 70)).toBe(0.5);
    expect(weightProgress('loss', 86, 86, 90)).toBeNull();
  });
  it('weekly consistency only counts days up to today', () => {
    const w = weeklyConsistency(['2026-11-23', '2026-11-24'], '2026-11-25', 1);
    expect(w).toEqual([{ weekStart: '2026-11-23', days: 2, possible: 3 }]);
  });
  it('milestones reflect real data', () => {
    const m = milestones({ totalDaysLogged: 8, longestStreak: 7, progress: 0.5, goal: 'loss' });
    expect(m.filter((x) => x.achieved).map((x) => x.id)).toEqual(['first', 'streak3', 'streak7', 'goal25', 'goal50']);
  });
  it('never praises very low intake', () => {
    const msg = motivation({ kcal: 600, kcalGoal: 1900, protein: 40, proteinGoal: 160, streak: 10, progress: 0.2, entriesToday: 2, hour: 21 });
    expect(msg).toMatch(/Eating enough/);
  });
  it('required weekly change', () => {
    expect(requiredWeeklyChange(86, 75, '2026-01-01', '2026-04-01')).toBeCloseTo(-0.856, 2);
  });
});

describe('input + csv', () => {
  it('parses German decimal comma', () => {
    expect(parseNum('1,5')).toBe(1.5);
    expect(parseNum('abc')).toBeNaN();
    expect(parseNum('')).toBeNaN();
  });
  it('escapes CSV and blocks formula injection', () => {
    expect(toCsv(['a', 'b'], [['x,y', '=SUM(A1)']])).toBe('a,b\r\n"x,y",\'=SUM(A1)');
  });
});

describe('history buckets', () => {
  it('averages kcal per logged day in weekly view', () => {
    const totals = [
      { entry_date: '2026-11-23', kcal: 2000, protein_g: 150, carbs_g: 0, fat_g: 0, cost_eur: 4, entries: 3 },
      { entry_date: '2026-11-24', kcal: 1800, protein_g: 130, carbs_g: 0, fat_g: 0, cost_eur: 3, entries: 3 },
    ];
    const s = buildSeries(totals, [], [], '2026-11-23', '2026-11-29', 'weekly');
    expect(s.kcal).toHaveLength(1);
    expect(s.kcal[0].value).toBe(1900);
    expect(s.cost[0].value).toBe(7);
  });
});
