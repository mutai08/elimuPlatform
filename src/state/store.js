// App state + the single write path. Pages read `state` and call actions; every
// change re-renders through subscribe(). Edits are applied optimistically, kept in
// localStorage under a key that includes exam year AND school (so one school's draft
// can never appear under another), and flushed to the repository with a debounce.
import { canEditResult, canSeeAllSchools, isAdminM, isStaff, roleOf, schoolScope } from '../core/access.js';
import { sumDists } from '../core/grading.js';
import { cohortDist, countedResults } from '../core/model.js';
import { latestReleasedExamYear, yearOptions } from '../core/years.js';

const listeners = new Set();
export const state = {
  ready: false, booting: true, user: null, member: null, noAccess: false, repoKind: null, summaries: {},
  year: null, years: [], subjects: [], schools: {}, results: {}, history: {},
  loaded: {}, online: true,
  sync: { state: 'idle', at: null, error: null },
  toast: null, updateReady: null,
};

let repo = null;
let scheduled = null;
export const getRepo = () => repo;
export const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
export function set(patch) { Object.assign(state, patch); listeners.forEach((fn) => fn(state)); }

const YEAR_KEY = 'e40:year';
const PENDING = 'e40:pending:';
const pendingKey = (year, knec) => `${PENDING}${year}:${knec}`;
const readJSON = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const writeJSON = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* quota/private mode */ } };

export function toast(text, kind = 'info', ms = 4000) {
  const id = Date.now();
  set({ toast: { id, text, kind } });
  if (ms) setTimeout(() => { if (state.toast?.id === id) set({ toast: null }); }, ms);
}

/** Boot: static lists, auth listener, connection listener. */
export async function init(repository) {
  repo = repository;
  const [subjects, baseSchools] = await Promise.all([
    fetch('subjects.json').then((r) => r.json()),
    fetch('schools.json').then((r) => r.json()),
  ]);
  const stored = Number(sessionStorage.getItem(YEAR_KEY));
  set({ subjects, baseSchools, repoKind: repo.kind, year: stored || latestReleasedExamYear() });
  repo.onConnection?.((online) => {
    set({ online });
    if (online) flushAll();
    else if (Object.keys(pendingKeys()).length) set({ sync: { ...state.sync, state: 'offline' } });
  });
  repo.onAuth(async (user) => {
    if (!user) { set({ user: null, member: null, noAccess: false, ready: true, booting: false, loaded: {}, results: {}, summaries: {} }); return; }
    set({ user, booting: true, noAccess: false });
    try {
      const member = await repo.getMember(user.email).catch(() => null);
      if (!roleOf(member)) { set({ member, noAccess: true }); return; }
      set({ member });
      if (state.onWelcome) { /* the welcome page records activation itself */ }
      else if (member.status === 'invited') await activateMember();
      else repo.saveMember(user.email, { lastSignInAt: Date.now() }).catch(() => {});
      if (!sessionStorage.getItem('e40:signin-logged')) { sessionStorage.setItem('e40:signin-logged', '1'); audit('auth.signin'); }
      const [dbSchools, history, examYears] = await Promise.all([
        repo.listSchools(), (schoolScope(member) === null ? repo.listHistory() : repo.listHistoryFor(schoolScope(member))).catch(() => ({})), repo.listExamYears().catch(() => []),
      ]);
      set({ schools: mergeSchools(state.baseSchools, dbSchools), history, years: yearOptions(examYears) });
      await loadYear(state.year);
      flushAll();
    } catch (e) {
      toast(`Couldn't load data: ${friendly(e)}`, 'error', 0);
    } finally {
      set({ ready: true, booting: false });
    }
  });
}

function mergeSchools(base, db) {
  const out = {};
  for (const s of base) out[s.knec] = { ...s };
  for (const [knec, s] of Object.entries(db || {})) out[knec] = { ...out[knec], ...s, knec };
  return out;
}

/** Loads results for a year and the year before (for comparisons). */
export async function loadYear(year, { force = false } = {}) {
  const need = [year, year - 1].filter((y) => force || !state.loaded[y]);
  if (!need.length) return;
  const lists = await Promise.all(need.map((y) => readYear(y)));
  const summaries = await Promise.all(need.map((y) => repo.getSummary(y).catch(() => null)));
  const results = { ...state.results };
  need.forEach((y, i) => { results[y] = applyPending(y, lists[i]); });
  set({ results, summaries: { ...state.summaries, ...Object.fromEntries(need.map((y, i) => [y, summaries[i]])) },
    loaded: { ...state.loaded, ...Object.fromEntries(need.map((y) => [y, true])) } });
  if (isStaff(state.member)) refreshSummary(year);
}

