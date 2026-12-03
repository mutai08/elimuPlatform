// The only place KCSE grading maths lives.
// 12-point scale: A=12 … E=1. X (absent), Y (irregularity), Z (cancelled) score 0
// and are NOT counted as candidates. Mean = points / A–E candidates.

export const GRADES = ['A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'C-', 'D+', 'D', 'D-', 'E'];
export const NON_GRADES = ['X', 'Y', 'Z'];
export const ALL_GRADES = [...GRADES, ...NON_GRADES];

export const POINTS = Object.freeze({
  A: 12, 'A-': 11, 'B+': 10, B: 9, 'B-': 8, 'C+': 7, C: 6, 'C-': 5,
  'D+': 4, D: 3, 'D-': 2, E: 1, X: 0, Y: 0, Z: 0,
});

// Lower bound of each mean grade. A mean of exactly 11.5 is an A.
const CUTS = [
  [11.5, 'A'], [10.5, 'A-'], [9.5, 'B+'], [8.5, 'B'], [7.5, 'B-'], [6.5, 'C+'],
  [5.5, 'C'], [4.5, 'C-'], [3.5, 'D+'], [2.5, 'D'], [1.5, 'D-'],
];

/** A fresh distribution with every grade at 0. */
export const emptyDist = () => Object.fromEntries(ALL_GRADES.map((g) => [g, 0]));

/** Coerces user input to a whole, non-negative candidate count. */
export function toCount(value) {
  if (value === '' || value === null || value === undefined) return 0;
  const n = Number(String(value).trim());
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

/** Normalises any stored or typed distribution into {A..Z: int}. */
export function normalise(dist) {
  const out = emptyDist();
  if (!dist) return out;
  for (const g of ALL_GRADES) out[g] = toCount(dist[g]);
  return out;
}

export const entryOf = (dist) => GRADES.reduce((t, g) => t + toCount(dist?.[g]), 0);
export const pointsOf = (dist) => GRADES.reduce((t, g) => t + toCount(dist?.[g]) * POINTS[g], 0);
export const absentOf = (dist) => NON_GRADES.reduce((t, g) => t + toCount(dist?.[g]), 0);

/** Mean score, or null when there are no A–E candidates. */
export function meanOf(dist) {
  const entry = entryOf(dist);
  return entry > 0 ? pointsOf(dist) / entry : null;
}

/** Mean grade for a mean score; null for a null mean. */
export function gradeFor(mean) {
  if (mean === null || mean === undefined || Number.isNaN(mean)) return null;
  for (const [cut, grade] of CUTS) if (mean >= cut - 1e-9) return grade;
  return 'E';
}

/** Letter band used for colour: A, B, C, D or E. */
export const bandOf = (grade) => (grade ? grade[0] : null);

/** {entry, points, mean, grade} for one distribution. */
export function summarise(dist) {
  const entry = entryOf(dist);
  const points = pointsOf(dist);
  const mean = entry > 0 ? points / entry : null;
  return { entry, points, mean, grade: gradeFor(mean) };
}

/** Adds distributions together. Weighted aggregation = summarise(sumDists(list)). */
export function sumDists(list) {
  const out = emptyDist();
  for (const d of list) if (d) for (const g of ALL_GRADES) out[g] += toCount(d[g]);
  return out;
}

/** Candidate-weighted summary across many distributions (county, zone…). */
export const aggregate = (list) => summarise(sumDists(list));

/** Candidates at C+ or above (university-entry threshold). */
export const atLeastCPlus = (dist) =>
  ['A', 'A-', 'B+', 'B', 'B-', 'C+'].reduce((t, g) => t + toCount(dist?.[g]), 0);

/** True when any grade has a count. */
export const hasData = (dist) => !!dist && ALL_GRADES.some((g) => toCount(dist[g]) > 0);

// Legacy (v2) grade keys used by overall/boys/girlsPerformance.
export const LEGACY_KEYS = {
  gA: 'A', gAminus: 'A-', gBplus: 'B+', gB: 'B', gBminus: 'B-', gCplus: 'C+', gC: 'C',
  gCminus: 'C-', gDplus: 'D+', gD: 'D', gDminus: 'D-', gE: 'E', gX: 'X', gY: 'Y', gZ: 'Z',
};

/** Converts a legacy {gA, gAminus…} or {A, 'A-'…} grades object to a distribution. */
export function fromLegacy(grades) {
  if (!grades) return emptyDist();
  const out = emptyDist();
  for (const [k, v] of Object.entries(grades)) {
    const g = LEGACY_KEYS[k] || (ALL_GRADES.includes(k) ? k : null);
    if (g) out[g] = toCount(v);
  }
  return out;
}
