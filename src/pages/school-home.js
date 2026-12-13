// "My school" — the home page for school heads: progress, results and downloads
// for the school(s) they were invited to manage.
import { html, nothing } from 'lit-html';
import { schoolScope } from '../core/access.js';
import { progressOf, previousMean, summarise } from '../core/model.js';
import { href } from '../router.js';
import { state } from '../state/store.js';
import { delta, fmtInt, fmtMean, gradeChip, icon, statusChip } from '../ui/components.js';
import { nextStep } from './overview.js';
import { downloadSchoolResults } from './report.js';

const STATUS_HELP = {
  null: 'Nothing entered yet for this exam year.',
  draft: 'Saved as a draft. Submit it when everything is in.',
  submitted: 'Submitted — waiting for the sub-county office to approve.',
  approved: 'Approved by the sub-county office. Contact them if something needs correcting.',
};

export function schoolHomeView() {
  const { year } = state;
  const knecs = schoolScope(state.member) || [];
  const countyMean = summarise(state.summaries?.[year]?.overall).mean;
  if (!knecs.length) {
    return html`<div class="empty"><h3>No school assigned yet</h3><p>Ask your sub-county admin to link your account to your school.</p></div>`;
  }
  return html`
  <div class="page-head"><div><h1>${knecs.length === 1 ? state.schools[knecs[0]]?.name || 'My school' : 'My schools'}</h1>
    <p class="muted">KCSE ${year} results. Enter them, track approval and download your report.</p></div></div>
  ${knecs.map((knec) => schoolCard(knec, year, countyMean))}`;
}

function schoolCard(knec, year, countyMean) {
  const s = state.schools[knec] || { knec, name: knec };
  const r = state.results[year]?.[knec];
  const p = progressOf(r, s, state.subjects);
  const sum = summarise(r?.overall);
  const prev = previousMean(state, knec, year, s, 'overall');
  const steps = [
    ['Overall grades', p.overallDone], ...(p.mixed ? [['Boys & girls', p.genderDone]] : []),
    [`Subjects (${p.subjectsDone}/${p.subjectsTotal})`, p.subjectsTotal > 0 && p.subjectsDone === p.subjectsTotal],
    ['Submitted', p.complete],
  ];
  const cta = p.status === 'approved' || p.status === 'submitted' ? 'View entry' : p.started ? 'Continue entry' : 'Start entering results';
  return html`
  <div class="split">
    <section class="card" aria-label=${`${s.name} progress`}>
      <div class="card-title-row"><div><h2>${s.name}</h2><p class="muted small">KNEC ${s.knecPending ? 'pending' : knec}${s.zone ? ` · ${s.zone} zone` : ''}</p></div>${statusChip(p.status)}</div>
      <p class="muted">${STATUS_HELP[p.status ?? null]}</p>
      ${r?.returnNote && p.status === 'draft' ? html`<p class="callout warn">Returned by the sub-county office: ${r.returnNote}</p>` : nothing}
      <ol class="checklist">${steps.map(([label, ok]) => html`<li class=${ok ? 'done' : ''}><span class="tick" aria-hidden="true">${ok ? '✓' : ''}</span>${label}<span class="sr">${ok ? ' — done' : ' — not done'}</span></li>`)}</ol>
      <div class="actions"><a class="btn btn-primary" href=${href(`/entry/${knec}/${nextStep(p)}`)}>${icon('edit', 16)} ${cta}</a></div>
    </section>
    <aside class="stack">
      <section class="card dark">
        <div class="eyebrow">KCSE ${year} result</div>
        <div class="live-main"><span class="live-mean">${fmtMean(sum.mean)}</span><span class="live-grade">${sum.grade || '—'}</span></div>
        <div class="small">${sum.entry ? `${fmtInt(sum.entry)} candidates` : 'No grades entered yet'}</div>
        <dl class="kv dark-kv">
          <dt>vs KCSE ${year - 1}</dt><dd>${sum.mean !== null && prev !== null ? delta(sum.mean - prev) : '—'}</dd>
          <dt>County mean</dt><dd>${fmtMean(countyMean)}</dd>
        </dl>
      </section>
      <section class="card">
        <h2 class="h3">Downloads</h2>
        <button class="btn btn-block" ?disabled=${!sum.entry} @click=${() => downloadSchoolResults(knec, year)}>${icon('download', 16)} Results (Excel / CSV)</button>
        <a class="btn btn-block ${sum.entry ? '' : 'is-disabled'}" aria-disabled=${!sum.entry} href=${sum.entry ? href(`/report/${knec}`) : href('/overview')}>${icon('print', 16)} Report card (PDF)</a>
        ${!sum.entry ? html`<p class="muted tiny">Available once grades are entered.</p>` : nothing}
      </section>
    </aside>
  </div>`;
}

export { gradeChip };
