#!/usr/bin/env node
// Copies Effective 40 v2 data into the v3 shape. COPY ONLY: legacy nodes are read,
// never changed or deleted, and a target that already exists is never overwritten.
//
//   GOOGLE_APPLICATION_CREDENTIALS=./service-account.json node scripts/migrate-legacy.mjs                   # dry run
//   GOOGLE_APPLICATION_CREDENTIALS=./service-account.json node scripts/migrate-legacy.mjs --apply --year-shift 1
//
// --year-shift N   v2 keyed records by the calendar year they were typed in (knec_2026).
//                  KCSE results arrive in January, so data typed in 2026 is usually KCSE 2025:
//                  use --year-shift 1. The dry run prints the years found so you can decide.
// --status S       status for copied results: draft (default) | submitted | approved
import { readFileSync } from 'node:fs';
import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { getDatabase } from 'firebase-admin/database';
import { planMigration } from './migration-plan.mjs';

const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : def; };
const APPLY = args.includes('--apply');
const SHIFT = Number(opt('--year-shift', '0'));
const STATUS = opt('--status', 'draft');
const DB_URL = opt('--db', 'https://effective40-64d24-default-rtdb.firebaseio.com');
if (!['draft', 'submitted', 'approved'].includes(STATUS)) throw new Error('--status must be draft, submitted or approved');
if (!Number.isInteger(SHIFT) || SHIFT < 0 || SHIFT > 2) throw new Error('--year-shift must be 0, 1 or 2');

initializeApp({ credential: applicationDefault(), databaseURL: DB_URL });
const db = getDatabase();
const read = async (p) => (await db.ref(p).get()).val() || {};
const knownSchools = JSON.parse(readFileSync(new URL('../public/schools.json', import.meta.url)));

const [institutions, overall, boys, girls, subjects, results, schools, history] = await Promise.all([
  read('institutions'), read('overallPerformance'), read('boysPerformance'), read('girlsPerformance'),
  read('subjectsPerformance'), read('results'), read('schools'), read('history'),
]);

const { writes, plan, examYears } = planMigration(
  { institutions, overall, boys, girls, subjects },
  { results, schools, history },
  { knownSchools, shift: SHIFT, status: STATUS },
);

console.log('Legacy records by calendar-year key:', plan.years);
console.log(`Year shift ${SHIFT} → exam years: ${examYears.join(', ') || 'none'}`);
console.log(`Planned: ${plan.results} results, ${plan.schools} school fields, ${plan.history} history means. Already present (skipped): ${plan.skipped}.`);
if (!APPLY) { console.log('\nDry run only — nothing written. Re-run with --apply. Legacy nodes are never modified.'); process.exit(0); }
await db.ref().update(writes);
console.log(`Written ${Object.keys(writes).length} paths.`);
process.exit(0);
