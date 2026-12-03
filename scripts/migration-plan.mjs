// Pure planning step for migrate-legacy.mjs: legacy data in, a flat map of writes out.
// No I/O, so it is unit-tested (scripts/migration-plan.test.js).
// Never produces a write to a legacy node, and never targets a path that already exists.
import { fromLegacy } from '../src/core/grading.js';

const cleanKnec = (k) => String(k || '').replace(/[^a-zA-Z0-9]/g, '');
export const knecFor = (raw) => {
  const c = cleanKnec(raw);
  if (/^\d{8}$/.test(c)) return c;
  return c.toLowerCase().includes('ongoing') ? 'PENDING-SFD' : c;
};
const num = (v) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? Number(n.toFixed(4)) : null; };

export function planMigration(legacy, existing = {}, opts = {}) {
  const { institutions = {}, overall = {}, boys = {}, girls = {}, subjects = {} } = legacy;
  const { results: exResults = {}, schools: exSchools = {}, history: exHistory = {} } = existing;
  const { knownSchools = [], shift = 0, status = 'draft', now = Date.now() } = opts;
  const splitKey = (key) => {
    const m = String(key).match(/^(.*)_(\d{4})$/);
    return m ? { knec: knecFor(m[1]), year: Number(m[2]) - shift, rawYear: Number(m[2]) } : null;
  };

  const writes = {};
  const plan = { schools: 0, results: 0, history: 0, skipped: 0, years: {} };
  const put = (path, value, exists) => { if (exists) { plan.skipped++; return false; } writes[path] = value; return true; };

  // Schools: fill only the fields the v3 school record lacks.
  const byKnec = {};
  for (const s of knownSchools) byKnec[s.knec] = { _base: s };
  for (const inst of Object.values(institutions)) {
    const k = knecFor(inst?.knecCode);
    if (k) byKnec[k] = { ...byKnec[k], ...inst };
  }
  for (const [knec, inst] of Object.entries(byKnec)) {
    const cur = exSchools[knec] || {};
    const rec = {
      name: (inst.institution || inst._base?.name || '').trim(),
      zone: inst.zone, category: inst.category, type: inst.type,
      gender: inst.schoolType || inst._base?.gender,
    };
    for (const [f, v] of Object.entries(rec)) if (v && !cur[f]) { writes[`schools/${knec}/${f}`] = v; plan.schools++; }
  }

  // Results and history means.
  const results = {};
  for (const [cohort, src] of Object.entries({ overall, boys, girls })) {
    for (const [key, rec] of Object.entries(src)) {
      const k = splitKey(key);
      if (!k?.knec || !rec) continue;
      plan.years[k.rawYear] = (plan.years[k.rawYear] || 0) + 1;
      (results[`${k.year}/${k.knec}`] ??= { year: k.year, knec: k.knec })[cohort] = fromLegacy(rec.grades);
      const pm = rec.previousMeans || {};
      for (const [y, v] of [[k.year - 1, pm.lastYear], [k.year - 2, pm.twoYearsAgo], [k.year - 3, pm.threeYearsAgo]]) {
        const m = num(v);
        if (m && put(`history/${k.knec}/${y}/${cohort}`, m, exHistory?.[k.knec]?.[y]?.[cohort] !== undefined)) plan.history++;
      }
    }
  }
  for (const [key, bySubject] of Object.entries(subjects)) {
    const k = splitKey(key);
    if (!k?.knec) continue;
    const r = (results[`${k.year}/${k.knec}`] ??= { year: k.year, knec: k.knec });
    for (const [code, rec] of Object.entries(bySubject || {})) {
      if (!/^\d{3}$/.test(code) || !rec) continue;
      (r.subjects ??= {})[code] = fromLegacy(rec.grades);
      // v2 labelled these boxes 2024/2023/2022 regardless of the exam year.
      for (const [label, y] of [['mean2024', 2024], ['mean2023', 2023], ['mean2022', 2022]]) {
        const m = num(rec.previousMeans?.[label]);
        if (m && put(`history/${k.knec}/${y}/subjects/${code}`, m, exHistory?.[k.knec]?.[y]?.subjects?.[code] !== undefined)) plan.history++;
      }
    }
  }
  for (const r of Object.values(results)) {
    const { year, knec, ...body } = r;
    if (put(`results/${year}/${knec}`, { ...body, status, updatedAt: now, updatedBy: 'migration' }, !!exResults?.[year]?.[knec])) plan.results++;
  }

  const examYears = [...new Set(Object.values(results).map((r) => r.year))].sort();
  return { writes, plan, examYears };
}
