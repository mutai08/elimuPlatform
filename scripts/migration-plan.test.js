import { describe, expect, it } from 'vitest';
import { planMigration } from './migration-plan.mjs';

// Shaped like the v2 database (overall.html / subjects.html writes).
const legacy = {
  institutions: { p1: { knecCode: '09203406', institution: 'GATWE MIXED', zone: 'INOI', category: 'SUB-COUNTY', type: 'Public', schoolType: 'Mixed' } },
  overall: { '09203406_2026': { grades: { gA: 0, gAminus: 2, gB: 9, gC: 14, gX: 1 }, previousMeans: { lastYear: 6.902, twoYearsAgo: 6.65, threeYearsAgo: 0 } } },
  boys: { '09203406_2026': { grades: { gB: 5 } } },
  girls: {},
  subjects: { '09203406_2026': { 101: { grades: { A: 1, 'C+': 3 }, previousMeans: { mean2024: '5.8200', mean2023: null } }, bad: { grades: {} } } },
};

describe('planMigration', () => {
  it('shifts calendar-year keys to exam years and copies all cohorts', () => {
    const { writes, examYears } = planMigration(legacy, {}, { shift: 1, now: 1 });
    expect(examYears).toEqual([2025]);
    const r = writes['results/2025/09203406'];
    expect(r.overall).toMatchObject({ 'A-': 2, B: 9, C: 14, X: 1 });
    expect(r.boys.B).toBe(5);
    expect(r.subjects['101']).toMatchObject({ A: 1, 'C+': 3 });
    expect(r.subjects.bad).toBeUndefined();
    expect(r.status).toBe('draft');
  });
  it('records previous means as history, as numbers, skipping blanks', () => {
    const { writes } = planMigration(legacy, {}, { shift: 1 });
    expect(writes['history/09203406/2024/overall']).toBe(6.902);
    expect(writes['history/09203406/2023/overall']).toBe(6.65);
    expect(writes['history/09203406/2022/overall']).toBeUndefined();
    expect(writes['history/09203406/2024/subjects/101']).toBe(5.82);
  });
  it('never overwrites existing v3 data and never writes legacy paths', () => {
    const existing = { results: { 2025: { '09203406': { status: 'approved' } } }, schools: { '09203406': { zone: 'MUTIRA' } }, history: { '09203406': { 2024: { overall: 7 } } } };
    const { writes, plan } = planMigration(legacy, existing, { shift: 1 });
    expect(writes['results/2025/09203406']).toBeUndefined();
    expect(writes['schools/09203406/zone']).toBeUndefined();
    expect(writes['schools/09203406/category']).toBe('SUB-COUNTY');
    expect(writes['history/09203406/2024/overall']).toBeUndefined();
    expect(plan.skipped).toBeGreaterThan(0);
    expect(Object.keys(writes).every((p) => /^(results|schools|history)\//.test(p))).toBe(true);
  });
  it('maps the unregistered SFD school to a stable key', () => {
    const { writes } = planMigration({ overall: { 'OngoingReg_2026': { grades: { gC: 1 } } } }, {}, {});
    expect(writes['results/2026/PENDING-SFD']).toBeDefined();
  });
});
