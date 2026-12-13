// Entry wizard: School → Grades → Subjects → Review, in a focused layout.
// Every edit goes through patchResult (debounced autosave, offline-safe).
import { html, nothing } from 'lit-html';
import { live } from 'lit-html/directives/live.js';
import { ALL_GRADES, GRADES, NON_GRADES, POINTS, entryOf, normalise, summarise, toCount } from '../core/grading.js';
import {
  CATEGORIES, GENDERS, SCHOOL_TYPES, ZONES, checksFor, cohortDist, cohortsFor, offeredSubjects,
  previousMean, progressOf,
} from '../core/model.js';
import { go, href } from '../router.js';
import { canApprove, canViewSchool } from '../core/access.js';
import { canEdit, flushAll, isAdmin, patchResult, saveSchool, set, setResultStatus, state, toast } from '../state/store.js';
import { brand } from '../ui/shell.js';
import { delta, fmtMean, gradeChip, icon, statusChip, syncBadge } from '../ui/components.js';
import { nextStep } from './overview.js';

const ui = { cohort: 'overall', query: '', xyz: false, returnNote: '' };
const STEPS = [['school', 'School details'], ['grades', 'Grade distribution'], ['subjects', 'Subjects'], ['review', 'Review & submit']];
const COHORT_LABEL = { overall: 'Overall', boys: 'Boys', girls: 'Girls' };
const rerender = () => set({});

// ---------- school picker (#/entry) ----------

export function pickView() {
  const { year, schools, subjects } = state;
  const q = ui.query.toLowerCase();
  const list = Object.values(schools).filter((s) => canViewSchool(state.member, s.knec) && (!q || s.name.toLowerCase().includes(q) || s.knec.includes(q)))
    .sort((a, b) => a.name.localeCompare(b.name));
  return html`
  <div class="page-head"><div><h1>Enter KCSE ${year} results</h1><p class="muted">Choose a school. Your work saves as you type and you can come back at any point.</p></div></div>
  <div class="card flush">
    <div class="card-head"><label class="search">${icon('search')}<span class="sr">Search schools</span>
      <input type="search" placeholder="School name or KNEC code" .value=${live(ui.query)} @input=${(e) => { ui.query = e.target.value; rerender(); }}></label>
      <span class="muted small">${list.length} schools</span></div>
    <ul class="school-list">
      ${list.map((s) => { const p = progressOf(state.results[year]?.[s.knec], s, subjects);
        return html`<li><a href=${href(`/entry/${s.knec}/${nextStep(p)}`)}>
          <span><span class="strong">${s.name}</span><span class="muted small block">${s.knecPending ? 'KNEC code pending' : s.knec} · ${s.gender || 'Mixed'}${s.zone ? ` · ${s.zone}` : ''}</span></span>
          <span class="row-end">${statusChip(p.status)}${icon('next')}</span></a></li>`; })}
    </ul>
  </div>`;
}

// ---------- wizard ----------

