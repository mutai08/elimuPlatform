// Overview: work queue for the selected exam year.
import { html, nothing } from 'lit-html';
import { aggregate, atLeastCPlus, sumDists } from '../core/grading.js';
import { checksFor, cohortDist, countedResults, previousMean, progressOf, summarise } from '../core/model.js';
import { href } from '../router.js';
import { set, state } from '../state/store.js';
import { delta, fmtInt, fmtMean, fmtPct, icon, statusChip } from '../ui/components.js';

const ui = { filter: 'incomplete', showAll: false };

const overviewKpi = (label, value, iconName, foot = nothing, extra = nothing) => html`
  <article class="card kpi overview-kpi">
    <div class="kpi-header">
      <div class="kpi-label">${label}</div>
      <span class="kpi-icon">${icon(iconName, 18)}</span>
    </div>
    <div class="kpi-value">${value}</div>
    ${extra}
    <div class="kpi-foot">${foot}</div>
  </article>`;

export function countySummary(year, filterFn = () => true) {
  const rows = countedResults(state.results[year]).filter(([knec]) => filterFn(state.schools[knec] || {}));
  const overall = rows.map(([, r]) => r.overall);
  const s = aggregate(overall);
  const boys = rows.map(([k, r]) => cohortDist(r, state.schools[k], 'boys'));
  const girls = rows.map(([k, r]) => cohortDist(r, state.schools[k], 'girls'));
  return { ...s, schools: rows.length, boys: aggregate(boys), girls: aggregate(girls), cplus: atLeastCPlus(sumDists(overall)) };
}

export function submissionCounts(rows) {
  return rows.reduce((counts, { p }) => {
    const status = p.status || 'notStarted';
    if (Object.hasOwn(counts, status)) counts[status] += 1;
    return counts;
  }, { approved: 0, submitted: 0, draft: 0, returned: 0, notStarted: 0 });
}

export function overviewView() {
  const { year, schools, subjects } = state;
  const results = state.results[year] || {};
  const list = Object.values(schools).sort((a, b) => a.name.localeCompare(b.name));
  const total = list.length;
  const rows = list.map((s) => ({ s, r: results[s.knec], p: progressOf(results[s.knec], s, subjects) }));
  const completeCount = rows.filter((x) => x.p.complete).length;
  const submissionStatus = submissionCounts(rows);
  const now = countySummary(year);
  const prev = countySummary(year - 1);
  const change = now.mean !== null && prev.mean !== null ? now.mean - prev.mean : null;
  const cplusPct = now.entry ? (now.cplus / now.entry) * 100 : null;
  const prevPct = prev.entry ? (prev.cplus / prev.entry) * 100 : null;

  const checks = rows.flatMap(({ s, r }) => r ? checksFor(r, s, subjects, previousMean(state, s.knec, year, s, 'overall')).map((c) => ({ ...c, s })) : []);
  const needsReview = new Set(checks.filter((c) => c.level === 'error').map((c) => c.s.knec));
  const reviewCount = new Set([...needsReview, ...rows.filter((x) => x.p.status === 'submitted').map((x) => x.s.knec)]).size;
  const filtered = rows.filter(({ s, p }) => ui.filter === 'all' || (ui.filter === 'incomplete' ? !p.complete : needsReview.has(s.knec) || p.status === 'submitted'));
  const shown = ui.showAll ? filtered : filtered.slice(0, 8);
  const resume = rows.filter((x) => x.p.started && !x.p.complete && x.r?.updatedAt)
    .sort((a, b) => (b.r.updatedAt || 0) - (a.r.updatedAt || 0))[0] || rows.find((x) => x.p.started && !x.p.complete);
  const setFilter = (f) => { ui.filter = f; ui.showAll = false; set({}); };

  return html`
  <div class="page-head">
    <div><h1>KCSE ${year} overview</h1>
      <p class="muted">${completeCount} of ${total} schools have submitted or approved results. County figures include submitted and approved results only.</p></div>
    <div class="actions"><a class="btn" href=${href('/analytics')}>Open analytics</a><a class="btn btn-primary" href=${href('/entry')}>+ Enter results</a></div>
  </div>

  <section class="grid-4 overview-kpis" aria-label="Key indicators">
    ${overviewKpi('Schools reporting', html`${fmtInt(completeCount)}<small> / ${fmtInt(total)}</small>`, 'overview',
      html`<div class="kpi-breakdown" aria-label="School result status">
        <span><b>${submissionStatus.approved}</b> approved</span>
        <span><b>${submissionStatus.submitted}</b> awaiting review</span>
        <span><b>${submissionStatus.draft}</b> draft</span>
        ${submissionStatus.returned ? html`<span><b>${submissionStatus.returned}</b> returned</span>` : nothing}
      </div>`,
      html`<div class="progress kpi-progress" role="progressbar" aria-valuemin="0" aria-valuemax=${total || 1} aria-valuenow=${completeCount} aria-label="Schools reporting">
        <span style="width:${total ? (completeCount / total) * 100 : 0}%"></span>
      </div>`)}
    ${overviewKpi('Weighted county mean', html`${fmtMean(now.mean)} <small class="kpi-grade">${now.grade || '—'}</small>`, 'chart',
      html`${delta(change)} vs KCSE ${year - 1}<span class="kpi-foot-note">${fmtInt(now.schools)} schools included</span>`)}
    ${overviewKpi('Candidates represented', fmtInt(now.entry), 'file',
      html`<span>${fmtInt(now.boys.entry)} boys · ${fmtInt(now.girls.entry)} girls</span><span class="kpi-foot-note">In submitted and approved results</span>`)}
    ${overviewKpi('C+ and above', fmtPct(cplusPct), 'check',
      html`<span>${fmtInt(now.cplus)} candidates met the threshold</span>
        <span class="kpi-foot-note">${cplusPct !== null && prevPct !== null ? html`${delta(cplusPct - prevPct, 1)} pts vs ${year - 1}` : 'University entry threshold'}</span>`)}
  </section>

  <div class="split">
    <section class="card flush" aria-labelledby="trk">
      <div class="card-head">
        <div><h2 id="trk">Submission tracker</h2><p class="muted small">What each school still needs</p></div>
        <div class="seg" role="group" aria-label="Filter schools">
          ${[['incomplete', `Incomplete · ${total - completeCount}`], ['review', `Needs review · ${reviewCount}`], ['all', 'All']]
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
