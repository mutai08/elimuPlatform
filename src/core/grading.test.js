import { describe, expect, it } from 'vitest';
import {
  GRADES, POINTS, aggregate, atLeastCPlus, emptyDist, entryOf, fromLegacy, gradeFor,
  meanOf, summarise, toCount,
} from './grading.js';

const dist = (counts) => ({ ...emptyDist(), ...counts });

describe('gradeFor', () => {
  const cases = [
    [12, 'A'], [11.5, 'A'], [11.4999, 'A-'], [10.5, 'A-'], [9.5, 'B+'], [8.5, 'B'],
    [7.5, 'B-'], [6.5, 'C+'], [5.5, 'C'], [4.5, 'C-'], [3.5, 'D+'], [2.5, 'D'],
    [1.5, 'D-'], [1.4999, 'E'], [1, 'E'],
  ];
  it.each(cases)('mean %s → %s', (mean, grade) => expect(gradeFor(mean)).toBe(grade));
  it('returns null for no mean', () => {
    expect(gradeFor(null)).toBeNull();
    expect(gradeFor(NaN)).toBeNull();
  });
});

describe('summarise', () => {
  it('excludes X/Y/Z from candidates and points', () => {
    const s = summarise(dist({ A: 1, E: 1, X: 5, Y: 2, Z: 1 }));
    expect(s.entry).toBe(2);
    expect(s.points).toBe(13);
    expect(s.mean).toBe(6.5);
    expect(s.grade).toBe('C+');
  });
  it('handles an empty distribution', () => {
    expect(summarise(emptyDist())).toEqual({ entry: 0, points: 0, mean: null, grade: null });
    expect(meanOf(undefined)).toBeNull();
  });
  it('matches a worked example (boys, Gatwe sample)', () => {
    const s = summarise(dist({ 'A-': 1, 'B+': 3, B: 5, 'B-': 7, 'C+': 9 }));
    expect(s.entry).toBe(25);
    expect(s.mean).toBeCloseTo(8.2, 10);
    expect(s.grade).toBe('B-');
  });
});

describe('aggregate (weighted)', () => {
  it('weights by candidates, not by school', () => {
    const big = dist({ C: 400 }); // mean 6
    const small = dist({ A: 20 }); // mean 12
    const s = aggregate([big, small]);
    expect(s.entry).toBe(420);
    expect(s.mean).toBeCloseTo((400 * 6 + 20 * 12) / 420, 10);
    // A naive average of school means would be 9 — must not be.
    expect(s.mean).not.toBeCloseTo(9, 2);
  });
});

describe('input coercion', () => {
  it('turns junk into whole non-negative counts', () => {
    expect(toCount('7')).toBe(7);
    expect(toCount('7.9')).toBe(7);
    expect(toCount('-3')).toBe(0);
    expect(toCount('abc')).toBe(0);
    expect(toCount('')).toBe(0);
    expect(entryOf({ A: '2', B: 'x', C: -1 })).toBe(2);
  });
});

describe('legacy conversion', () => {
  it('maps gA-style keys and dash keys', () => {
    expect(fromLegacy({ gA: 2, gBplus: 3, gZ: 1 })).toMatchObject({ A: 2, 'B+': 3, Z: 1 });
    expect(fromLegacy({ 'A-': 4, 'C+': '5' })).toMatchObject({ 'A-': 4, 'C+': 5 });
  });
});

it('has 12 graded letters with descending points', () => {
  expect(GRADES).toHaveLength(12);
  expect(GRADES.map((g) => POINTS[g])).toEqual([12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1]);
  expect(atLeastCPlus(dist({ 'C+': 2, C: 5, A: 1 }))).toBe(3);
});