/** Staff read a whole year; school heads read only their own schools. */
function readYear(year) {
  const scope = schoolScope(state.member);
  return scope === null ? repo.listResults(year) : repo.listResultsFor(year, scope);
}

/** Loads several past years at once (trends, report cards). */
export async function loadYears(years) {
  const missing = years.filter((y) => !state.loaded[y]);
  if (!missing.length) return;
  const lists = await Promise.all(missing.map((y) => readYear(y)));
  const summaries = await Promise.all(missing.map((y) => repo.getSummary(y).catch(() => null)));
  const results = { ...state.results };
  missing.forEach((y, i) => { results[y] = applyPending(y, lists[i]); });
  set({ results, summaries: { ...state.summaries, ...Object.fromEntries(missing.map((y, i) => [y, summaries[i]])) }, loaded: { ...state.loaded, ...Object.fromEntries(missing.map((y) => [y, true])) } });
}

export async function setYear(year) {
  sessionStorage.setItem(YEAR_KEY, String(year));
  set({ year: Number(year) });
  await loadYear(Number(year));
}

// ---- writes -------------------------------------------------------------

function pendingKeys() {
  const out = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k?.startsWith(PENDING)) out[k] = readJSON(k);
  }
  return out;
}

function applyPending(year, list) {
  const out = { ...list };
  for (const [k, entry] of Object.entries(pendingKeys())) {
    const [y, knec] = k.slice(PENDING.length).split(':');
    if (Number(y) === Number(year) && entry?.patch) out[knec] = applyPatch(out[knec] || {}, entry.patch);
  }
  return out;
}

function applyPatch(target, patch) {
  const r = structuredClone(target || {});
  for (const [path, v] of Object.entries(patch)) {
    const parts = path.split('/');
    let node = r;
    while (parts.length > 1) { const p = parts.shift(); node[p] = { ...(node[p] || {}) }; node = node[p]; }
    node[parts[0]] = structuredClone(v);
  }
  return r;
}

/**
 * Single write path for results. `patch` keys are paths under results/{year}/{knec}
 * (e.g. 'overall', 'subjects/101', 'status'). Applied now, saved after a short pause.
 */
export function patchResult(year, knec, patch, { immediate = false } = {}) {
  const key = pendingKey(year, knec);
  const prev = readJSON(key) || { patch: {}, rev: 0 };
  const entry = { patch: { ...prev.patch, ...patch }, rev: prev.rev + 1 };
  writeJSON(key, entry);
  const yearResults = { ...(state.results[year] || {}) };
  yearResults[knec] = applyPatch(yearResults[knec], patch);
  set({ results: { ...state.results, [year]: yearResults }, sync: { ...state.sync, state: 'pending', error: null } });
  clearTimeout(scheduled?.[key]);
  scheduled = { ...scheduled, [key]: setTimeout(() => flush(year, knec), immediate ? 0 : 700) };
  return immediate ? flush(year, knec) : Promise.resolve();
}

async function flush(year, knec) {
  const key = pendingKey(year, knec);
  const entry = readJSON(key);
  if (!entry) return true;
  if (!state.online) { set({ sync: { ...state.sync, state: 'offline' } }); return false; }
  set({ sync: { ...state.sync, state: 'saving' } });
  try {
    await repo.saveResult(year, knec, entry.patch, state.user?.uid);
    noteEdit(year, knec, Object.keys(entry.patch).filter((k) => k !== 'status' && k !== 'returnNote'));
    const now = readJSON(key);
    if (now && now.rev === entry.rev) localStorage.removeItem(key);
    set({ sync: { state: 'saved', at: new Date(), error: null } });
    return true;
  } catch (e) {
    set({ sync: { state: 'error', at: state.sync.at, error: friendly(e) } });
    return false;
  }
}

export async function flushAll() {
  if (!state.user) return true;
  let ok = true;
  for (const k of Object.keys(pendingKeys())) {
    const [y, knec] = k.slice(PENDING.length).split(':');
    ok = (await flush(Number(y), knec)) && ok;
  }
  return ok;
}

export const hasPending = (year, knec) => !!localStorage.getItem(pendingKey(year, knec));

export async function saveSchool(knec, patch) {
  const schools = { ...state.schools, [knec]: { ...state.schools[knec], ...patch } };
  set({ schools });
  try {
    await repo.saveSchool(knec, patch);
    audit('school.updated', { school: knec, details: Object.entries(patch).map(([k, v]) => `${k}: ${typeof v === 'object' ? Object.keys(v).join(' ') : v}`).join('; ') });
    return true;
  } catch (e) {
    toast(`School details not saved: ${friendly(e)}`, 'error', 0); return false;
  }
}