export function entryView(route) {
  const { year } = state;
  const school = state.schools[route.knec];
  if (!school || !canViewSchool(state.member, route.knec)) return html`<div class="focus"><main id="main" class="page narrow"><h1>School not found</h1><p><a href=${href('/entry')}>Choose a school</a></p></main></div>`;
  const result = state.results[year]?.[route.knec] || {};
  const editable = canEdit(result, route.knec);
  const stepIdx = Math.max(0, STEPS.findIndex(([k]) => k === route.step));
  const progress = progressOf(result, school, state.subjects);
  const done = { school: !!(school.zone && school.gender), grades: progress.overallDone && progress.genderDone,
    subjects: progress.subjectsTotal > 0 && progress.subjectsDone === progress.subjectsTotal, review: progress.complete };
  const body = { school: schoolStep, grades: gradesStep, subjects: subjectsStep, review: reviewStep }[STEPS[stepIdx][0]];

  return html`
  <div class="focus">
    <header class="focus-bar">
      <div class="focus-left">
        <a class="btn btn-ghost-dark" href=${href('/overview')} @click=${() => flushAll()}>${icon('x', 16)} Exit</a>
        <div><div class="focus-title">${school.name} <span class="focus-meta">· ${school.knecPending ? 'KNEC pending' : school.knec}${school.zone ? ` · ${school.zone}` : ''}</span></div>
          <div class="focus-sub">KCSE ${year} results ${result.status ? html`· ${statusChip(result.status)}` : nothing}</div></div>
      </div>
      <div class="focus-right">${state.repoKind === 'memory' ? html`<span class="pill pill-demo">Demo</span>` : nothing}${syncBadge()}</div>
    </header>
    <nav class="stepper" aria-label="Entry steps"><ol>
      ${STEPS.map(([k, label], i) => html`<li><a href=${href(`/entry/${school.knec}/${k}`)} aria-current=${i === stepIdx ? 'step' : 'false'} class=${done[k] && i !== stepIdx ? 'done' : ''}>
        <span class="step-n">${done[k] && i !== stepIdx ? '✓' : i + 1}</span>${label}</a></li>`)}
    </ol></nav>
    <main id="main" tabindex="-1" class="focus-main">
      ${!editable ? html`<div class="note note-info">${icon('lock')}<span>These results are approved and read-only. An admin can reopen them.</span></div>` : nothing}
      ${body({ school, result, year, editable })}
    </main>
  </div>`;
}

const navRow = (back, next, nextLabel) => html`
  <div class="nav-row">
    ${back ? html`<a class="btn" href=${href(back[0])}>${icon('back', 16)} ${back[1]}</a>` : html`<span></span>`}
    ${next ? html`<a class="btn btn-primary" href=${href(next)}>${nextLabel} ${icon('next', 16)}</a>` : nothing}
  </div>`;

// Step 1 — school details and offered subjects (saved on the school record).
function schoolStep({ school, result, editable }) {
  const offered = new Set(offeredSubjects(school, state.subjects, result).map((s) => s.code));
  const save = (field) => (e) => saveSchool(school.knec, { [field]: e.target.value });
  const toggle = (code) => (e) => {
    const next = { ...Object.fromEntries([...offered].map((c) => [c, true])) };
    if (e.target.checked) next[code] = true; else delete next[code];
    saveSchool(school.knec, { offeredSubjects: next });
  };
  const select = (id, label, field, options) => html`<div class="field"><label for=${id}>${label}</label>
    <select id=${id} ?disabled=${!editable} @change=${save(field)}><option value="">Select…</option>
    ${options.map((o) => html`<option ?selected=${school[field] === o}>${o}</option>`)}</select></div>`;
  const groups = [...new Set(state.subjects.map((s) => s.group))];
  return html`
  <section class="card">
    <h1 class="h2">School details</h1>
    <p class="muted">Checked once per school. Changes apply to every exam year.</p>
    <div class="form-grid">
      <div class="field"><label for="sname">School name</label><input id="sname" .value=${live(school.name)} ?disabled=${!editable} @change=${save('name')}></div>
      <div class="field"><label for="sknec">KNEC code</label><input id="sknec" .value=${school.knec} disabled></div>
      ${select('zone', 'Zone', 'zone', ZONES)}
      ${select('cat', 'Category', 'category', CATEGORIES)}
      ${select('type', 'Type', 'type', SCHOOL_TYPES)}
      ${select('gender', 'School type', 'gender', GENDERS)}
    </div>
  </section>
  <section class="card">
    <h2>Subjects offered</h2>
    <p class="muted">Only these subjects appear in the Subjects step and the school's report.</p>
    <div class="subject-groups">
      ${groups.map((g) => html`<fieldset><legend>${g}</legend>
        ${state.subjects.filter((s) => s.group === g).map((s) => html`<label class="check"><input type="checkbox" .checked=${offered.has(s.code)} ?disabled=${!editable || s.compulsory} @change=${toggle(s.code)}> ${s.name} <span class="muted small">${s.code}</span></label>`)}
      </fieldset>`)}
    </div>
  </section>
  ${navRow(['/entry', 'All schools'], `/entry/${school.knec}/grades`, 'Next: grades')}`;
}

