import { describe, expect, it } from 'vitest';
import { ageFromBirthYear, bmr, calcTargets, parseHeight } from './targets';

describe('calorie targets', () => {
  it('Mifflin-St Jeor BMR', () => {
    expect(bmr('male', 25, 173, 86)).toBeCloseTo(1821.25, 2);
    expect(bmr('female', 30, 160, 55)).toBeCloseTo(1239, 2);
  });

  it('weight loss: maintenance minus 0.5 kg/week, protein on goal weight', () => {
    const t = calcTargets({ sex: 'male', age: 25, heightCm: 173, weightKg: 86, activity: 'moderate', goal: 'loss', targetKg: 75, paceKgWeek: 0.5 }, '2026-01-01');
    expect(t.bmr).toBe(1821);
    expect(t.maintenance).toBe(2820);
    expect(t.kcal).toBe(2270); // 2822.9 - 550
    expect(t.protein).toBe(150); // 75 kg x 2.0
    expect(t.fat).toBe(63); // 25% of kcal
    expect(t.carbs).toBe(276); // remainder
    expect(t.weeklyChange).toBe(-0.5);
    expect(t.reachBy).toBe('2026-06-04'); // 11 kg / 0.5 = 22 weeks
    expect(t.notes).toEqual([]);
  });

  it('never goes below resting needs or the safety floor', () => {
    const t = calcTargets({ sex: 'female', age: 30, heightCm: 160, weightKg: 55, activity: 'sedentary', goal: 'loss', targetKg: 50, paceKgWeek: 1 });
    expect(t.kcal).toBe(1240);
    expect(t.kcal).toBeGreaterThanOrEqual(1200);
    expect(t.notes.length).toBe(2); // pace capped to 1%, then floor applied
  });

  it('caps lean-gain pace and adds a surplus', () => {
    const t = calcTargets({ sex: 'male', age: 25, heightCm: 180, weightKg: 70, activity: 'moderate', goal: 'gain', targetKg: 75, paceKgWeek: 1 });
    expect(t.weeklyChange).toBe(0.5);
    expect(t.kcal).toBeGreaterThan(t.maintenance);
  });

  it('maintain = maintenance calories', () => {
    const t = calcTargets({ sex: 'male', age: 40, heightCm: 175, weightKg: 80, activity: 'light', goal: 'maintain', targetKg: null, paceKgWeek: 0.5 });
    expect(t.kcal).toBe(t.maintenance);
    expect(t.reachBy).toBeNull();
  });

  it('macros add up to the calorie target', () => {
    const t = calcTargets({ sex: 'male', age: 25, heightCm: 173, weightKg: 86, activity: 'moderate', goal: 'loss', targetKg: 75, paceKgWeek: 0.5 });
    expect(Math.abs(t.protein * 4 + t.carbs * 4 + t.fat * 9 - t.kcal)).toBeLessThan(10);
  });
});

describe('height and age input', () => {
  it('parses cm and feet/inches', () => {
    expect(parseHeight('173')).toBe(173);
    expect(parseHeight('173 cm')).toBe(173);
    expect(parseHeight("5'8")).toBe(172.7);
    expect(parseHeight('5\'7"')).toBe(170.2);
    expect(parseHeight('5 8')).toBe(172.7);
    expect(parseHeight('5ft 8in')).toBe(172.7);
    expect(parseHeight('abc')).toBeNaN();
  });
  it('age from birth year', () => {
    expect(ageFromBirthYear(2000, '2026-11-30')).toBe(26);
    expect(ageFromBirthYear(null)).toBeNull();
  });
});
