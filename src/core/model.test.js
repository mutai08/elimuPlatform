import { describe, expect, it } from 'vitest';
import { emptyDist } from './grading.js';
import { checksFor, cohortDist, previousMean, progressOf } from './model.js';
import { latestReleasedExamYear, yearOptions } from './years.js';

const d = (c) => ({ ...emptyDist(), ...c });
const subjects = [
  { code: '101', name: 'English', compulsory: true },
  { code: '233', name: 'Chemistry' },
];

describe('exam years', () => {
  it('latest released exam is last calendar year, even in January', () => {
    expect(latestReleasedExamYear(new Date('2027-01-10'))).toBe(2026);
    expect(latestReleasedExamYear(new Date('2026-12-02'))).toBe(2025);
  });
  it('offers known years plus the latest four', () => {
    expect(yearOptions([2019], new Date('2026-12-02'))).toEqual([2025, 2024, 2023, 2022, 2019]);
  });
});

describe('cohorts', () => {
  it("derives a boys' school's boys result from overall", () => {
    const r = { overall: d({ B: 10 }) };
    expect(cohortDist(r, { gender: 'Boys' }, 'boys').B).toBe(10);
    expect(cohortDist(r, { gender: 'Boys' }, 'girls').B).toBe(0);
  });
});

describe('checks', () => {
  it('flags boys + girls not matching overall in a mixed school', () => {
    const r = { overall: d({ C: 77 }), boys: d({ C: 39 }), girls: d({ C: 37 }) };
    const c = checksFor(r, { gender: 'Mixed' }, subjects);
    expect(c.map((x) => x.code)).toContain('gender-total');
  });
  it('flags a subject entry above the school entry', () => {
    const r = { overall: d({ C: 77 }), subjects: { 233: d({ C: 79 }) } };
    const c = checksFor(r, { gender: 'Mixed' }, subjects);
    expect(c.find((x) => x.code === 'subject-entry').text).toMatch(/Chemistry has 79/);
  });
  it('flags a large jump from last year', () => {
    const r = { overall: d({ A: 10 }) };
    expect(checksFor(r, { gender: 'Boys' }, [], 6).map((x) => x.code)).toContain('big-change');
  });
});

describe('progress and previous means', () => {
  it('counts only offered subjects', () => {
    const p = progressOf({ overall: d({ C: 5 }), subjects: { 101: d({ C: 5 }) } }, { gender: 'Girls' }, subjects);
    expect(p).toMatchObject({ overallDone: true, genderDone: true, subjectsDone: 1, subjectsTotal: 1, status: 'draft' });
  });
  it('reads last year from results, falling back to legacy history', () => {
    const state = {
      results: { 2024: { K1: { overall: d({ C: 1 }) } } },
      history: { K2: { 2024: { overall: 7.25, subjects: { 101: 6.1 } } } },
    };
    expect(previousMean(state, 'K1', 2025, { gender: 'Mixed' }, 'overall')).toBe(6);
    expect(previousMean(state, 'K2', 2025, { gender: 'Mixed' }, 'overall')).toBe(7.25);
    expect(previousMean(state, 'K2', 2025, { gender: 'Mixed' }, 'subject:101')).toBe(6.1);
    expect(previousMean(state, 'K3', 2025, { gender: 'Mixed' }, 'overall')).toBeNull();
  });
});