// Step 2 — overall / boys / girls grade distributions.
function gradesStep({ school, result, year, editable }) {
  const cohorts = cohortsFor(school);
  if (!cohorts.includes(ui.cohort)) ui.cohort = 'overall';
  const c = ui.cohort;
  const dist = normalise(result[c]);
  const sum = summarise(dist);
  const prev = previousMean(state, school.knec, year, school, c);
  const change = sum.mean !== null && prev !== null ? sum.mean - prev : null;
  // Read the latest value at event time — renders are batched per frame, so a
  // closed-over `dist` could be stale when cells change quickly (paste, autofill).
  const setGrade = (g) => (e) => {
    const current = normalise(state.results[year]?.[school.knec]?.[c]);
    patchResult(year, school.knec, { [c]: { ...current, [g]: toCount(e.target.value) } });
  };
  const checks = checksFor(result, school, [], null).filter((x) => x.step === 'grades');
  const overallEntry = entryOf(result.overall);
  const idx = cohorts.indexOf(c);
  const nextCohort = cohorts[idx + 1];
  const cell = (g) => html`<label class="grade-cell"><span class="grade-cell-top"><span class="g band-text-${g[0]}">${g}</span><span class="muted tiny">${POINTS[g]} pts</span></span>
    <input inputmode="numeric" pattern="[0-9]*" autocomplete="off" placeholder="0" aria-label=${`${COHORT_LABEL[c]} candidates with ${g}`}
      .value=${live(dist[g] ? String(dist[g]) : '')} ?disabled=${!editable} @input=${setGrade(g)} @focus=${(e) => e.target.select()}></label>`;
  return html`
  <div class="split">
    <section class="card">
      <div class="card-title-row">
        <div><h1 class="h2">Grade distribution</h1><p class="muted">Number of candidates at each grade. Totals and mean update as you type.</p></div>
        ${cohorts.length > 1 ? html`<div class="seg" role="tablist" aria-label="Cohort">${cohorts.map((k) => html`<button role="tab" class="seg-btn" aria-selected=${k === c} aria-pressed=${k === c} @click=${() => { ui.cohort = k; rerender(); }}>${COHORT_LABEL[k]}${hasEntries(result[k]) && k !== c ? ' ✓' : ''}</button>`)}</div>`
          : html`<span class="pill pill-none">${school.gender}' school — overall counts as ${school.gender.toLowerCase()}</span>`}
      </div>
      <div class="grade-grid">${GRADES.map(cell)}</div>
      <details class="xyz" ?open=${ui.xyz || NON_GRADES.some((g) => dist[g])} @toggle=${(e) => { ui.xyz = e.target.open; }}>
        <summary>X, Y, Z — absent, irregularity, cancelled (not counted in the mean)</summary>
        <div class="grade-grid three">${NON_GRADES.map(cell)}</div>
      </details>
      ${distributionBar(dist)}
      <div class="nav-row">
        <a class="btn" href=${href(`/entry/${school.knec}/school`)}>${icon('back', 16)} School details</a>
        ${nextCohort ? html`<button class="btn btn-primary" @click=${() => { ui.cohort = nextCohort; rerender(); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>Next: ${COHORT_LABEL[nextCohort]} ${icon('next', 16)}</button>`
          : html`<a class="btn btn-primary" href=${href(`/entry/${school.knec}/subjects`)}>Next: subjects ${icon('next', 16)}</a>`}
      </div>
    </section>
    <aside class="stack sticky-side">
      <section class="card dark live-panel" aria-live="polite" aria-label="Live result">
        <div class="eyebrow">${COHORT_LABEL[c]} · live result</div>
        <div class="live-main"><span class="live-mean">${fmtMean(sum.mean)}</span><span class="live-grade">${sum.grade || '—'}</span></div>
        <div class="live-delta">${prev !== null ? html`${delta(change)} vs KCSE ${year - 1} (${fmtMean(prev)})` : html`<span class="muted-dark">No KCSE ${year - 1} result on record</span>`}</div>
        <div class="live-stats"><div><span>Candidates (A–E)</span><b>${sum.entry}</b></div><div><span>Total points</span><b>${sum.points}</b></div></div>
      </section>
      ${cohorts.length > 1 ? html`<section class="card">
        <h2 class="h3">Checks</h2>
        <dl class="kv"><dt>Overall entry</dt><dd>${overallEntry}</dd><dt>Boys + girls</dt><dd>${entryOf(result.boys) + entryOf(result.girls)}</dd></dl>
        ${checks.length ? checks.map((x) => html`<p class="callout ${x.level}">${x.text} You can continue; this will show in Data checks.</p>`)
          : (overallEntry ? html`<p class="callout ok">✓ Boys and girls add up to the overall entry.</p>` : nothing)}
      </section>` : nothing}
    </aside>
  </div>`;
}

const hasEntries = (d) => entryOf(d) > 0;

function distributionBar(dist) {
  const entry = entryOf(dist);
  const bands = [['A', ['A', 'A-']], ['B', ['B+', 'B', 'B-']], ['C', ['C+', 'C', 'C-']], ['D', ['D+', 'D', 'D-']], ['E', ['E']]];
  return html`<div class="dist">
    <div class="small strong">Distribution</div>
    <div class="dist-bar" role="img" aria-label=${bands.map(([b, gs]) => `${b} band ${gs.reduce((t, g) => t + dist[g], 0)}`).join(', ')}>
      ${bands.map(([b, gs]) => { const n = gs.reduce((t, g) => t + dist[g], 0);
        return n ? html`<span class="bg-band-${b}" style="width:${(n / entry) * 100}%" title=${`${b} band: ${n}`}></span>` : nothing; })}
    </div>
    <div class="legend">${bands.map(([b]) => html`<span><i class="bg-band-${b}"></i>${b === 'E' ? 'E' : `${b} band`}</span>`)}</div>
  </div>`;
}

// Step 3 — one grid for all offered subjects.
function subjectsStep({ school, result, year, editable }) {
  const offered = offeredSubjects(school, state.subjects, result);
  const overallEntry = entryOf(result.overall);
  const setCell = (code, g) => (e) => {
    const d = normalise(state.results[year]?.[school.knec]?.subjects?.[code]);
    patchResult(year, school.knec, { [`subjects/${code}`]: { ...d, [g]: toCount(e.target.value) } });
  };
  const onKey = (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const { row, col } = e.target.dataset;
    document.querySelector(`input[data-row="${Number(row) + (e.shiftKey ? -1 : 1)}"][data-col="${col}"]`)?.focus();
  };
  const onPaste = (e) => {
    const text = e.clipboardData?.getData('text') || '';
    if (!/[\t\n]/.test(text)) return;
    e.preventDefault();
    const n = pasteRows(text, offered, Number(e.target.dataset.row), Number(e.target.dataset.col), state.results[year]?.[school.knec] || {}, year, school.knec);
    toast(n ? `Pasted ${n} row${n === 1 ? '' : 's'}.` : 'Nothing to paste — expected numbers separated by tabs.', n ? 'info' : 'error');
  };
  const done = offered.filter((s) => entryOf(result.subjects?.[s.code]) > 0).length;
  const checks = checksFor(result, school, offered).filter((x) => x.step === 'subjects');
  return html`
  <div class="page-head tight">
    <div><h1 class="h2">Subject results</h1><p class="muted">One row per subject. Enter moves down. Paste rows straight from the KNEC Excel analysis (A to E, optionally X Y Z).</p></div>
    <a class="btn" href=${href(`/entry/${school.knec}/school`)}>Subjects offered (${offered.length})</a>
  </div>
  <section class="card flush">
    <div class="table-wrap">
      <table class="table grid-table" @keydown=${onKey} @paste=${onPaste}>
        <thead><tr><th scope="col" class="sticky-col">Subject</th>${GRADES.map((g) => html`<th scope="col" class="num">${g}</th>`)}<th scope="col" class="num">Entry</th><th scope="col" class="num">Mean</th><th scope="col">Grade</th><th scope="col" class="num">vs ${year - 1}</th></tr></thead>
        <tbody>
          ${offered.map((s, row) => { const d = normalise(result.subjects?.[s.code]); const sm = summarise(d);
            const prev = previousMean(state, school.knec, year, school, `subject:${s.code}`);
            const over = overallEntry && sm.entry > overallEntry;
            return html`<tr class=${over ? 'row-error' : ''}>
              <th scope="row" class="sticky-col"><span class="strong">${s.name}</span><span class="muted tiny block">${s.code}</span></th>
              ${GRADES.map((g, col) => html`<td class="cell"><input inputmode="numeric" pattern="[0-9]*" autocomplete="off" data-row=${row} data-col=${col}
                aria-label=${`${s.name} ${g}`} placeholder="0" .value=${live(d[g] ? String(d[g]) : '')} ?disabled=${!editable}
                @input=${setCell(s.code, g)} @focus=${(e) => e.target.select()}></td>`)}
              <td class="num strong">${sm.entry || '—'}</td><td class="num strong">${fmtMean(sm.mean)}</td><td>${gradeChip(sm.grade)}</td>
              <td class="num">${sm.mean !== null && prev !== null ? delta(sm.mean - prev) : html`<span class="muted">—</span>`}</td>
            </tr>`; })}
        </tbody>
      </table>
    </div>
    <div class="card-foot"><span class="muted small">${done} of ${offered.length} subjects entered${overallEntry ? ` · school entry ${overallEntry}` : ''}</span></div>
  </section>
  ${checks.map((x) => html`<p class="callout error" role="alert">${icon('alert', 16)} ${x.text}</p>`)}
  ${navRow([`/entry/${school.knec}/grades`, 'Grade distribution'], `/entry/${school.knec}/review`, 'Review & submit')}`;
}

/** Applies pasted tab-separated rows. Returns rows applied. Exported for tests. */
export function parsePasted(text) {
  return text.trim().split(/\r?\n/).map((line) => {
    const cells = line.split('\t').map((c) => c.trim());
    const code = /^\d{3}$/.test(cells[0]) ? cells.shift() : null;
    const nums = cells.filter((c) => c !== '' && /^-?\d+(\.\d+)?$/.test(c)).map(Number);
    return { code, nums };
  }).filter((r) => r.nums.length);
}

function pasteRows(text, offered, startRow, startCol, result, year, knec) {
  const rows = parsePasted(text);
  const patch = {};
  rows.forEach((r, i) => {
    const subject = r.code ? offered.find((s) => s.code === r.code) : offered[startRow + i];
    if (!subject) return;
    const d = normalise(patch[`subjects/${subject.code}`] || result.subjects?.[subject.code]);
    const from = r.code ? 0 : startCol;
    r.nums.slice(0, ALL_GRADES.length - from).forEach((n, j) => { d[ALL_GRADES[from + j]] = toCount(n); });
    patch[`subjects/${subject.code}`] = d;
  });
  if (Object.keys(patch).length) patchResult(year, knec, patch);
  return Object.keys(patch).length;
}

// Step 4 — review and submit / approve.
function reviewStep({ school, result, year, editable }) {
  const offered = offeredSubjects(school, state.subjects, result);
  const checks = checksFor(result, school, offered, previousMean(state, school.knec, year, school, 'overall'));
  const p = progressOf(result, school, state.subjects);
  const missing = [
    !p.overallDone && 'Overall grade distribution',
    !p.genderDone && 'Boys and girls distributions',
    p.subjectsDone < p.subjectsTotal && `${p.subjectsTotal - p.subjectsDone} subject(s)`,
  ].filter(Boolean);
  const setStatus = async (status, msg, opts = {}) => {
    const ok = await setResultStatus(year, school.knec, status, { note: status === 'draft' ? ui.returnNote : null, ...opts });
    if (!ok) return;
    ui.returnNote = '';
    toast(msg); go('/overview');
  };
  const approver = canApprove(state.member);
  const rows = cohortsFor(school).length > 1 ? ['overall', 'boys', 'girls'] : ['overall'];
  return html`
  <section class="card">
    <h1 class="h2">Review & submit</h1>
    ${result.returnNote ? html`<p class="callout warn">Returned by admin: ${result.returnNote}</p>` : nothing}
    <div class="table-wrap"><table class="table">
      <thead><tr><th scope="col">Cohort</th><th scope="col" class="num">Candidates</th><th scope="col" class="num">Mean</th><th scope="col">Grade</th><th scope="col" class="num">vs ${year - 1}</th></tr></thead>
      <tbody>${rows.map((k) => { const s = summarise(cohortDist(result, school, k)); const prev = previousMean(state, school.knec, year, school, k);
        return html`<tr><th scope="row">${COHORT_LABEL[k]}</th><td class="num">${s.entry || '—'}</td><td class="num strong">${fmtMean(s.mean)}</td><td>${gradeChip(s.grade)}</td><td class="num">${s.mean !== null && prev !== null ? delta(s.mean - prev) : '—'}</td></tr>`; })}
        <tr><th scope="row">Subjects</th><td class="num" colspan="4">${p.subjectsDone} of ${p.subjectsTotal} entered</td></tr></tbody>
    </table></div>
  </section>
  <section class="card">
    <h2>Checks</h2>
    ${missing.length ? html`<p class="callout warn">Still missing: ${missing.join(', ')}.</p>` : html`<p class="callout ok">✓ Every section has results.</p>`}
    ${checks.map((c) => html`<p class="callout ${c.level}"><a href=${href(`/entry/${school.knec}/${c.step}`)}>${c.text}</a></p>`)}
    ${!checks.length && !missing.length ? html`<p class="muted small">No consistency problems found.</p>` : nothing}
  </section>
  <div class="nav-row">
    <a class="btn" href=${href(`/entry/${school.knec}/subjects`)}>${icon('back', 16)} Subjects</a>
    <div class="actions">
      ${approver && result.status === 'submitted' ? html`
        <input class="inline-input" aria-label="Reason for returning" placeholder="Reason (optional)" .value=${live(ui.returnNote)} @input=${(e) => { ui.returnNote = e.target.value; }}>
        <button class="btn" @click=${() => setStatus('draft', 'Returned to the officer.')}>Return</button>
        <button class="btn btn-primary" @click=${() => setStatus('approved', `${school.name} approved.`)}>Approve</button>` : nothing}
      ${isAdmin() && result.status === 'approved' ? html`<button class="btn" @click=${() => setStatus('submitted', 'Reopened for review.', { reopen: true })}>Reopen</button>` : nothing}
      ${editable && (!result.status || result.status === 'draft') ? html`<button class="btn btn-primary" ?disabled=${missing.length > 0 && !p.overallDone}
        @click=${() => setStatus('submitted', `${school.name} submitted for approval.`)}>Submit for approval</button>` : nothing}
      ${result.status === 'submitted' && !approver ? html`<span class="muted">Submitted — waiting for the sub-county office to approve.</span>` : nothing}
    </div>
  </div>`;
}

export { brand };
