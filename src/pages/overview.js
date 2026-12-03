// Overview: work queue for the selected exam year.
import { html, nothing } from 'lit-html';
import { aggregate, atLeastCPlus, sumDists } from '../core/grading.js';
import { checksFor, cohortDist, countedResults, previousMean, progressOf, summarise } from '../core/model.js';
import { roleOf } from '../core/access.js';
import { href } from '../router.js';
import { schoolHomeView } from './school-home.js';
import { set, state } from '../state/store.js';
import { delta, fmtInt, fmtMean, fmtPct, kpi, statusChip } from '../ui/components.js';

const ui = { filter: 'incomplete', showAll: false };

export function countySummary(year, filterFn = () => true) {
  const rows = countedResults(state.results[year]).filter(([knec]) => filterFn(state.schools[knec] || {}));
  const overall = rows.map(([, r]) => r.overall);
  const s = aggregate(overall);
  const boys = rows.map(([k, r]) => cohortDist(r, state.schools[k], 'boys'));
  const girls = rows.map(([k, r]) => cohortDist(r, state.schools[k], 'girls'));
  return { ...s, schools: rows.length, boys: aggregate(boys), girls: aggregate(girls), cplus: atLeastCPlus(sumDists(overall)) };
}

export function overviewView() {
  if (roleOf(state.member) === 'head') return schoolHomeView();
  const { year, schools, subjects } = state;
  const results = state.results[year] || {};
  const list = Object.values(schools).sort((a, b) => a.name.localeCompare(b.name));
  const total = list.length;
  const rows = list.map((s) => ({ s, r: results[s.knec], p: progressOf(results[s.knec], s, subjects) }));
  const completeCount = rows.filter((x) => x.p.complete).length;
  const now = countySummary(year);
  const prev = countySummary(year - 1);
  const change = now.mean !== null && prev.mean !== null ? now.mean - prev.mean : null;
  const cplusPct = now.entry ? (now.cplus / now.entry) * 100 : null;
  const prevPct = prev.entry ? (prev.cplus / prev.entry) * 100 : null;

  const checks = rows.flatMap(({ s, r }) => r ? checksFor(r, s, subjects, previousMean(state, s.knec, year, s, 'overall')).map((c) => ({ ...c, s })) : []);
  const needsReview = new Set(checks.filter((c) => c.level === 'error').map((c) => c.s.knec));
  const filtered = rows.filter(({ s, p }) => ui.filter === 'all' || (ui.filter === 'incomplete' ? !p.complete : needsReview.has(s.knec) || p.status === 'submitted'));
  const shown = ui.showAll ? filtered : filtered.slice(0, 8);
  const resume = rows.filter((x) => x.p.started && !x.p.complete && x.r?.updatedAt)
    .sort((a, b) => (b.r.updatedAt || 0) - (a.r.updatedAt || 0))[0] || rows.find((x) => x.p.started && !x.p.complete);
  const setFilter = (f) => { ui.filter = f; ui.showAll = false; set({}); };

  return html`
  <div class="page-head">
    <div><h1>KCSE ${year} overview</h1>
      <p class="muted">${completeCount} of ${total} schools have submitted results. County figures count submitted and approved results only.</p></div>
    <div class="actions"><a class="btn" href=${href('/analytics')}>Open analytics</a>${roleOf(state.member) !== 'viewer' ? html`<a class="btn btn-primary" href=${href('/entry')}>+ Enter results</a>` : nothing}</div>
  </div>

  <section class="grid-4" aria-label="Key indicators">
    ${kpi('Results submitted', html`${completeCount}<small> / ${total}</small>`, nothing,
      html`<div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax=${total} aria-valuenow=${completeCount} aria-label="Schools submitted"><span style="width:${total ? (completeCount / total) * 100 : 0}%"></span></div>`)}
    ${kpi('County mean (weighted)', html`${fmtMean(now.mean)} <small>${now.grade || ''}</small>`, html`${delta(change)} vs KCSE ${year - 1}`)}
    ${kpi('Candidates', fmtInt(now.entry), now.entry ? `${fmtInt(now.boys.entry)} boys · ${fmtInt(now.girls.entry)} girls` : 'No submitted results yet')}
    ${kpi('C+ and above', fmtPct(cplusPct), cplusPct !== null && prevPct !== null ? html`${delta(cplusPct - prevPct, 1)} pts vs ${year - 1}` : 'University entry threshold')}
  </section>

  <div class="split">
    <section class="card flush" aria-labelledby="trk">
      <div class="card-head">
        <div><h2 id="trk">Submission tracker</h2><p class="muted small">What each school still needs</p></div>
        <div class="seg" role="group" aria-label="Filter schools">
          ${[['incomplete', `Incomplete · ${total - completeCount}`], ['review', `Needs review · ${new Set([...needsReview, ...rows.filter((x) => x.p.status === 'submitted').map((x) => x.s.knec)]).size}`], ['all', 'All']]
            .map(([k, l]) => html`<button class="seg-btn" aria-pressed=${ui.filter === k} @click=${() => setFilter(k)}>${l}</button>`)}
        </div>
      </div>
      <div class="table-wrap">
        <table class="table">
          <thead><tr><th scope="col">School</th><th scope="col">Status</th><th scope="col">Overall</th><th scope="col">Boys/girls</th><th scope="col">Subjects</th><th scope="col"><span class="sr">Action</span></th></tr></thead>
          <tbody>
            ${shown.length ? shown.map(({ s, p }) => html`<tr>
              <td><div class="strong">${s.name}</div><div class="muted small">${s.knecPending ? 'KNEC code pending' : s.knec}${s.zone ? ` · ${title(s.zone)} zone` : ''}</div></td>
              <td>${statusChip(p.status)}${needsReview.has(s.knec) ? html` <span class="pill pill-error">Check</span>` : nothing}</td>
              <td>${p.overallDone ? html`<span class="ok">✓</span>` : html`<span class="muted">—</span>`}</td>
              <td>${!p.mixed ? html`<span class="muted small">n/a</span>` : p.genderDone ? html`<span class="ok">✓</span>` : html`<span class="muted">—</span>`}</td>
              <td class="small">${p.subjectsDone} of ${p.subjectsTotal}</td>
              <td class="right"><a class="link-strong" href=${href(`/entry/${s.knec}/${nextStep(p)}`)}>${p.complete ? 'View' : p.started ? 'Continue' : 'Start'}</a></td>
            </tr>`) : html`<tr><td colspan="6"><div class="empty-row">Nothing here — every school in this view is done.</div></td></tr>`}
          </tbody>
        </table>
      </div>
      ${filtered.length > 8 ? html`<div class="card-foot"><button class="link-btn" @click=${() => { ui.showAll = !ui.showAll; set({}); }}>${ui.showAll ? 'Show fewer' : `Show all ${filtered.length}`}</button></div>` : nothing}
    </section>

    <aside class="stack">
      ${resume ? html`<section class="card dark" aria-labelledby="cont">
        <h2 id="cont" class="eyebrow">Pick up where you left off</h2>
        <div class="resume-title">${resume.s.name}</div>
        <div class="small">${resume.p.subjectsDone} of ${resume.p.subjectsTotal} subjects entered</div>
        <div class="progress dark"><span style="width:${progressPct(resume.p)}%"></span></div>
        <a class="btn btn-accent btn-block" href=${href(`/entry/${resume.s.knec}/${nextStep(resume.p)}`)}>Resume entry</a>
      </section>` : nothing}
      <section class="card" aria-labelledby="dq">
        <h2 id="dq">Data checks</h2>
        ${checks.length ? html`<ul class="checks">${checks.slice(0, 8).map((c) => html`<li class=${c.level}><span class="dot" aria-hidden="true"></span><span><a href=${href(`/entry/${c.s.knec}/${c.step}`)}><b>${c.s.name}:</b></a> ${c.text}</span></li>`)}</ul>
          ${checks.length > 8 ? html`<p class="muted small">+ ${checks.length - 8} more</p>` : nothing}`
          : html`<p class="muted small">No problems found in this year's entries.</p>`}
      </section>
    </aside>
  </div>`;
}

const title = (s) => s.charAt(0) + s.slice(1).toLowerCase();
const progressPct = (p) => Math.round(((p.overallDone ? 1 : 0) + (p.genderDone ? 1 : 0) + (p.subjectsTotal ? p.subjectsDone / p.subjectsTotal : 1)) / 3 * 100);
export const nextStep = (p) => (!p.started ? 'school' : !p.overallDone || !p.genderDone ? 'grades' : p.subjectsDone < p.subjectsTotal ? 'subjects' : 'review');
export { summarise };
