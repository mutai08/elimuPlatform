// Domain rules on top of grading: cohorts, completion, checks and comparisons.
import { aggregate, emptyDist, entryOf, hasData, normalise, summarise } from './grading.js';

export const STATUS = { DRAFT: 'draft', SUBMITTED: 'submitted', APPROVED: 'approved' };
export const COHORTS = ['overall', 'boys', 'girls'];
export const ZONES = ['INOI', 'MUTIRA', 'GAKOIGO'];
export const CATEGORIES = ['NATIONAL', 'EXTRA-COUNTY', 'COUNTY', 'SUB-COUNTY'];
export const SCHOOL_TYPES = ['Public', 'Private'];
export const GENDERS = ['Boys', 'Girls', 'Mixed'];

/** Cohort tabs a school needs: single-sex schools only enter Overall. */
export const cohortsFor = (school) => (school?.gender === 'Mixed' || !school?.gender ? COHORTS : ['overall']);

/**
 * A cohort's distribution, derived for single-sex schools: a boys' school's
 * overall IS its boys' result. Derived, never stored.
 */
export function cohortDist(result, school, cohort) {
  if (!result) return emptyDist();
  if (cohort === 'overall') return normalise(result.overall);
  if (school?.gender === 'Boys') return cohort === 'boys' ? normalise(result.overall) : emptyDist();
  if (school?.gender === 'Girls') return cohort === 'girls' ? normalise(result.overall) : emptyDist();
  return normalise(result[cohort]);
}

export const subjectDist = (result, code) => normalise(result?.subjects?.[code]);

/** Subjects a school offers: its saved list, else compulsory + any with data. */
export function offeredSubjects(school, subjects, result) {
  const saved = school?.offeredSubjects;
  if (saved && Object.keys(saved).length) return subjects.filter((s) => saved[s.code]);
  return subjects.filter((s) => s.compulsory || hasData(result?.subjects?.[s.code]));
}

/** Progress of one school's entry for a year. */
export function progressOf(result, school, subjects) {
  const overallDone = entryOf(result?.overall) > 0;
  const mixed = school?.gender === 'Mixed' || !school?.gender;
  const genderDone = !mixed || (entryOf(result?.boys) + entryOf(result?.girls) > 0);
  const offered = offeredSubjects(school, subjects, result);
  const subjectsDone = offered.filter((s) => entryOf(result?.subjects?.[s.code]) > 0).length;
  const status = result?.status || (hasAny(result) ? STATUS.DRAFT : null);
  return {
    status, overallDone, genderDone, mixed,
    subjectsDone, subjectsTotal: offered.length,
    complete: status === STATUS.SUBMITTED || status === STATUS.APPROVED,
    started: hasAny(result),
  };
}

const hasAny = (r) => !!r && (hasData(r.overall) || hasData(r.boys) || hasData(r.girls) ||
  Object.values(r.subjects || {}).some(hasData));

/** Previous exam year's mean for a cohort/subject: from results, else legacy history. */
export function previousMean({ results, history }, knec, year, school, key) {
  const prevYear = Number(year) - 1;
  const prev = results?.[prevYear]?.[knec];
  const dist = key.startsWith('subject:')
    ? subjectDist(prev, key.slice(8))
    : cohortDist(prev, school, key);
  const fromResults = summarise(dist).mean;
  if (fromResults !== null) return fromResults;
  const h = history?.[knec]?.[prevYear];
  if (!h) return null;
  const v = key.startsWith('subject:') ? h.subjects?.[key.slice(8)] : h[key];
  return typeof v === 'number' && v > 0 ? v : null;
}

/**
 * Consistency checks for one school's result. Each check: {level, code, text, step}.
 * level 'error' must be reviewed before approval; 'warn' is advisory.
 */
export function checksFor(result, school, subjects, prevOverallMean = null) {
  const out = [];
  if (!result) return out;
  const overall = entryOf(result.overall);
  const mixed = school?.gender === 'Mixed' || !school?.gender;
  if (mixed) {
    const b = entryOf(result.boys);
    const g = entryOf(result.girls);
    if ((b || g) && overall && b + g !== overall) {
      out.push({ level: 'error', code: 'gender-total', step: 'grades',
        text: `Boys (${b}) + girls (${g}) = ${b + g}, but the overall entry is ${overall}.` });
    }
  } else if (hasData(result.boys) || hasData(result.girls)) {
    const other = school.gender === 'Boys' ? 'girls' : 'boys';
    if (hasData(result[other])) {
      out.push({ level: 'warn', code: 'single-sex', step: 'grades',
        text: `${other === 'girls' ? 'Girls' : 'Boys'}' results recorded for a ${school.gender.toLowerCase()}' school.` });
    }
  }
  for (const s of subjects) {
    const e = entryOf(result.subjects?.[s.code]);
    if (overall && e > overall) {
      out.push({ level: 'error', code: 'subject-entry', step: 'subjects',
        text: `${s.name} has ${e} candidates but the school entry is ${overall}.` });
    }
  }
  const mean = summarise(result.overall).mean;
  if (mean !== null && prevOverallMean !== null && Math.abs(mean - prevOverallMean) > 2) {
    out.push({ level: 'warn', code: 'big-change', step: 'grades',
      text: `Mean moved ${signed(mean - prevOverallMean)} from last year — please confirm.` });
  }
  return out;
}

export const signed = (n, dp = 3) => (n === null || n === undefined ? '—' : `${n >= 0 ? '+' : '−'}${Math.abs(n).toFixed(dp)}`);

/** Results counted in analytics: submitted or approved, optionally drafts too. */
export function countedResults(results, includeDrafts = false) {
  return Object.entries(results || {}).filter(([, r]) =>
    r && (r.status === STATUS.SUBMITTED || r.status === STATUS.APPROVED || (includeDrafts && hasData(r.overall))));
}

export { aggregate, summarise };