/** Plain-language error text (never raw Firebase codes on screen). */
export function friendly(e) {
  const code = e?.code || '';
  const map = {
    'auth/invalid-credential': "That email and password don't match.",
    'auth/wrong-password': "That email and password don't match.",
    'auth/user-not-found': "That email and password don't match.",
    'auth/too-many-requests': 'Too many attempts. Wait a few minutes, then try again.',
    'auth/network-request-failed': 'No connection. Check your internet and try again.',
    'auth/invalid-email': 'Enter a valid email address.',
    'auth/user-disabled': 'This account has been disabled. Contact your admin.',
    PERMISSION_DENIED: "You don't have permission to change this record.",
    'permission-denied': "You don't have permission to change this record.",
  };
  if (map[code]) return map[code];
  if (/permission/i.test(e?.message || '')) return map.PERMISSION_DENIED;
  return e?.message || 'Something went wrong.';
}

export const isAdmin = () => isAdminM(state.member);
export const canEdit = (result, knec) => canEditResult(state.member, knec, result);
export const role = () => roleOf(state.member);

// ---- membership -----------------------------------------------------------

/** First sign-in of an invited person: mark them active. */
export async function activateMember() {
  if (!state.user || !state.member) return;
  const patch = { status: 'active', uid: state.user.uid, activatedAt: Date.now(), lastSignInAt: Date.now() };
  await repo.saveMember(state.user.email, patch);
  set({ member: { ...state.member, ...patch } });
  audit('member.activated', { details: 'Accepted invite' });
}

// ---- status changes & county summaries -----------------------------------

const STATUS_ACTION = { submitted: 'result.submitted', approved: 'result.approved', draft: 'result.returned' };

/** Submit / approve / return / reopen — saved immediately, audited, summary refreshed. */
export async function setResultStatus(year, knec, status, { note = null, reopen = false } = {}) {
  const prev = state.results[year]?.[knec]?.status;
  await patchResult(year, knec, { status, ...(status === 'draft' ? { returnNote: note || null } : {}) }, { immediate: true });
  if (state.sync.state === 'error') return false;
  const action = reopen ? 'result.reopened' : STATUS_ACTION[status] || 'result.status';
  audit(action, { year, school: knec, details: `${prev || 'draft'} → ${status}${note ? ` · ${note}` : ''}` });
  if (isStaff(state.member)) refreshSummary(year);
  return true;
}

/** County aggregates for people who can't read every school (school heads). */
export function computeSummary(year) {
  const rows = countedResults(state.results[year]);
  const subjects = {};
  for (const [, r] of rows) for (const code of Object.keys(r.subjects || {})) (subjects[code] ??= []).push(r.subjects[code]);
  return {
    schools: rows.length,
    overall: sumDists(rows.map(([, r]) => r.overall)),
    boys: sumDists(rows.map(([k, r]) => cohortDist(r, state.schools[k], 'boys'))),
    girls: sumDists(rows.map(([k, r]) => cohortDist(r, state.schools[k], 'girls'))),
    subjects: Object.fromEntries(Object.entries(subjects).map(([c, list]) => [c, sumDists(list)])),
  };
}

let summaryTimer = null;
function refreshSummary(year) {
  if (!canSeeAllSchools(state.member) || !isStaff(state.member)) return;
  clearTimeout(summaryTimer);
  summaryTimer = setTimeout(async () => {
    const next = computeSummary(year);
    const cur = state.summaries[year];
    if (cur && JSON.stringify({ ...cur, updatedAt: 0 }) === JSON.stringify({ ...next, updatedAt: 0 })) return;
    try { await repo.saveSummary(year, next); set({ summaries: { ...state.summaries, [year]: next } }); } catch { /* non-fatal */ }
  }, 1500);
}

// ---- audit log ------------------------------------------------------------

/** Appends to the admin audit log. Never blocks or fails the user's action. */
export function audit(action, { year = null, school = null, details = null } = {}) {
  if (!state.user || !repo?.appendAudit) return;
  const entry = { uid: state.user.uid, email: state.user.email, role: roleOf(state.member) || 'none', action };
  if (year) entry.year = Number(year);
  if (school) entry.school = school;
  if (details) entry.details = String(details).slice(0, 300);
  repo.appendAudit(entry).catch((e) => console.warn('audit not written', e));
}

// Editing saves every keystroke pause; log at most once per school every 10 minutes.
const editLog = {};
function noteEdit(year, knec, fields) {
  if (!fields.length) return;
  const k = `${year}:${knec}`;
  const e = (editLog[k] ??= { at: 0, fields: new Set() });
  fields.forEach((f) => e.fields.add(f.replace(/^subjects\//, 'subject ')));
  if (Date.now() - e.at < 10 * 60 * 1000) return;
  audit('result.edited', { year, school: knec, details: [...e.fields].slice(0, 12).join(', ') });
  e.at = Date.now(); e.fields.clear();
}
